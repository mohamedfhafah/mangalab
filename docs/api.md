# API Reference

## Conventions
- Base URL: `/api`
- Auth: Session cookie from NextAuth (server calls `auth()`).
- Errors are JSON with `error` and an HTTP status.
- Rate limits return `429` and may include `Retry-After`.
- Credit gating uses `402` (Payment Required).

## Auth

### POST /api/auth/register
Auth: none

Request (JSON):
```json
{
  "name": "Alice",
  "email": "alice@example.com",
  "password": "StrongPass#123",
  "age": 21,
  "gender": "FEMALE",
  "captchaToken": "optional-token"
}
```

Response 201:
```json
{
  "message": "Account created! Please check your email to verify your account and receive your free credits.",
  "user": {
    "id": "cuid",
    "name": "Alice",
    "email": "alice@example.com",
    "plan": "FREE",
    "credits": 0,
    "createdAt": "2024-01-01T00:00:00.000Z"
  },
  "requiresVerification": true
}
```

Errors: 400, 409, 429, 500

### GET /api/auth/verify-email?token=...
Auth: none

Response:
```json
{
  "success": true,
  "message": "Email verified successfully! You have received 3 free credits."
}
```

Errors: 400

### POST /api/auth/resend-verification
Auth: none

Request (JSON):
```json
{ "email": "alice@example.com" }
```

Response:
```json
{ "success": true, "message": "Verification email sent! Please check your inbox." }
```

Errors: 400, 500

### POST /api/auth/forgot-password
Auth: none

Request (JSON):
```json
{ "email": "alice@example.com" }
```

Response:
```json
{ "success": true, "message": "If an account exists with that email, we sent a password reset link." }
```

Errors: 400, 429, 500

### POST /api/auth/reset-password
Auth: none

Request (JSON):
```json
{ "token": "reset-token", "password": "StrongPass#123", "confirmPassword": "StrongPass#123" }
```

Response:
```json
{ "success": true, "message": "Password reset successfully. You can now log in with your new password." }
```

Errors: 400, 500

### GET/POST /api/auth/[...nextauth]
Auth: none

Delegates to NextAuth for sign-in, callbacks, and session management.

## Uploads and Analysis

### POST /api/upload
Auth: required

Request (multipart/form-data):
- `file`: File
- `projectId` (optional): CUID

Response:
```json
{
  "success": true,
  "file": {
    "url": "/uploads/userId/uploads/projectId/123-file.png",
    "pathname": "userId/uploads/projectId/123-file.png",
    "filename": "page.png",
    "size": 12345,
    "type": "image/png"
  }
}
```

Errors: 400, 401, 429, 500

### POST /api/analyze
Auth: required

Request (JSON):
```json
{ "imageBase64": "..." }
```

Response:
```json
{
  "success": true,
  "analysis": {
    "isBlankPage": false,
    "isMangaPage": true,
    "hasText": true,
    "textLanguage": "ja",
    "confidence": 0.88,
    "description": "Two characters talking in a room."
  }
}
```

Errors: 400, 401, 500

### POST /api/contact
Auth: none

Request (JSON):
```json
{ "name": "Alice", "email": "alice@example.com", "subject": "Help", "message": "I need support." }
```

Response:
```json
{ "success": true, "message": "Your message has been sent successfully!" }
```

Errors: 400, 429, 500

## Projects

### POST /api/projects
Auth: required

Request (JSON):
```json
{
  "name": "My Project",
  "colorize": true,
  "translate": false,
  "colorStyle": "ANIME",
  "targetLang": "en",
  "resolution": "HD",
  "aiModel": "FLASH"
}
```

Response:
```json
{
  "success": true,
  "project": {
    "id": "cuid",
    "name": "My Project",
    "status": "DRAFT",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "colorize": true,
    "translate": false
  }
}
```

Errors: 400, 401, 404, 429, 500

### GET /api/projects
Auth: required

Response:
```json
{
  "projects": [
    {
      "id": "cuid",
      "name": "Project",
      "status": "DRAFT",
      "doColorize": true,
      "doTranslate": false,
      "resolution": "HD",
      "targetLang": "en",
      "pageCount": 12,
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-02T00:00:00.000Z",
      "firstPageUrl": "/uploads/..."
    }
  ]
}
```

Errors: 401, 500

### GET /api/projects/:id
Auth: required

Response:
```json
{ "project": { "id": "cuid", "name": "Project", "pages": [ { "id": "pageId", "pageNumber": 1 } ] } }
```

Errors: 401, 404, 500

### POST /api/projects/:id
Auth: required

Request (multipart/form-data):
- `files`: multiple File entries

Response:
```json
{
  "success": true,
  "pages": [
    { "id": "pageId", "pageNumber": 1, "originalUrl": "/uploads/...", "status": "PENDING" }
  ]
}
```

Errors: 400, 401, 404, 500

### DELETE /api/projects/:id
Auth: required

Response:
```json
{ "success": true }
```

Errors: 401, 404, 500

### PATCH /api/projects/:id/rename
Auth: required

Request (JSON):
```json
{ "name": "New Name" }
```

Response:
```json
{ "success": true, "project": { "id": "cuid", "name": "New Name" } }
```

Errors: 400, 401, 404, 500

### POST /api/projects/:id/duplicate
Auth: required

Response:
```json
{
  "success": true,
  "project": { "id": "newId", "name": "Original (copie)", "status": "DRAFT", "pageCount": 10 }
}
```

Errors: 401, 404, 500

### POST /api/projects/:id/process
Auth: required

Response:
```json
{ "success": true, "processed": 10, "failed": 0, "totalRetries": 2 }
```

If no pending pages:
```json
{ "message": "No pending pages to process" }
```

Errors: 401, 403, 402, 404, 500

### GET /api/projects/:id/download?output=zip&type=all
Auth: required

Response:
- `Content-Type: application/zip` or `application/pdf`
- `Content-Disposition: attachment; filename="project.zip"`

Errors: 401, 404, 500

## Pages

### POST /api/projects/:id/pages/:pageId/process
Auth: required

Request (JSON, all optional):
```json
{
  "prompt": "Custom prompt",
  "style": "ANIME",
  "resolution": "HD",
  "targetLang": "en",
  "actions": { "colorize": true, "translate": false }
}
```

Response 202:
```json
{ "success": true, "message": "Processing started", "pageId": "pageId" }
```

Errors: 400, 401, 402, 404, 500

### DELETE /api/projects/:id/pages/:pageId
Auth: required

Response:
```json
{ "success": true }
```

Errors: 401, 404, 500

## References

### GET /api/projects/:id/references
Auth: required

Response:
```json
{ "references": [ { "id": "refId", "imageUrl": "/uploads/...", "label": "front" } ] }
```

Errors: 401, 404, 500

### POST /api/projects/:id/references
Auth: required

Request (multipart/form-data):
- `files`: multiple File entries
- `extract` (optional): `true|false`
- `label` (optional): string

Response:
```json
{ "success": true, "references": [ { "id": "refId", "imageUrl": "/uploads/..." } ] }
```

Errors: 400, 401, 404, 500

### DELETE /api/projects/:id/references?refId=...
Auth: required

Response:
```json
{ "success": true }
```

Errors: 400, 401, 404, 500

## Characters

### GET /api/projects/:id/characters
Auth: required

Response:
```json
{ "profiles": [ { "id": "charId", "name": "Hero", "hairColor": "#FFD700" } ] }
```

Errors: 401, 404, 500

### POST /api/projects/:id/characters
Auth: required

Request (JSON):
```json
{
  "name": "Hero",
  "description": "Main character",
  "hairColor": "blonde",
  "eyeColor": "blue",
  "skinTone": "#FDE68A",
  "outfits": [ { "name": "Default", "primary": "#FF6B00" } ],
  "features": "Headband"
}
```

Response 201:
```json
{ "profile": { "id": "charId", "name": "Hero", "hairColor": "#FFD700" } }
```

Errors: 400, 401, 404, 409, 500

### GET /api/projects/:id/characters/:charId
Auth: required

Response:
```json
{ "profile": { "id": "charId", "name": "Hero" } }
```

Errors: 401, 404, 500

### PATCH /api/projects/:id/characters/:charId
Auth: required

Request (JSON):
```json
{ "hairColor": "#FFB6C1", "features": "Scar" }
```

Response:
```json
{ "profile": { "id": "charId", "hairColor": "#FFB6C1" } }
```

Errors: 400, 401, 404, 409, 500

### DELETE /api/projects/:id/characters/:charId
Auth: required

Response:
```json
{ "success": true }
```

Errors: 401, 404, 500

### POST /api/projects/:id/characters/from-search
Auth: required

Request (JSON):
```json
{ "query": "Naruto", "maxCharacters": 5 }
```

Response:
```json
{
  "success": true,
  "seriesName": "Naruto",
  "artStyle": "Vibrant anime colors",
  "characters": [ { "name": "Naruto", "hairColor": "#FFD700" } ]
}
```

Errors: 400, 401, 404, 500

### POST /api/projects/:id/characters/from-text
Auth: required

Request (JSON):
```json
{ "description": "Naruto: blonde hair, blue eyes" }
```

Response:
```json
{ "success": true, "parsed": [ { "name": "Naruto", "hairColor": "#FFD700" } ] }
```

Errors: 400, 401, 404, 500

### POST /api/projects/:id/characters/ultra-analysis
Auth: required

Request (JSON):
```json
{ "mangaName": "Naruto", "textDescription": "Team 7" }
```

Response:
```json
{ "success": true, "cost": 100, "profiles": [ { "name": "Naruto" } ] }
```

Errors: 401, 402, 404, 500

## Notifications

### GET /api/notifications
Auth: required

Query params:
- `limit` (default 20)
- `offset` (default 0)
- `unreadOnly` (true|false)

Response:
```json
{ "notifications": [ { "id": "id", "title": "..." } ], "unreadCount": 2, "total": 10 }
```

Errors: 401, 500

### POST /api/notifications
Auth: required

Request (JSON):
```json
{ "type": "ANNOUNCEMENT", "title": "Hello", "message": "Welcome" }
```

Response:
```json
{ "success": true, "notification": { "id": "id", "title": "Hello" } }
```

Errors: 400, 401, 500

### PATCH /api/notifications/:id
Auth: required

Request (JSON):
```json
{ "action": "read" }
```

Response:
```json
{ "success": true, "notification": { "id": "id", "read": true } }
```

Errors: 400, 401, 404, 500

### DELETE /api/notifications/:id
Auth: required

Response:
```json
{ "success": true }
```

Errors: 401, 404, 500

### POST /api/notifications/mark-all-read
Auth: required

Response:
```json
{ "success": true, "message": "Marked 5 notifications as read" }
```

Errors: 401, 500

### GET /api/notifications/stream
Auth: required

Response is `text/event-stream`. Example event:
```
data: {"type":"connected","userId":"cuid"}

```

Errors: 401

## Billing and User

### POST /api/checkout
Auth: required

Request (JSON):
```json
{ "packId": "starter" }
```

Or for subscriptions:
```json
{ "planId": "pro", "billingPeriod": "monthly" }
```

Response:
```json
{ "url": "https://checkout.stripe.com/..." }
```

Errors: 400, 401, 429, 500

### GET /api/verify-payment?session_id=...
Auth: required

Response:
```json
{ "fulfilled": true, "creditsAdded": 50, "alreadyProcessed": false }
```

Errors: 400, 401, 403, 500

### POST /api/billing/portal
Auth: required

Response:
```json
{ "url": "https://billing.stripe.com/session/..." }
```

Errors: 400, 401, 500

### POST /api/billing/switch
Auth: required

Request (JSON):
```json
{ "targetPeriod": "yearly" }
```

Response:
```json
{ "success": true, "newPeriod": "yearly", "newPrice": 99, "nextBillingDate": "..." }
```

Errors: 400, 401, 500

### POST /api/billing/cancel
Auth: required

Response:
```json
{ "success": true, "cancelAt": "2024-01-01T00:00:00.000Z" }
```

Errors: 400, 401, 500

### POST /api/billing/fix
Auth: required

Response:
```json
{ "success": true, "message": "Subscription data synced from Stripe", "syncedFields": ["billingPeriod"] }
```

Errors: 400, 401, 404, 500

### GET /api/user/billing
Auth: required

Response:
```json
{ "plan": "FREE", "credits": 3, "isUnlimited": false, "subscriptionStatus": "NONE" }
```

Errors: 401, 404, 500

### GET /api/user/stats
Auth: required

Response:
```json
{
  "user": { "name": "Alice", "credits": 10, "accountAgeDays": 30 },
  "projects": { "total": 2, "breakdown": { "COMPLETED": 1 } },
  "pages": { "total": 20, "completed": 18, "processingRate": 90 },
  "usage": { "totalCreditsUsed": 25, "period": "30 days" },
  "recentActivity": []
}
```

Errors: 401, 500

### GET /api/user/credits/history
Auth: required

Response:
```json
{
  "user": { "credits": 3, "plan": "FREE", "isUnlimited": false },
  "summary": { "totalCreditsUsed": 12, "totalProjects": 2 },
  "monthlyBreakdown": [ { "month": "Jan 2024", "credits": 5 } ],
  "projects": []
}
```

Errors: 401, 500

### PATCH /api/user/update
Auth: required

Request (JSON):
```json
{ "name": "New Name" }
```

Response:
```json
{ "user": { "id": "cuid", "name": "New Name" } }
```

Errors: 400, 401, 500

## Admin

### GET /api/admin/stats
Auth: admin

Response:
```json
{ "users": { "total": 100 }, "projects": { "total": 200 }, "usage": { "requestsToday": 50 } }
```

Errors: 401, 403, 500

### GET /api/admin/users
Auth: admin

Query params:
- `page`, `limit`, `search`

Response:
```json
{ "users": [ { "id": "cuid", "email": "a@example.com" } ], "pagination": { "page": 1, "pages": 5 } }
```

Errors: 401, 403, 500

### PATCH /api/admin/users
Auth: admin

Request (JSON):
```json
{ "userId": "cuid", "action": "addCredits", "value": 10 }
```

Response:
```json
{ "success": true, "message": "Added 10 credits", "user": { "id": "cuid", "credits": 10 } }
```

Errors: 400, 401, 403, 404, 500

### GET /api/admin/blocked
Auth: admin

Query params:
- `page`, `limit`, `type` (IP|FINGERPRINT|USER)

Response:
```json
{ "entities": [ { "id": "id", "type": "IP", "value": "1.2.3.4" } ], "pagination": { "page": 1 } }
```

Errors: 401, 403, 500

### DELETE /api/admin/blocked
Auth: admin

Request (JSON):
```json
{ "id": "blockedId" }
```

Response:
```json
{ "success": true }
```

Errors: 400, 401, 403, 500

### GET /api/admin/logs
Auth: admin

Query params:
- `page`, `limit`, `endpoint`, `success`, `dateFrom`, `dateTo`

Response:
```json
{ "logs": [ { "id": "id", "endpoint": "process", "success": true } ], "pagination": { "page": 1 } }
```

Errors: 401, 403, 500

### GET /api/admin/rate-limits
Auth: admin

Response:
```json
{ "totalActive": 12, "byType": { "ips": 10, "users": 2 }, "topIps": [], "topUsers": [] }
```

Errors: 401, 403, 500

### POST /api/admin/fix-user
Auth: admin

Request (JSON):
```json
{ "email": "user@example.com", "stripeCustomerId": "cus_123", "billingPeriod": "MONTHLY" }
```

Response:
```json
{ "success": true, "message": "User subscription data fixed", "before": { "status": "NONE" }, "after": { "status": "ACTIVE" } }
```

Errors: 400, 401, 403, 404, 500

## Webhooks

### POST /api/webhooks/stripe
Auth: Stripe signature header required

Notes:
- The request body must be raw text.
- Requires `STRIPE_WEBHOOK_SECRET`.

Response:
```json
{ "received": true }
```

Errors: 400, 500
