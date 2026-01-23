# Colorization and Translation

## Overview
Image generation is handled by `src/lib/gemini.ts`. The module supports
colorization, translation, and combined colorize+translate workflows.

Core functions:
- `colorizePage`
- `translatePage`
- `colorizeAndTranslatePage`

## Model Selection
Model choice is based on resolution and optional user preference:
- `GEMINI_PRO_MODEL_NAME` (default: `gemini-3-pro-image-preview`) for HD+ and 4K
  or when `aiModel` is explicitly `PRO`.
- `GEMINI_FLASH_MODEL_NAME` (default: `gemini-2.5-flash-image`) for HD when
  `aiModel` is `FLASH` or unspecified.

If a Pro request fails, the system falls back once to the Flash model at HD.

## Resolution Mapping
Resolution to image size mapping:
- `HD` -> 1K
- `HD_PLUS` -> 2K
- `FOUR_K` -> 4K

The generator outputs PNG files.

## Prompts and Styles
Color styles are defined by `ColorStyle`:
- `ANIME`
- `REALISTIC`
- `SOFT`
- `CUSTOM`

`colorizePage` and `colorizeAndTranslatePage` always include the base style
prompt, then append the custom prompt (character profiles and lighting).

## Reference Images
When profiles include `referenceImageUrl`, the pipeline loads those images and
adds them to the multi-modal prompt. This improves character consistency.

## Translation
`translatePage` replaces all text with a target language while preserving the
layout. Language names are mapped in `gemini.ts` (for example, `en` -> English).

## Where It Runs
- Batch processing: `src/app/api/projects/[id]/process/route.ts`
- Single page processing: `src/app/api/projects/[id]/pages/[pageId]/process/route.ts`

## Credits and Limits
- Batch processing deducts credits based on resolution and model tier.
- Single-page processing deducts 1 credit per request.
- Credit checks are enforced before work starts.

## Configuration
Required for image generation:
- `GOOGLE_CLOUD_PROJECT`
- `GOOGLE_APPLICATION_CREDENTIALS`

Optional overrides:
- `GEMINI_PRO_MODEL_NAME`
- `GEMINI_FLASH_MODEL_NAME`

Text/analysis-only calls can use `GEMINI_API_KEY` when set.
