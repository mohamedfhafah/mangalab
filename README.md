# 🎨 MangaLab

AI-powered manga colorization and translation platform built with Next.js, Prisma, Stripe, and Google Gemini/Vertex AI.

## Features

- 🎨 **AI Colorization** - Transform black & white manga to full color (Anime, Realistic, Soft styles)
- 🌐 **AI Translation** - Translate speech bubbles to 13+ languages
- 📊 **Multiple Resolutions** - HD (1080p), HD+ (1440p), 4K (2160p)
- 💳 **Credit System** - Pay-per-page with Stripe integration
- 📦 **Subscription Tiers** - Free, Pro, Pro+ plans with monthly credits
- 🔒 **Security** - Rate limiting, CAPTCHA, disposable email blocking

## Tech Stack

- **Frontend**: Next.js 16, React 19, TypeScript, Tailwind CSS
- **Backend**: Next.js API Routes, Prisma ORM
- **Database**: PostgreSQL (Neon recommended)
- **AI**: Google Gemini / Vertex AI (configurable via env vars)
- **Payments**: Stripe (subscriptions + one-time purchases)
- **Auth**: NextAuth.js v5 (credentials + OAuth)
- **Storage**: Vercel Blob Storage

## Quick Start

### 1. Clone & Install

```bash
git clone <your-repo>
cd mangalab
npm install
```

### 2. Environment Setup

Copy `.env.example` to `.env` and fill in:

```env
# Database (Neon PostgreSQL recommended)
DATABASE_URL="postgresql://..."

# NextAuth
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="your-secret-key"

# OAuth (optional)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""

# Gemini API (for page analysis)
GEMINI_API_KEY="your-gemini-api-key"

# Vertex AI (for image processing)
GOOGLE_CLOUD_PROJECT="your-gcp-project"
GOOGLE_APPLICATION_CREDENTIALS="./your-service-account.json"

# Stripe
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
# Optional: Stripe API version
STRIPE_API_VERSION="2023-10-16"

# reCAPTCHA v3 (optional)
NEXT_PUBLIC_RECAPTCHA_SITE_KEY=""
RECAPTCHA_SECRET_KEY=""

# Email (optional - Resend)
RESEND_API_KEY=""
EMAIL_FROM="MangaLab <noreply@yourdomain.com>"
REQUIRE_EMAIL_VERIFICATION="false"

# Download safeguards (optional)
MAX_DOWNLOAD_PAGES="500"
MAX_PDF_PAGES="200"

# Notifications transport (optional)
NEXT_PUBLIC_NOTIFICATIONS_TRANSPORT="sse"
NEXT_PUBLIC_NOTIFICATIONS_POLL_INTERVAL_MS="30000"

# Processing execution mode (optional)
PROCESSING_ASYNC_MODE="after"
```

### 3. Database Setup

```bash
# Push schema to database
npx prisma db push

# Generate Prisma client
npx prisma generate
```

### 4. Stripe Setup

```bash
# Install Stripe CLI (macOS)
brew install stripe/stripe-cli/stripe

# Login to Stripe
stripe login

# Forward webhooks to local server
stripe listen --forward-to http://localhost:3000/api/webhooks/stripe
```

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Google Cloud / Vertex AI Setup

1. Create a GCP project
2. Enable Vertex AI API
3. Create a service account with Vertex AI User role
4. Download JSON key and place in project root
5. Set `GOOGLE_APPLICATION_CREDENTIALS` to the path
6. Set `GOOGLE_CLOUD_PROJECT` to your project ID

## Production Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Import to Vercel
3. Add all environment variables
4. Deploy!

### Environment Variables for Production

- Set `NEXTAUTH_URL` to your production URL
- Generate a secure `NEXTAUTH_SECRET`
- Use production Stripe keys (`sk_live_...`)
- Set `REQUIRE_EMAIL_VERIFICATION=true` when you have a domain

### Feature Flags

- `AUTO_SERIES_BOOTSTRAP` (default: true when unset) triggers a background bootstrap job when a series is created or when a project is created for a series with no characters yet.
- `FEATURE_CHARACTER_GROUNDING` enables the grounding pipeline for character matching.

## Database Migrations

Use migrations for schema changes (avoid `db push` except for quick local prototyping).

```bash
# Create migration (after schema changes)
npx prisma migrate dev --name your_migration_name

# Apply migrations in production
npx prisma migrate deploy
```

CI enforces schema drift checks with `prisma migrate diff`.
See `docs/schema-migration-runbook.txt` for the full workflow.

## Project Structure

```
src/
├── app/                 # Next.js App Router
│   ├── (auth)/         # Auth pages (login, register)
│   ├── (dashboard)/    # Protected dashboard pages
│   ├── api/            # API routes
│   └── ...
├── components/         # React components
├── lib/               # Utilities (auth, prisma, stripe, gemini)
├── hooks/             # Custom React hooks
└── types/             # TypeScript types
```

## Documentation

See full documentation in `docs/README.md`.

## License

MIT
