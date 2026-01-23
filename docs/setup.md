# Environment Setup

## Prerequisites
- Node.js 20+ and npm.
- PostgreSQL database (Neon or local).
- Google Cloud project with Vertex AI enabled.
- Optional: Stripe CLI for local webhook testing.

## Install
```bash
npm install
```

## Database
```bash
npx prisma db push
npx prisma generate
```

If you use migrations instead of db push:
```bash
npx prisma migrate dev --name init
```

## Environment Variables
Start from `.env.example`.

### Core
- `DATABASE_URL`: PostgreSQL connection string.
- `NEXTAUTH_URL`: base URL for auth callbacks.
- `NEXTAUTH_SECRET`: NextAuth secret.

### OAuth (optional)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`

### AI (Gemini / Vertex)
- `GEMINI_API_KEY`: Gemini API key (used for text/analysis when set).
- `GOOGLE_CLOUD_PROJECT`: Vertex AI project ID (required for image generation).
- `GOOGLE_APPLICATION_CREDENTIALS`: path to service account JSON.
- `GOOGLE_CLOUD_LOCATION`: present in `.env.example` for compatibility; the
  app currently uses `global` for Vertex AI image generation.
- `GEMINI_PRO_MODEL_NAME`: optional override for the Pro image model.
- `GEMINI_FLASH_MODEL_NAME`: optional override for the Flash image model.
- `VISION_CONCURRENCY`: max concurrent detection/validation calls.

### Stripe
- `STRIPE_SECRET_KEY`
- `STRIPE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
- `STRIPE_WEBHOOK_SECRET`

### Storage
- `BLOB_READ_WRITE_TOKEN`: enables Vercel Blob storage.
- `LOCAL_UPLOAD_ROOT`: local storage root (set to `public/uploads` when Blob is
  not configured).

### Email
- `RESEND_API_KEY`: Resend API key.
- `EMAIL_FROM`: sender address.
- `REQUIRE_EMAIL_VERIFICATION`: `true|false`.
- `NEXT_PUBLIC_APP_URL`: used in notification links.

### Security
- `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`
- `RECAPTCHA_SECRET_KEY`

### Logging
- `LOG_LEVEL`: `debug|info|warn|error`.
- `NEXT_PUBLIC_LOG_LEVEL`: client-side override.

## Local Development
```bash
npm run dev
```

## Stripe Webhooks (Local)
```bash
stripe login
stripe listen --forward-to http://localhost:3000/api/webhooks/stripe
```

## Notes
- If `BLOB_READ_WRITE_TOKEN` is unset, the app writes to `LOCAL_UPLOAD_ROOT`.
- For image generation, Vertex AI runs in the `global` location in
  `src/lib/gemini.ts`.
