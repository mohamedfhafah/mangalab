import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { z } from 'zod';

type MatchSignals = {
    visual?: number;
    ocr?: number;
    context?: number;
};

type MatchingWeights = {
    visual: number;
    ocr: number;
    context: number;
};

type MatchingThresholds = {
    match: number;
    review: number;
};

const DEFAULT_MATCH_WEIGHTS: MatchingWeights = {
    visual: 0.7,
    ocr: 0.2,
    context: 0.1,
};

const DEFAULT_MATCH_THRESHOLDS: MatchingThresholds = {
    match: 0.75,
    review: 0.55,
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const normalizeKey = (value: string): string => (
    value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .trim()
);

const parseOcrSpeakerNames = (text: string): string[] => {
    const names = new Set<string>();
    const lineMatches = text.match(/(^|\n)\s*([A-Za-z][A-Za-z0-9 _-]{1,30})\s*:/g) ?? [];

    for (const match of lineMatches) {
        const name = match.replace(/(^|\n)\s*/, '').replace(/:$/, '');
        const normalized = normalizeKey(name);
        if (normalized) names.add(normalized);
    }

    const uppercaseMatches = text.match(/\b[A-Z]{2,}\b/g) ?? [];
    for (const match of uppercaseMatches) {
        const normalized = normalizeKey(match);
        if (normalized) names.add(normalized);
    }

    return Array.from(names);
};

const scoreOcrMatch = (text: string, candidate: { name: string; aliases?: string[] }): number => {
    const normalizedText = text.toLowerCase();
    const candidateNames = [candidate.name, ...(candidate.aliases ?? [])]
        .map(name => normalizeKey(name))
        .filter(Boolean);
    const parsedNames = parseOcrSpeakerNames(text);

    if (candidateNames.some(name => parsedNames.includes(name))) {
        return 1;
    }

    if (candidateNames.some(name => normalizedText.includes(name))) {
        return 0.7;
    }

    return 0;
};

const computeMatchConfidence = (signals: MatchSignals, weights: MatchingWeights): number => {
    const entries: Array<{ signal: number; weight: number }> = [];

    if (typeof signals.visual === 'number') entries.push({ signal: signals.visual, weight: weights.visual });
    if (typeof signals.ocr === 'number') entries.push({ signal: signals.ocr, weight: weights.ocr });
    if (typeof signals.context === 'number') entries.push({ signal: signals.context, weight: weights.context });

    const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0);
    if (totalWeight <= 0 || entries.length === 0) return 0;

    const weighted = entries.reduce((sum, entry) => sum + (entry.signal * entry.weight), 0) / totalWeight;
    return clamp(weighted, 0, 1);
};

const CharacterSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    aliases: z.array(z.string().min(1)).optional(),
});

const CandidateSchema = z.object({
    id: z.string().min(1),
    score: z.number().finite(),
});

const AppearanceSchema = z.object({
    id: z.string().min(1),
    trueCharacterId: z.string().min(1),
    candidates: z.array(CandidateSchema).min(1),
    ocrText: z.string().optional(),
    group: z.string().optional(),
    notes: z.string().optional(),
});

const EvalDatasetSchema = z.object({
    meta: z.object({
        name: z.string().optional(),
        version: z.number().optional(),
        weights: z.object({
            visual: z.number().finite(),
            ocr: z.number().finite(),
            context: z.number().finite(),
        }).partial().optional(),
        thresholds: z.object({
            match: z.number().finite(),
            review: z.number().finite(),
        }).partial().optional(),
    }).optional(),
    characters: z.array(CharacterSchema).min(1),
    appearances: z.array(AppearanceSchema).min(1),
});

type EvalDataset = z.infer<typeof EvalDatasetSchema>;

type AppearanceResult = {
    valid: boolean;
    trueCharacterId: string | null;
    predictedCharacterId: string | null;
    topCandidates: string[];
    status: 'MATCHED' | 'REVIEW' | 'UNKNOWN';
    confidence: number;
    top1Correct: boolean;
    top3Correct: boolean;
    matchedCorrect: boolean;
    matchedWrong: boolean;
    reviewCorrect: boolean;
};

type EvalCounts = {
    total: number;
    valid: number;
    skipped: number;
    matched: number;
    review: number;
    unknown: number;
    top1Correct: number;
    top3Correct: number;
    matchedCorrect: number;
    matchedWrong: number;
    reviewCorrect: number;
    sumConfidence: number;
    sumConfidenceCorrect: number;
};

const createCounts = (): EvalCounts => ({
    total: 0,
    valid: 0,
    skipped: 0,
    matched: 0,
    review: 0,
    unknown: 0,
    top1Correct: 0,
    top3Correct: 0,
    matchedCorrect: 0,
    matchedWrong: 0,
    reviewCorrect: 0,
    sumConfidence: 0,
    sumConfidenceCorrect: 0,
});

const ratio = (value: number, total: number): number => (total > 0 ? value / total : 0);

const finalizeMetrics = (counts: EvalCounts) => ({
    total: counts.total,
    valid: counts.valid,
    skipped: counts.skipped,
    top1Accuracy: ratio(counts.top1Correct, counts.valid),
    top3Accuracy: ratio(counts.top3Correct, counts.valid),
    matchedRate: ratio(counts.matched, counts.valid),
    reviewRate: ratio(counts.review, counts.valid),
    unknownRate: ratio(counts.unknown, counts.valid),
    matchPrecision: ratio(counts.matchedCorrect, counts.matched),
    miscolorRate: ratio(counts.matchedWrong, counts.valid),
    avgConfidence: ratio(counts.sumConfidence, counts.valid),
    avgConfidenceCorrect: ratio(counts.sumConfidenceCorrect, counts.valid),
});

const evaluateAppearance = (
    appearance: EvalDataset['appearances'][number],
    characterMap: Map<string, { name: string; aliases?: string[] }>,
    weights: MatchingWeights,
    thresholds: MatchingThresholds
): AppearanceResult => {
    if (!appearance.trueCharacterId || appearance.candidates.length === 0) {
        return {
            valid: false,
            trueCharacterId: appearance.trueCharacterId ?? null,
            predictedCharacterId: null,
            topCandidates: [],
            status: 'UNKNOWN',
            confidence: 0,
            top1Correct: false,
            top3Correct: false,
            matchedCorrect: false,
            matchedWrong: false,
            reviewCorrect: false,
        };
    }

    const sortedCandidates = [...appearance.candidates]
        .map(candidate => ({
            id: candidate.id,
            score: clamp(candidate.score, 0, 1),
        }))
        .sort((a, b) => b.score - a.score);

    const top = sortedCandidates[0];
    const second = sortedCandidates[1];

    const visualScore = clamp(top.score, 0, 1);
    const margin = clamp(visualScore - (second?.score ?? 0), 0, 1);

    const topCharacter = characterMap.get(top.id);
    const ocrScore = appearance.ocrText && topCharacter
        ? scoreOcrMatch(appearance.ocrText, topCharacter)
        : undefined;

    const signals: MatchSignals = {
        visual: visualScore,
        context: margin,
        ...(ocrScore === undefined ? {} : { ocr: ocrScore }),
    };

    const confidence = computeMatchConfidence(signals, weights);
    let status: 'MATCHED' | 'REVIEW' | 'UNKNOWN' = 'UNKNOWN';
    if (confidence >= thresholds.match) {
        status = 'MATCHED';
    } else if (confidence >= thresholds.review) {
        status = 'REVIEW';
    }

    const predictedCharacterId = status === 'UNKNOWN' ? null : top.id;
    const topCandidates = sortedCandidates.slice(0, 3).map(candidate => candidate.id);
    const top1Correct = top.id === appearance.trueCharacterId;
    const top3Correct = topCandidates.includes(appearance.trueCharacterId);
    const matchedCorrect = status === 'MATCHED' && predictedCharacterId === appearance.trueCharacterId;
    const matchedWrong = status === 'MATCHED' && predictedCharacterId !== appearance.trueCharacterId;
    const reviewCorrect = status === 'REVIEW' && predictedCharacterId === appearance.trueCharacterId;

    return {
        valid: true,
        trueCharacterId: appearance.trueCharacterId,
        predictedCharacterId,
        topCandidates,
        status,
        confidence,
        top1Correct,
        top3Correct,
        matchedCorrect,
        matchedWrong,
        reviewCorrect,
    };
};

const applyResult = (counts: EvalCounts, result: AppearanceResult): void => {
    counts.total += 1;
    if (!result.valid) {
        counts.skipped += 1;
        return;
    }

    counts.valid += 1;
    if (result.top1Correct) counts.top1Correct += 1;
    if (result.top3Correct) counts.top3Correct += 1;

    if (result.status === 'MATCHED') counts.matched += 1;
    if (result.status === 'REVIEW') counts.review += 1;
    if (result.status === 'UNKNOWN') counts.unknown += 1;

    if (result.matchedCorrect) counts.matchedCorrect += 1;
    if (result.matchedWrong) counts.matchedWrong += 1;
    if (result.reviewCorrect) counts.reviewCorrect += 1;

    counts.sumConfidence += result.confidence;
    if (result.predictedCharacterId === result.trueCharacterId) {
        counts.sumConfidenceCorrect += result.confidence;
    }
};

const buildConfusionSummary = (
    confusionMap: Map<string, { trueId: string; predictedId: string; count: number }>,
    characterMap: Map<string, { name: string; aliases?: string[] }>
) => Array.from(confusionMap.values())
    .map(entry => ({
        trueId: entry.trueId,
        trueName: characterMap.get(entry.trueId)?.name ?? entry.trueId,
        predictedId: entry.predictedId,
        predictedName: characterMap.get(entry.predictedId)?.name ?? entry.predictedId,
        count: entry.count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

const parseArgs = (argv: string[]) => {
    const flagsWithValue = new Set([
        '--dataset',
        '--out',
        '--min-top1',
        '--min-top3',
        '--max-miscolor',
    ]);

    const positional: string[] = [];
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (flagsWithValue.has(arg)) {
            i += 1;
            continue;
        }
        if (arg.startsWith('-')) continue;
        positional.push(arg);
    }

    const getFlag = (flag: string): string | undefined => {
        const index = argv.indexOf(flag);
        if (index === -1) return undefined;
        return argv[index + 1];
    };

    return {
        datasetPath: getFlag('--dataset') ?? positional[0],
        outPath: getFlag('--out'),
        minTop1: getFlag('--min-top1'),
        minTop3: getFlag('--min-top3'),
        maxMiscolor: getFlag('--max-miscolor'),
        pretty: argv.includes('--pretty'),
    };
};

const main = () => {
    const args = parseArgs(process.argv.slice(2));

    if (!args.datasetPath) {
        console.error('Usage: npx tsx scripts/ai/evaluate-character-grounding.ts <dataset.json> [--out report.json] [--pretty]');
        console.error('Optional gates: --min-top1 0.9 --min-top3 0.95 --max-miscolor 0.05');
        process.exit(1);
    }

    const datasetPath = path.resolve(process.cwd(), args.datasetPath);
    const raw = fs.readFileSync(datasetPath, 'utf8');
    const parsed = JSON.parse(raw);
    const dataset = EvalDatasetSchema.parse(parsed);

    const weights: MatchingWeights = {
        ...DEFAULT_MATCH_WEIGHTS,
        ...(dataset.meta?.weights ?? {}),
    };
    const thresholds: MatchingThresholds = {
        ...DEFAULT_MATCH_THRESHOLDS,
        ...(dataset.meta?.thresholds ?? {}),
    };

    const characterMap = new Map(dataset.characters.map(character => [character.id, character]));
    const counts = createCounts();
    const groupCounts = new Map<string, EvalCounts>();
    const characterCounts = new Map<string, EvalCounts>();
    const confusion = new Map<string, { trueId: string; predictedId: string; count: number }>();

    for (const appearance of dataset.appearances) {
        const result = evaluateAppearance(appearance, characterMap, weights, thresholds);
        applyResult(counts, result);

        const group = appearance.group ?? 'ungrouped';
        if (!groupCounts.has(group)) groupCounts.set(group, createCounts());
        applyResult(groupCounts.get(group)!, result);

        const trueId = appearance.trueCharacterId;
        if (!characterCounts.has(trueId)) characterCounts.set(trueId, createCounts());
        applyResult(characterCounts.get(trueId)!, result);

        if (result.predictedCharacterId && result.predictedCharacterId !== result.trueCharacterId) {
            const key = `${result.trueCharacterId}=>${result.predictedCharacterId}`;
            const entry = confusion.get(key) ?? {
                trueId: result.trueCharacterId ?? 'unknown',
                predictedId: result.predictedCharacterId,
                count: 0,
            };
            entry.count += 1;
            confusion.set(key, entry);
        }
    }

    const byGroup: Record<string, ReturnType<typeof finalizeMetrics>> = {};
    for (const [group, groupCount] of groupCounts.entries()) {
        byGroup[group] = finalizeMetrics(groupCount);
    }

    const byCharacter: Record<string, ReturnType<typeof finalizeMetrics> & { name: string }> = {};
    for (const [characterId, characterCount] of characterCounts.entries()) {
        byCharacter[characterId] = {
            name: characterMap.get(characterId)?.name ?? characterId,
            ...finalizeMetrics(characterCount),
        };
    }

    const report = {
        meta: {
            name: dataset.meta?.name ?? path.basename(datasetPath),
            version: dataset.meta?.version ?? 1,
            generatedAt: new Date().toISOString(),
        },
        weights,
        thresholds,
        overall: finalizeMetrics(counts),
        byGroup,
        byCharacter,
        confusions: buildConfusionSummary(confusion, characterMap),
    };

    const output = args.pretty ? JSON.stringify(report, null, 2) : JSON.stringify(report);
    if (args.outPath) {
        fs.writeFileSync(path.resolve(process.cwd(), args.outPath), output);
    } else {
        process.stdout.write(`${output}\n`);
    }

    const top1Gate = args.minTop1 ? Number(args.minTop1) : null;
    const top3Gate = args.minTop3 ? Number(args.minTop3) : null;
    const miscolorGate = args.maxMiscolor ? Number(args.maxMiscolor) : null;

    const failures: string[] = [];
    if (top1Gate !== null && Number.isFinite(top1Gate) && report.overall.top1Accuracy < top1Gate) {
        failures.push(`top1Accuracy ${report.overall.top1Accuracy.toFixed(3)} < ${top1Gate}`);
    }
    if (top3Gate !== null && Number.isFinite(top3Gate) && report.overall.top3Accuracy < top3Gate) {
        failures.push(`top3Accuracy ${report.overall.top3Accuracy.toFixed(3)} < ${top3Gate}`);
    }
    if (miscolorGate !== null && Number.isFinite(miscolorGate) && report.overall.miscolorRate > miscolorGate) {
        failures.push(`miscolorRate ${report.overall.miscolorRate.toFixed(3)} > ${miscolorGate}`);
    }

    if (failures.length > 0) {
        console.error('Evaluation gates failed:');
        for (const failure of failures) {
            console.error(`- ${failure}`);
        }
        process.exitCode = 1;
    }
};

main();
