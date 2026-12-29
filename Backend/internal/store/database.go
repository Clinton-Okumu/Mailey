package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrNotFound             = errors.New("record not found")
	ErrDuplicateEmail       = errors.New("email already registered")
	ErrQuotaExceeded        = errors.New("monthly quota exceeded")
	ErrVerificationExpired  = errors.New("verification token expired")
	ErrGoogleAccountLinked  = errors.New("google account already linked")
	ErrPasswordResetExpired = errors.New("password reset token expired")
	ErrFormLimitExceeded    = errors.New("form limit reached for user")
)

// Open initializes a pgxpool.Pool tuned for free-tier PostgreSQL hosts (Neon/Supabase).
func Open(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse database url: %w", err)
	}

	cfg.MaxConns = 10
	cfg.MinConns = 1
	cfg.MaxConnLifetime = 30 * time.Minute
	cfg.MaxConnIdleTime = 5 * time.Minute

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create pgx pool: %w", err)
	}

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	if err := pool.Ping(pingCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping database: %w", err)
	}

	return pool, nil
}

const schemaSQL = `
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    google_sub TEXT,
    email_verified BOOLEAN NOT NULL DEFAULT false,
    verification_token TEXT,
    verification_token_expires_at TIMESTAMPTZ,
    verification_sent_at TIMESTAMPTZ,
    password_reset_token_hash TEXT,
    password_reset_token_expires_at TIMESTAMPTZ,
    password_reset_sent_at TIMESTAMPTZ,
    plan TEXT NOT NULL DEFAULT 'free',
    referral_source TEXT,
    account_type TEXT NOT NULL DEFAULT 'personal',
    full_name TEXT NOT NULL DEFAULT '',
    timezone TEXT NOT NULL DEFAULT 'UTC',
    email_prefs JSONB NOT NULL DEFAULT '{"product_updates":false,"setup_help":true,"submission_notifications":true,"quota_alerts":true}'::jsonb,
    token_version INT NOT NULL DEFAULT 0,
    is_admin BOOLEAN NOT NULL DEFAULT false,
    is_suspended BOOLEAN NOT NULL DEFAULT false,
    monthly_count INT NOT NULL DEFAULT 0,
    monthly_limit INT NOT NULL DEFAULT 250,
    quota_reset_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_token_expires_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_sent_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_reset_token_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_reset_token_expires_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_reset_sent_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_password_reset_token_hash ON users(password_reset_token_hash) WHERE password_reset_token_hash IS NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_source TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'personal';
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'UTC';
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_prefs JSONB NOT NULL DEFAULT '{"product_updates":false,"setup_help":true,"submission_notifications":true,"quota_alerts":true}'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;

CREATE TABLE IF NOT EXISTS access_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    public_key TEXT UNIQUE NOT NULL,
    recipient_email TEXT NOT NULL,
    allowed_domains TEXT[] DEFAULT '{}',
    monthly_count INT NOT NULL DEFAULT 0,
    monthly_limit INT NOT NULL DEFAULT 250,
    last_reset_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ai_enabled BOOLEAN NOT NULL DEFAULT false,
    auto_track_leads BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE access_keys ADD COLUMN IF NOT EXISTS auto_track_leads BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_access_keys_public_key ON access_keys(public_key);

-- Account-wide submission quota (250/month shared across all forms). Runs once
-- on databases created before account quotas existed: adds the columns and
-- seeds the account counter from the forms' current-period usage.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'users'
          AND column_name = 'monthly_count'
    ) THEN
        ALTER TABLE users ADD COLUMN monthly_count INT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN monthly_limit INT NOT NULL DEFAULT 250;
        ALTER TABLE users ADD COLUMN quota_reset_at TIMESTAMPTZ NOT NULL DEFAULT now();
        UPDATE users u
        SET monthly_count = LEAST(COALESCE((
                SELECT SUM(ak.monthly_count) FROM access_keys ak
                WHERE ak.user_id = u.id AND now() - ak.last_reset_at < interval '30 days'
            ), 0), 250),
            quota_reset_at = COALESCE((
                SELECT MAX(ak.last_reset_at) FROM access_keys ak WHERE ak.user_id = u.id
            ), now());
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    access_key_id UUID NOT NULL REFERENCES access_keys(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL DEFAULT '',
    sender_email TEXT NOT NULL DEFAULT '',
    fields JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_spam BOOLEAN NOT NULL DEFAULT false,
    is_read BOOLEAN NOT NULL DEFAULT false,
    ai_intent_tag TEXT NOT NULL DEFAULT '',
    ai_reply_draft TEXT NOT NULL DEFAULT '',
    source_host TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_submissions_user_created ON submissions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_access_key ON submissions(access_key_id, created_at DESC);

CREATE TABLE IF NOT EXISTS leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    access_key_id UUID NOT NULL REFERENCES access_keys(id) ON DELETE CASCADE,
    submission_id UUID UNIQUE REFERENCES submissions(id) ON DELETE SET NULL,
    name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    stage TEXT NOT NULL DEFAULT 'new',
    notes TEXT NOT NULL DEFAULT '',
    next_follow_up TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leads_user_stage ON leads(user_id, stage, created_at DESC);

CREATE TABLE IF NOT EXISTS api_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT '',
    token_hash TEXT UNIQUE NOT NULL,
    token_prefix TEXT NOT NULL DEFAULT '',
    scope TEXT NOT NULL DEFAULT 'read',
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_api_tokens_hash ON api_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_api_tokens_user ON api_tokens(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS error_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'open',
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_error_reports_created ON error_reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_reports_status ON error_reports(status);
`

// Migrate runs the idempotent schema migration on startup.
func Migrate(ctx context.Context, pool *pgxpool.Pool) error {
	_, err := pool.Exec(ctx, schemaSQL)
	if err != nil {
		return fmt.Errorf("run schema migration: %w", err)
	}
	return nil
}

// escapeLikePattern escapes LIKE wildcards in a user-supplied search term so
// it is matched literally (use with `ILIKE ... ESCAPE '\'`).
func escapeLikePattern(term string) string {
	replacer := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return replacer.Replace(term)
}
