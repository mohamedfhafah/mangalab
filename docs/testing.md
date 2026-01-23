# Testing

## Commands
- Unit tests: `npm run test`
- Coverage: `npm run test:coverage`
- Type check: `npx tsc --noEmit`
- Lint: `npm run lint`

## Notes
- Some tests rely on environment variables (see `.env.example`).
- Integration tests may hit external services; keep credentials available when
  needed, or skip via local configuration.

## Writing Tests
- Co-locate tests with modules (`*.test.ts`).
- Prefer testing pure functions in `src/lib`.
- Keep fixtures small and focused.
