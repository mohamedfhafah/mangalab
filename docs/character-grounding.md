# Character Grounding and Cross-Chapter Color Consistency

## Summary
This document defines the architecture, data model, pipeline, and rollout strategy for page-level character grounding. The goal is to identify who appears on each page/panel, keep colors consistent across chapters, and build a reusable series-level character database with high accuracy and minimal user effort.

## Goals
- Provide series-level character identities that persist across chapters.
- Detect character instances on panels/pages and match them to identities.
- Maintain consistent canonical palettes and allow variant palettes per outfit.
- Use grounding output in prompts to lock colors while preserving scene lighting.
- Keep a review loop for low-confidence matches without blocking workflows.
- Achieve 90%+ accuracy for recurring characters after a small number of user confirmations.

## Non-goals
- Perfect accuracy for one-off background characters without user review.
- Full automatic attribution in every stylized or heavily deformed panel.
- Replacing all legacy prompt/detection logic without a fallback path.

## Current State (Baseline)
- Character profiles are project-level (`CharacterProfile`), not reusable across chapters.
- Detection uses a text+image prompt to identify names on a page and filters up to 4 profiles.
- Palette enforcement is prompt-based and limited to names and reference images.
- No panel-level ground truth or persistent appearance data.

## Proposed Architecture (High-level)
1) **Series layer**
- `Series` owns canonical characters.
- Each `Project` is a chapter linked to a `Series`.

2) **Identity layer**
- `SeriesCharacter` is the canonical identity.
- `CharacterVariant` represents outfit/time-skip/alternate form.
- `CharacterPalette` holds canonical and variant color data.
- `ReferenceAsset` stores official art or user-provided references.

3) **Grounding layer**
- `Panel` stores segmentation geometry and crops.
- `CharacterAppearance` stores per-instance detections (bbox/mask/crop).
- `AppearanceEvidence` stores OCR, context cues, and match signals.
- `UnknownCluster` groups low-confidence instances.

4) **Embedding layer**
- Embeddings stored via a unified store; pgvector preferred, JSON fallback.
- Similarity search returns candidates with scores.
- Appearance embeddings default to `panel-appearance-v2` (override with `APPEARANCE_EMBEDDING_MODEL`).

5) **Prompting layer**
- Prompt builder v2 consumes grounded appearances and palette locks.
- Scene lighting overrides allowed without hue shifts.

## Data Model (Proposed)

### Series
- id, userId, name, createdAt, updatedAt

### Project
- add seriesId (required after migration)
- projects are chapters within a series

### SeriesCharacter
- id, seriesId, name, aliases[], description, features, createdAt

### CharacterVariant
- id, seriesCharacterId, name, timeRange, notes, createdAt
- links to one or more palettes

### CharacterPalette
- id, ownerType (seriesCharacter or variant)
- hairColor, eyeColor, skinTone, outfitPrimary, outfitSecondary
- confidence, source (user/auto), updatedAt

### ReferenceAsset
- id, seriesId, seriesCharacterId?, url, label, confidence, createdAt

### Panel
- id, pageId, panelIndex, geometryJson, cropUrl
- geometryJson = { x, y, w, h, pageWidth, pageHeight }

### CharacterAppearance
- id, panelId, appearanceIndex
- bboxJson, maskJson?, cropUrl, embeddingId?
- matchedCharacterId?, matchedVariantId?
- confidence, status (matched/unknown/review), createdAt

### AppearanceEvidence
- id, appearanceId
- ocrText, cuesJson, similarityScoresJson, contextJson

### UnknownCluster
- id, seriesId, centroidEmbeddingId, sampleAppearanceId, createdAt

### Embedding
- id, model, dims, vector (pgvector or JSON), createdAt

## Pipeline Design

### Stage 1: Panel Segmentation
- Input: page image
- Output: `Panel` rows with geometry and crops
- Notes: supports pages without panels (single panel fallback)

### Stage 2: Character Instance Detection
- Input: panel crops
- Output: `CharacterAppearance` with bbox/mask + crops
- Detection must handle faces, bodies, chibi, partials

### Stage 3: Embedding Extraction
- Input: appearance crops
- Output: embedding row + link to appearance
- Store model name and dims for reproducibility

### Stage 4: Candidate Retrieval
- Input: appearance embedding
- Output: top-N `SeriesCharacter` candidates + similarity scores
- Use pgvector when available; JSON fallback otherwise

### Stage 5: Multi-signal Matching
- Inputs: similarity score, OCR, context cues, attributes
- Output: matched character/variant + confidence + evidence record

### Stage 6: Consistency Smoothing
- Inputs: sequence context (page order, scene grouping)
- Apply smoothing rules to reduce identity flicker
- Enforce constraints: avoid duplicate identity in same panel unless allowed

### Stage 7: Prompt Builder v2
- Input: grounded characters for a page or panel
- Output: prompt with palette locks and scene overrides
- Fallback to legacy prompt when no grounding data exists

## Prompting Rules
- Lock hair/eye/skin colors to canonical palette.
- Allow only lighting-based brightness/saturation changes.
- Use variant palette when a variant is matched.
- Add negative constraints to prevent hue drift.

## Feature Flags and Rollout
- `FEATURE_CHARACTER_GROUNDING` toggles the grounding pipeline.
- `AUTO_SERIES_BOOTSTRAP` controls background bootstrap of series characters.
- When disabled: use existing detection/prompt pipeline.
- When enabled: run grounding pipeline and prompt v2.

## Bootstrap Status and Retry
- Bootstrap jobs are tracked in `SeriesBootstrapJob` with queued/running/
  completed/failed statuses.
- UI surfaces status in the Series Library and project review steps.
- API endpoints: `GET /api/series/:id/bootstrap` and
  `POST /api/series/:id/bootstrap` for retries.
- Manual retries force a new run even if characters already exist.

## Migration Strategy
- Create a `Series` per existing project if no series is assigned.
- Convert `CharacterProfile` into `SeriesCharacter` + `CharacterPalette`.
- Preserve aliases, colors, features, and references.
- Provide a dry-run script with idempotency checks.

## UI Impact
- Series selector in new project flow.
- Series-level character management view.
- Grounding review UI for low-confidence assignments.
- Palette confirmation UI for missing/uncertain colors.

## Constraints and Situations Checklist
- [ ] Sparse characters (3-5 appearances)
- [ ] Multiple poses/expressions, chibi, deformations
- [ ] Occlusions, back views, partial faces, hands only
- [ ] Similar uniforms or twins
- [ ] Time-skip or outfit changes across chapters
- [ ] Lighting shifts (night, indoor, stylized)
- [ ] Scan quality variation or low resolution
- [ ] Non-human characters and monsters
- [ ] Masks/helmets or hidden faces
- [ ] Crowd scenes and small faces
- [ ] Panel overlap/bleed or mixed scenes per page
- [ ] Off-panel speakers (speech bubble association)
- [ ] Duplicate character instances in same panel
- [ ] Color drift prevention during generation
- [ ] User overrides and manual corrections
- [ ] Storage growth and performance

## Accuracy and Evaluation
- Target 90%+ accuracy on recurring characters with limited user confirmations.
- Use a labeled benchmark set and compute top-1, top-3, miscolor rate.
- Track manual correction rate and palette override frequency.
- Run evaluation on a dataset: `npx tsx scripts/ai/evaluate-character-grounding.ts docs/eval/character-grounding.sample.json --pretty`.
- Benchmark dataset: `docs/eval/character-grounding.benchmark.json`.
- Optional gates: `--min-top1 0.9 --min-top3 0.98 --max-miscolor 0.05`.

## Observability and Ops
- Cache panel segmentation and embeddings.
- Use a queue for detection/embedding heavy tasks.
- Add structured logs for each pipeline stage.
- Provide a fallback to legacy pipeline on failure.

## Security and Privacy
- Store embeddings as derived data with limited retention if needed.
- Only allow access to series data owned by the user.
- Ensure reference assets are stored and accessed securely.

## Testing Plan
- Unit tests for schema validation, embedding similarity, and matching.
- Integration tests for detection + matching on sample pages.
- End-to-end test for prompt generation and palette enforcement.

## Acceptance Criteria for Phase 0
- This document committed to repo.
- Schema proposal and pipeline stages documented and approved.
- Migration and rollout path is clear with fallback.
