# Deployment

## Vercel (Recommended)
1. Connect the Git repository in Vercel.
2. Configure environment variables from `.env.example`.
3. Ensure the database is reachable from Vercel (Neon or managed Postgres).
4. Deploy.

Database migrations for production:
```bash
npx prisma migrate deploy
```

## Stripe Webhooks
Configure the Stripe webhook endpoint to point at:
`https://<your-domain>/api/webhooks/stripe`

Set `STRIPE_WEBHOOK_SECRET` to the signing secret from Stripe.

## Storage
- If using Vercel Blob, set `BLOB_READ_WRITE_TOKEN`.
- If not using Blob, ensure `LOCAL_UPLOAD_ROOT` points to a writable
  directory (typically `public/uploads`).

## Self-Hosting
1. Provision PostgreSQL and set `DATABASE_URL`.
2. Set all required environment variables.
3. Build and run:
```bash
npm run build
npm run start
```

Ensure the runtime user can write to `LOCAL_UPLOAD_ROOT` if Blob is disabled.
