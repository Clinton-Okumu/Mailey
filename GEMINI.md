# Mailey — Project Context & Engineering Guidelines

## 1. Product Overview
**Mailey** is an API-key-driven form-to-email backend for static websites (modeled after Static Forms), with a dashboard Inbox, Leads pipeline, and hosted MCP server.
- **Core Flow:** Developers point standard HTML `<form action="https://api.mailey-mail.co.ke/submit" method="POST">` or `fetch` requests with a public `accessKey` (`ml_live_...`) to Mailey. Mailey validates the request, blocks spam, formats the submitted fields into a clean dark-themed HTML email (logo, reference code, humanized ordered fields), persists the submission for the dashboard Inbox, and dispatches it via Resend to the key owner's verified email address. Dashboard test emails are marked `[TEST]` and are not persisted.
- **Scope Boundary:** Mailey is a standalone product completely separate from any other projects. Do not mix code, schemas, or references from other applications.
- **Core Constraint ($0/Month Infrastructure):** Every architectural decision must run on permanent free tiers without paid infrastructure dependencies.

---

## 2. Tech Stack & Free-Tier Targets
- **Backend API (`Backend/`):** Go (`net/http` standard router or `chi`, `pgx/v5` for PostgreSQL). Single static binary (~15–20 MB RAM).
- **Database:** PostgreSQL (Neon or Supabase free tier). Stores `users`, `access_keys`, `submissions`, `leads`, and `api_tokens` (only SHA-256 hashes of personal tokens). Never store file attachments. On the free tier, `access_keys.recipient_email` is locked to the owner's verified `users.email` to prevent third-party inbox spam.
- **Email Transport:** Resend REST API (`3,000 emails/month`, `100/day` free) abstracted behind a Go `MailProvider` interface so Brevo or AWS SES can be added later without changing handlers. Mailey acts as the single verified sender (`forms@mailey-mail.co.ke`); emails embed the logo as a CID inline attachment.
- **MCP Server:** Hosted Streamable-HTTP MCP at `POST /mcp`, authenticated by scoped personal API tokens (`ml_tok_...`; `read` < `write` < `manage`) created in Agent access, or a dashboard session JWT (treated as `manage`). Destructive tools (`delete_*`, `rotate_form_key`) require `manage` scope plus `confirm_destructive=true`.
- **Leads:** Submissions can be auto-tracked (`auto_track_leads`) or promoted manually into stages (`new`, `contacted`, `qualified`, `won`, `lost`) with notes and next follow-up. Lead JSON/API exposes both `created_at` (when tracked) and enriched `submission_created_at` (when the original submission arrived).
- **Rate Limiting:** In-memory Go token buckets (`golang.org/x/time/rate`) keyed by client IP and `accessKey` with periodic eviction of stale entries (no Redis required). Include per-key throttling to protect the shared Resend daily limit.
- **AI Enrichment (Opt-In, Fail-Open):** Free-tier LLM API (e.g., Gemini Flash / Cloudflare Workers AI) wrapped in a strict `1.5s` context timeout for spam filtering, subject intent tagging (`[🔥 Lead]`), and `mailto:` auto-reply draft generation. Must gracefully fall back to standard email delivery on timeout or error.
- **Dashboard (`Frontend/`):** React 19 + Vite + TypeScript + Tailwind CSS (`pnpm`, `oxlint`), deployed on Cloudflare Pages or Vercel.
- **Marketing & Docs (`Site/`):** Vite + React marketing site, including `/llms.txt` for AI coding agent onboarding, deployed on Cloudflare Pages or Vercel.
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
│   │   │   ├── api_token_handler.go # Scoped personal API tokens (create/list/revoke, plaintext shown once)
│   │   │   ├── mcp_handler.go    # Hosted Streamable-HTTP MCP server (scope + confirm gating)
│   │   │   ├── auth_handler.go   # Register, login, mandatory account email verification
│   │   │   ├── key_handler.go    # Access key CRUD + allowed_domains management
│   │   │   ├── submission_handler.go # Inbox list/update/delete
│   │   │   ├── lead_handler.go   # Leads pipeline, stages, untracked submissions
│   │   │   ├── submit_handler.go # Public POST /submit pipeline & /success HTML page
│   │   ├── store/
│   │   │   ├── database.go       # pgxpool setup & SQL migrations
│   │   │   ├── user_store.go     # User struct & PostgreSQL queries
│   │   │   ├── key_store.go      # AccessKey struct, quota logic & PostgreSQL queries
│   │   │   ├── submission_store.go # Inbox submissions (JSONB fields)
│   │   │   ├── lead_store.go     # Leads pipeline (joined submission data + submission_created_at)
│   │   │   └── api_token_store.go # Scoped API tokens (hash-only storage, revoke)
│   │   ├── tokens/
│   │   │   └── tokens.go         # JWT sessions, ml_live_ keys & ml_tok_ API tokens
│   │   ├── middleware/
│   │   │   ├── auth.go           # Cookie/JWT guard for /api/v1/* (+ MCP API-token scopes)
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
└── Site/                         # Vite + React marketing site, /llms.txt for agents
```

---

## 4. Database Schema (PostgreSQL)
Keep the schema minimal. Submissions and leads are persisted for the dashboard; personal API tokens store only SHA-256 hashes. On the free tier, `access_keys.recipient_email` is locked to the owner's verified `users.email` to prevent third-party inbox spam.

```sql
users (id, email UNIQUE, password_hash, google_sub UNIQUE, email_verified, verification_token,
       verification_token_expires_at, verification_sent_at, plan, referral_source,
       account_type, full_name, timezone, email_prefs JSONB, token_version, created_at)

access_keys (id, user_id FK, label, public_key UNIQUE,  -- prefix: ml_live_
             recipient_email, allowed_domains TEXT[], monthly_count, monthly_limit,
             last_reset_at, ai_enabled, auto_track_leads, is_active, created_at)

submissions (id, access_key_id FK, user_id FK, subject, sender_email,
             fields JSONB, is_spam, is_read, ai_intent_tag, ai_reply_draft,
             source_host, created_at)

leads (id, user_id FK, access_key_id FK, submission_id UNIQUE FK NULL ON DELETE SET NULL,
       name, email, subject, message, stage, notes, next_follow_up, created_at, updated_at)
-- Lead API additionally exposes joined submission fields/source/AI data and
-- `submission_created_at` (original submission time) alongside `created_at` (when tracked).

api_tokens (id, user_id FK, name, token_hash UNIQUE, token_prefix, scope,
            last_used_at, expires_at, revoked_at, created_at)
-- scope: read < write < manage. Plaintext (ml_tok_...) shown once at creation.
```

---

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
9. **Atomic Quota Commit & Dispatch:** Atomically increment `monthly_count` (`WHERE monthly_count < monthly_limit`) and send via `MailProvider`, with a unique form-derived `<PREFIX>-XXXXXXXX` reference (e.g. `CF-1A2B3C4D` for "Contact form") in the subject and body (prevents client threading) plus a hidden preheader. If dispatch fails due to a transient provider error, roll back/decrement the count.
10. **Persist + Optional Lead Tracking:** Store the submission for the Inbox (best-effort); if `auto_track_leads` is enabled, also create a Lead linked by `submission_id`. Dashboard test emails skip persistence entirely.
11. **Respond:** Return `{"success": true}` if `Accept: application/json`, `302` redirect to validated `redirectTo` if supplied, or redirect to Mailey's hosted `/success` page.

---

## 6. Coding Conventions
- **Idiomatic Go:** Prefer standard library packages (`net/http`, `context`, `encoding/json`, `html/template`, `net/mail`) and minimal external dependencies (`pgx/v5`, `golang.org/x/crypto/bcrypt`, `golang.org/x/time/rate`).
- **Security First:** Never trust client-provided HTML without `html/template` auto-escaping in notification emails (prevents HTML injection inside recipient inboxes).
- **Minimal-State Mindset:** Prefer the existing PostgreSQL tables and in-memory limiters. Do not suggest S3 buckets, Redis instances, or background job queues unless explicitly requested. Personal API tokens are stored as SHA-256 hashes only; MCP destructive tools require `manage` scope plus `confirm_destructive=true`.
- **Error Handling:** Return structured JSON errors (`{"success": false, "error": "..."}`) for API/JSON callers and clean user-friendly HTML error pages for standard browser form submissions.
