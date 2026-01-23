# Architecture

## Overview
MangaLab is a Next.js App Router application with server-side API routes that
coordinate AI image generation, translation, storage, and billing. The core
stack is:
- Next.js App Router for UI and API routes.
- Prisma + PostgreSQL for persistence.
- Google Gemini / Vertex AI for image generation and analysis.
- Stripe for subscriptions and credit packs.
- Vercel Blob or local filesystem for storage.

## Folder Structure
Top-level structure and responsibilities:
- `src/app`: App Router pages and layouts.
- `src/app/api`: API routes (server-only handlers).
- `src/components`: UI components and feature-level composition.
- `src/lib`: server and shared logic (auth, storage, AI, billing, notifications).
- `src/hooks`: custom React hooks.
- `src/providers`: React context providers.
- `src/types`: shared TypeScript types.
- `prisma`: schema and migrations.
- `public`: static assets and local uploads (when Blob is disabled).
- `scripts`: operational scripts (model checks, maintenance).
- `docs`: internal documentation.

## Key Abstractions
- Auth: `src/lib/auth.ts`, `src/lib/auth.config.ts` using NextAuth v5 and Prisma
  adapter. Session-aware APIs call `auth()` on the server.
- Data access: `src/lib/prisma.ts` provides the Prisma client; schema is defined
  in `prisma/schema.prisma`.
- Storage: `src/lib/storage.ts` abstracts Vercel Blob and local filesystem. All
  API routes store files through this layer and access via URLs.
- AI generation: `src/lib/gemini.ts` owns image generation and translation
  prompts, model selection, and retry behavior.
- Character detection: `src/lib/character-detection.ts` and
  `src/lib/character-detection/*` provide character detection, prompt building,
  reference image loading, and output validation.
- Page analysis: `src/lib/analysis.ts` uses Gemini to detect blank pages and
  text presence.
- Billing: `src/lib/stripe.ts` and `src/lib/pricing.ts` handle tier pricing and
  Stripe integration.
- Notifications: `src/lib/notifications.ts` stores notifications and supports
  SSE delivery via `/api/notifications/stream`.
- Security and rate limiting: `src/lib/security.ts` and
  `src/lib/rate-limit.ts` handle IP/fingerprint checks and rate limits.
- Logging: `src/lib/logger.ts` standardizes server/client logging.

## Data Flow
### Auth
1. User registers via `/api/auth/register` and receives verification email.
2. Login handled by NextAuth endpoints at `/api/auth/[...nextauth]`.
3. Server routes call `auth()` to enforce access.

### Uploads and Projects
1. Files are uploaded via `/api/upload` or `/api/projects/:id`.
2. Storage layer writes to Blob or local `public/uploads` and returns URLs.
3. `Project` and `Page` records are created in Prisma.

### Processing (Batch)
1. `/api/projects/:id/process` loads pending pages and validates credits.
2. Optional character detection uses `page.analysisData` cache.
3. Gemini colorization/translation runs with retries and concurrency limits.
4. Page records are updated; project progress and usage logs are updated.
5. SSE notifications notify the client when processing completes.

### Processing (Single Page)
1. `/api/projects/:id/pages/:pageId/process` validates input and deducts a
   single credit.
2. Uses `after()` to run processing asynchronously to avoid timeouts.
3. Writes processed images to storage and updates page status.

### Billing and Credits
1. `/api/checkout` creates Stripe Checkout sessions for packs/subscriptions.
2. Stripe webhooks (`/api/webhooks/stripe`) update credits and subscription
   state.
3. `/api/verify-payment` provides a fallback reconciliation path.

### Notifications
1. Events generate notification records in Prisma.
2. `/api/notifications/stream` delivers SSE events to active clients.

## Design Decisions
- App Router keeps server routes and UI colocated and leverages streaming.
- Storage abstraction allows easy swap between Blob and local files without
  API changes.
- Credit checks occur before expensive AI work to avoid free processing.
- `processedPayment` table provides idempotency for billing fulfillment.
- Character detection results are cached in `Page.analysisData` to reduce
  repeated AI calls.
- SSE was chosen over WebSockets for simplicity and serverless compatibility.
- AI calls include retries with exponential backoff and jitter for stability.

## Operational Considerations
- Rate limits are enforced on sensitive endpoints.
- Admin endpoints surface security events, rate limits, and usage logs.
- Local storage requires `LOCAL_UPLOAD_ROOT` to be configured and writable.
