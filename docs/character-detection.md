# Character Detection Pipeline

## Overview
Character detection identifies which character profiles appear on a page and
injects only those profiles into colorization prompts. This reduces prompt
size, improves consistency, and provides a basis for validation.

Core files:
- `src/lib/character-detection.ts`
- `src/lib/character-detection/support.ts`
- `src/lib/character-detection/types.ts`
- `src/lib/character-detection/colors.ts`

## Data Model
Character profiles are stored in Prisma under `CharacterProfile` and associated
with a project. Detection results are cached in `Page.analysisData.detection`.

## Pipeline
1. Load all profiles for the project.
2. Build a detection prompt from known profiles.
3. Call Gemini (vision) using `DETECTION_MODEL`.
4. Parse JSON output and normalize scene context.
5. Filter to active profiles (max 4).
6. Build prompt additions and optional reference images.
7. Validate colorization output (optional) to catch mismatches.

## Model and Concurrency
- `DETECTION_MODEL` is defined in `support.ts` and defaults to
  `gemini-3-flash-preview`.
- Concurrency is gated by `VISION_CONCURRENCY` using `withVisionSlot`.
- AI calls are wrapped with `withRetry` for rate-limit and transient failures.

## Caching
Detection results are cached in `Page.analysisData` when confidence is high
(>= 0.4). Cached results are reused to avoid redundant AI calls.

## Prompt Construction
- `buildCharacterDescriptions` compresses known profiles into a short list.
- `buildDetectionPrompt` asks Gemini to return a JSON object with:
  - `characters`: array of detected names
  - `sceneContext`: lighting, environment, and mood
  - `confidence`
- `buildCharacterReferenceData` adds text descriptions and loads reference
  images (if any) to support multi-modal prompting.

## Validation
`validateColorization` sends the output image back to Gemini and compares
expected hair/eye colors to detect mismatches. Validation is only enforced
when confidence is high to avoid false negatives.

## Where It Runs
- Batch processing: `src/app/api/projects/[id]/process/route.ts`
- Single page processing: `src/app/api/projects/[id]/pages/[pageId]/process/route.ts`

## Troubleshooting
- Low confidence results skip caching and validation.
- JSON parsing failures fall back to defaults and do not block processing.
- Increase `VISION_CONCURRENCY` if the project can handle more parallel calls.
- Ensure `GEMINI_API_KEY` or Vertex AI credentials are configured.
