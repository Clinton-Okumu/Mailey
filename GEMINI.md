# Mailey — Project Context & Engineering Guidelines

## 1. Product Overview
**Mailey** is a stateless, API-key-driven form-to-email backend for static websites (modeled after Static Forms).
- **Core Flow:** Developers point standard HTML `<form action="https://api.mailey.dev/submit" method="POST">` or `fetch` requests with a public `accessKey` (`ml_live_...`) to Mailey. Mailey validates the request, blocks spam, formats the submitted fields into a clean HTML email, and dispatches it via Resend to the key owner's verified email address.
- **Scope Boundary:** Mailey is a standalone product completely separate from any other projects. Do not mix code, schemas, or references from other applications.
- **Core Constraint ($0/Month Infrastructure):** Every architectural decision must run on permanent free tiers without paid infrastructure dependencies.

---

## 2. Tech Stack & Free-Tier Targets
- **Backend API (`Backend/`):** Go (`net/http` standard router or `chi`, `pgx/v5` for PostgreSQL). Single static binary (~15–20 MB RAM).
- **Database:** PostgreSQL (Neon or Supabase free tier). Stores **only** `users` and `access_keys`—never store raw form submission payloads or file uploads.
- **Email Transport:** Resend REST API (`3,000 emails/month`, `100/day` free) abstracted behind a Go `MailProvider` interface so Brevo or AWS SES can be added later without changing handlers. Mailey acts as the single verified sender (`forms@mailey.dev`).
- **Rate Limiting:** In-memory Go token buckets (`golang.org/x/time/rate`) keyed by client IP and `accessKey` with periodic eviction of stale entries (no Redis required). Include per-key throttling to protect the shared Resend daily limit.
- **AI Enrichment (Opt-In, Fail-Open):** Free-tier LLM API (e.g., Gemini Flash / Cloudflare Workers AI) wrapped in a strict `1.5s` context timeout for spam filtering, subject intent tagging (`[🔥 Lead]`), and `mailto:` auto-reply draft generation. Must gracefully fall back to standard email delivery on timeout or error.
- **Dashboard (`Frontend/`):** React 19 + Vite + TypeScript + Tailwind CSS (`pnpm`, `oxlint`), deployed on Cloudflare Pages or Vercel.
- **Marketing & Docs (`Site/`):** Astro + Tailwind CSS, including `/llms.txt` for AI coding agent onboarding, deployed on Cloudflare Pages or Vercel.
- **Backend Hosting:** Multi-stage Docker build (`golang:alpine` -> `scratch`) deployed on Koyeb, Render, or Fly.io free tier.

---

## 3. Repository Structure
```text
Mailey/
├── GEMINI.md                     # This project guide
├── Backend/                      # Go API server
│   ├── main.go                   # Server boot, graceful shutdown
│   ├── internal/
│   │   ├── app/
│   │   │   └── app.go            # Application struct wiring config, DB, stores, mailer, & handlers
│   │   ├── routes/
│   │   │   └── routes.go         # HTTP router setup (SetupRoutes)
│   │   ├── api/
│   │   │   ├── auth_handler.go   # Register, login, mandatory account email verification
│   │   │   ├── key_handler.go    # Access key CRUD + allowed_domains management
│   │   │   └── submit_handler.go # Public POST /submit pipeline & /success HTML page
│   │   ├── store/
│   │   │   ├── database.go       # pgxpool setup & SQL migrations
│   │   │   ├── user_store.go     # User struct & PostgreSQL queries
│   │   │   └── key_store.go      # AccessKey struct, quota logic & PostgreSQL queries
│   │   ├── tokens/
│   │   │   └── tokens.go         # JWT auth tokens & email verification tokens
│   │   ├── middleware/
│   │   │   ├── auth.go           # HTTP-only cookie / JWT guard for /api/v1/*
│   │   │   ├── cors.go           # Permissive CORS on /submit, strict origin on /api/v1/*
│   │   │   └── ratelimit.go      # In-memory IP & key token-bucket limiter with TTL cleanup
│   │   ├── mailer/
│   │   │   ├── provider.go       # MailProvider interface
│   │   │   ├── resend.go         # Resend HTTP client implementation
│   │   │   └── template.go       # Clean responsive HTML email table formatter
│   │   ├── ai/
│   │   │   └── classifier.go     # Timeout-bounded spam/intent classifier
│   │   └── utils/
│   │       └── utils.go          # JSON/HTML response helpers & validation utilities
│   ├── go.mod
│   └── Dockerfile
├── Frontend/                     # Vite + React + TypeScript dashboard app
└── Site/                         # Astro marketing site, docs, & /llms.txt
```

---

## 4. Database Schema (PostgreSQL)
Keep the schema minimal and stateless regarding submissions. On the free tier, `access_keys.recipient_email` is locked to the owner's verified `users.email` to prevent third-party inbox spam.

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    email_verified BOOLEAN NOT NULL DEFAULT false,
    verification_token TEXT,
    plan TEXT NOT NULL DEFAULT 'free',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE access_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    public_key TEXT UNIQUE NOT NULL,      -- prefix: ml_live_
    recipient_email TEXT NOT NULL,        -- locked to owner's verified users.email on free plan
    allowed_domains TEXT[] DEFAULT '{}',  -- Origin/Referer domain restriction
    monthly_count INT NOT NULL DEFAULT 0,
    monthly_limit INT NOT NULL DEFAULT 250,
    last_reset_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ai_enabled BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_access_keys_public_key ON access_keys(public_key);
```

---

## 5. `POST /submit` Pipeline Rules
Every submission request must execute in this exact order:

1. **Body Size Cap & Payload Parsing:** Wrap `r.Body` with `http.MaxBytesReader` (e.g., 128 KB) before parsing `application/x-www-form-urlencoded`, `multipart/form-data`, or `application/json`.
2. **Honeypot Check:** If hidden `honeypot` or `_gotcha` fields are non-empty, silently return `200 OK` (or redirect) without touching the database or Resend quota.
3. **Key & Verification Check:** Look up `accessKey`. Reject if missing, `is_active = false`, or owner `email_verified = false` (never send mail to unverified addresses).
4. **Domain Lock Check:** If `allowed_domains` is non-empty, validate the request `Origin` or `Referer` hostname against the list.
5. **Quota Pre-Check & Lazy Reset:** If `now() - last_reset_at >= 30 days`, reset `monthly_count` to `0` and update `last_reset_at`. Reject with `429` if `monthly_count >= monthly_limit`.
6. **Reserved Magic Fields & Validation:**
   - Extract and exclude reserved keys (`accessKey`, `subject`, `redirectTo`, `honeypot`, `_gotcha`, `replyTo`) from the rendered email body.
   - Validate `redirectTo` (if provided): must be a valid `http://` or `https://` URL, and if `allowed_domains` is non-empty, its hostname must match `allowed_domains` (prevents open redirects).
7. **Reply-To Extraction:** Extract the visitor's submitted `email` field (or explicit `replyTo` field). Validate it as a single email address with no CR/LF characters before setting the outbound `Reply-To` header.
8. **Optional AI Triage (Opt-In, Fail-Open):** Only if `ai_enabled = true`, run spam/intent classification inside a strict `1.5s` timeout. Drop confirmed spam silently (without burning quota); otherwise prepend intent tag to subject and attach a `mailto:` reply draft button. Fall back to normal delivery on timeout/error.
9. **Atomic Quota Commit & Dispatch:** Atomically increment `monthly_count` (`WHERE monthly_count < monthly_limit`) and send via `MailProvider`. If dispatch fails due to a transient provider error, roll back/decrement the count.
10. **Respond:** Return `{"success": true}` if `Accept: application/json`, `302` redirect to validated `redirectTo` if supplied, or redirect to Mailey's hosted `/success` page.

---

## 6. Coding Conventions
- **Idiomatic Go:** Prefer standard library packages (`net/http`, `context`, `encoding/json`, `html/template`, `net/mail`) and minimal external dependencies (`pgx/v5`, `golang.org/x/crypto/bcrypt`, `golang.org/x/time/rate`).
- **Security First:** Never trust client-provided HTML without `html/template` auto-escaping in notification emails (prevents HTML injection inside recipient inboxes).
- **Stateless Mindset:** Do not suggest adding S3 buckets, Redis instances, background job queues, or submission history tables unless explicitly requested.
- **Error Handling:** Return structured JSON errors (`{"success": false, "error": "..."}`) for API/JSON callers and clean user-friendly HTML error pages for standard browser form submissions.
