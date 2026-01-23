# Contributing

## Workflow
1. Create a branch for your change.
2. Make focused commits.
3. Run tests and lint checks.
4. Open a pull request with a clear summary.

## Development Setup
- Install dependencies: `npm install`
- Configure environment: see `docs/setup.md`
- Run dev server: `npm run dev`

## Quality Checks
Run before submitting:
```bash
npm run lint
npx tsc --noEmit
npm run test
```

## Code Style
- Use TypeScript and keep types explicit for public APIs.
- Prefer small, composable modules.
- Keep API handlers thin; move logic to `src/lib`.

## Tests
- Add or update tests for logic changes.
- Keep tests close to the modules they cover.
