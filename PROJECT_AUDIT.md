# MangaLab Project Audit

## Overview
- Next.js 16 (App Router) with React 19, Prisma/PostgreSQL, NextAuth (JWT), Stripe checkout/webhooks, Google Gemini (Vertex + REST), Tailwind/Framer.
- Storage via Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set; otherwise files are written under `public/uploads`.
- Notifications use Prisma + SSE; credit accounting happens in `src/app/api/projects/[id]/process/route.ts`.

## Strengths
- Input validation on registration/contact using Zod (`src/app/api/auth/register/route.ts`, `src/app/api/contact/route.ts`).
- Processing route checks credit balance before running work and records usage/deductions (`src/app/api/projects/[id]/process/route.ts`).
- SSE notifications and the payment verifier guard against missed webhooks (`src/components/PaymentVerifier.tsx`, `src/app/api/verify-payment/route.ts`).
- Prisma schema includes helpful indexes/relations for auth, projects, rate limits, and security events.

## Vulnerabilities & Security Gaps
- Unauthenticated credit backdoor: `src/app/api/admin/fix-credits/route.ts` increments 500 credits and sets a Stripe customer id for a hard-coded user with no auth/role check.
- Admin seeding scripts include hard-coded admin credentials (`scripts/create-admin.ts`, `src/scripts/grant-admin.ts`); dangerous if run in production or exposed.
- File uploads accept any file type when adding pages (`src/app/api/projects/[id]/route.ts`) and storage lacks type enforcement (`src/lib/storage.ts`); uploads are public (Vercel Blob `access: 'public'` or `public/uploads/...`).
- Abuse protection code is unused: rate limiting/blocking (`src/lib/security.ts`) and CAPTCHA (`src/lib/captcha.ts`) are never applied, so auth/contact/upload/AI endpoints are unthrottled.
- OAuth providers use `allowDangerousEmailAccountLinking: true` with no email verification (`src/lib/auth.ts`), enabling account linking/takeover via unverified emails.
- Stripe webhook handler references nonexistent enums `NotificationPriority.NORMAL`/`URGENT`, breaking webhook processing (`src/app/api/webhooks/stripe/route.ts`).
- Fallback payment verifier can double-credit because there is no idempotency store; it trusts Stripe metadata and `updatedAt` heuristics (`src/app/api/verify-payment/route.ts`).
- Gemini clients are created even when keys/ADC are missing (`src/lib/analysis.ts`, `src/lib/gemini.ts`), leading to runtime crashes if endpoints are hit without config.
- Remote image allow-list omits Blob hosts like `*.blob.vercel-storage.com` (`next.config.ts`), so Next/Image cannot safely serve uploaded blobs.

## Functional / Configuration Issues
- `src/app/api/projects/route.ts` does not validate `aiModel` and allows any resolution choice until processing fails for credits.
- Typo in rate limit tiers (`proPLus`) in `src/lib/security.ts`.
- Notification email sending is stubbed only (`src/lib/notifications.ts`).
- README is still the default Next.js template; missing setup, Prisma migration, Stripe, Vertex/Gemini, and auth configuration steps.

## Missing Configuration
- `.env.example` omits required Stripe keys (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY`/`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`), Gemini model names, and Google ADC/credential settings.
- Stripe client pins API version `2024-12-18.acacia` (`src/lib/stripe.ts`), a nonstandard future version likely to break.
- Proxy-based route protection (`src/proxy.ts`) depends on Next.js "proxy" support; verify hosting runtime or protections may not run.
- No Node version pin (.nvmrc/.node-version).

## Testing Gaps
- Only Gemini retry logic tests exist (`src/lib/gemini.test.ts`); no coverage for auth, projects, uploads, credit accounting, notifications, or billing.
- No integration/e2e tests for core flows (register/login, create/upload/process project, purchase credits, webhook + verifier idempotency).
- No security/abuse tests (rate limiting, blocked entities, captcha).

## Recommended Next Steps
1) Remove or lock down `/api/admin/fix-credits` and other admin utilities behind auth/role checks.
2) Add file-type validation to uploads and avoid public storage; prefer private Blob buckets or signed URLs.
3) Wire rate limiting + captcha into auth/contact/upload/analyze/process endpoints and log/block abusive traffic.
4) Fix Stripe webhook enum values, add idempotency for session ids, switch to Stripe price IDs, and supply missing env vars with a safe API version.
5) Harden auth (disable dangerous email linking or enforce verified emails), add email verification, and update README/setup docs.
6) Expand tests to cover API routes, credit accounting, uploads, Stripe flows, and SSE notifications.
