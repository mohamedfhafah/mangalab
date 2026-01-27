import { describe, expect, it } from 'vitest';
import { parseOcrSpeakerNames, scoreOcrMatch } from './ocr';

describe('parseOcrSpeakerNames', () => {
    it('extracts names before colons', () => {
        const names = parseOcrSpeakerNames('Naruto: Believe it!');
        expect(names).toContain('naruto');
    });

    it('extracts uppercase tokens as names', () => {
        const names = parseOcrSpeakerNames('SASUKE\nLet us fight.');
        expect(names).toContain('sasuke');
    });
});

describe('scoreOcrMatch', () => {
    it('scores a direct name mention as strong', () => {
        const score = scoreOcrMatch('Naruto: Believe it!', { name: 'Naruto', aliases: [] });
        expect(score).toBe(1);
    });

    it('returns 0 when there is no match', () => {
        const score = scoreOcrMatch('Hello there', { name: 'Naruto', aliases: [] });
        expect(score).toBe(0);
    });
});
