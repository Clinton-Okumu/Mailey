package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type AccessKey struct {
	ID             string    `json:"id"`
	UserID         string    `json:"user_id"`
	Label          string    `json:"label"`
	PublicKey      string    `json:"public_key"`
	RecipientEmail string    `json:"recipient_email"`
	AllowedDomains []string  `json:"allowed_domains"`
	MonthlyCount   int       `json:"monthly_count"`
	MonthlyLimit   int       `json:"monthly_limit"`
	LastResetAt    time.Time `json:"last_reset_at"`
	AIEnabled      bool      `json:"ai_enabled"`
	AutoTrackLeads bool      `json:"auto_track_leads"`
	IsActive       bool      `json:"is_active"`
	CreatedAt      time.Time `json:"created_at"`
}

type AccessKeyWithOwner struct {
	AccessKey
	OwnerEmailVerified bool
	OwnerSuspended     bool
	OwnerPlan          string
	OwnerMonthlyCount  int
	OwnerMonthlyLimit  int
	OwnerQuotaResetAt  time.Time
	OwnerTimezone      string
}

type KeyUpdate struct {
	Label          *string
	AllowedDomains *[]string
	AIEnabled      *bool
	AutoTrackLeads *bool
	IsActive       *bool
}

type KeyStore interface {
	CreateKey(ctx context.Context, key *AccessKey) error
	ListKeysByUser(ctx context.Context, userID string) ([]*AccessKey, error)
	GetKeyByID(ctx context.Context, userID, keyID string) (*AccessKey, error)
	UpdateKey(ctx context.Context, userID, keyID string, update KeyUpdate) (*AccessKey, error)
	RotatePublicKey(ctx context.Context, userID, keyID, newPublicKey string) (*AccessKey, error)
	DeleteKey(ctx context.Context, userID, keyID string) error
	GetKeyForSubmission(ctx context.Context, publicKey string) (*AccessKeyWithOwner, error)
	// Account-wide monthly quota (shared across all of a user's forms).
	ResetUserQuotaIfExpired(ctx context.Context, userID string) (bool, error)
	IncrementUserQuota(ctx context.Context, userID string) (bool, error)
	DecrementUserQuota(ctx context.Context, userID string) error
	// Per-form usage counters (display/analytics only; no limit enforcement).
	IncrementKeyUsage(ctx context.Context, keyID string) error
	DecrementKeyUsage(ctx context.Context, keyID string) error
}

type PostgresKeyStore struct {
	db *pgxpool.Pool
}

func NewPostgresKeyStore(db *pgxpool.Pool) *PostgresKeyStore {
	return &PostgresKeyStore{db: db}
}

// MaxFormsPerUser bounds how many access keys one account can mint, so the
// per-key monthly quota cannot be multiplied without limit.
const MaxFormsPerUser = 100

func (s *PostgresKeyStore) CreateKey(ctx context.Context, key *AccessKey) error {
	if key.AllowedDomains == nil {
		key.AllowedDomains = []string{}
	}
	if key.MonthlyLimit <= 0 {
		key.MonthlyLimit = 250
	}
	var existing int
	if err := s.db.QueryRow(ctx, `SELECT COUNT(*) FROM access_keys WHERE user_id = $1`, key.UserID).Scan(&existing); err != nil {
		return err
	}
	if existing >= MaxFormsPerUser {
		return ErrFormLimitExceeded
	}

	query := `
		INSERT INTO access_keys (user_id, label, public_key, recipient_email, allowed_domains, monthly_limit, ai_enabled, auto_track_leads)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, monthly_count, monthly_limit, last_reset_at, is_active, created_at
	`
	return s.db.QueryRow(
		ctx,
		query,
		key.UserID,
		key.Label,
		key.PublicKey,
		key.RecipientEmail,
		key.AllowedDomains,
		key.MonthlyLimit,
		key.AIEnabled,
		key.AutoTrackLeads,
	).Scan(
		&key.ID,
		&key.MonthlyCount,
		&key.MonthlyLimit,
		&key.LastResetAt,
		&key.IsActive,
		&key.CreatedAt,
	)
}

func (s *PostgresKeyStore) ListKeysByUser(ctx context.Context, userID string) ([]*AccessKey, error) {
	query := `
		SELECT id, user_id, label, public_key, recipient_email, allowed_domains,
		       monthly_count, monthly_limit, last_reset_at, ai_enabled, auto_track_leads, is_active, created_at
		FROM access_keys
		WHERE user_id = $1
		ORDER BY created_at DESC
	`
	rows, err := s.db.Query(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	keys := make([]*AccessKey, 0)
	for rows.Next() {
		var k AccessKey
		if err := rows.Scan(
			&k.ID,
			&k.UserID,
			&k.Label,
			&k.PublicKey,
			&k.RecipientEmail,
			&k.AllowedDomains,
			&k.MonthlyCount,
			&k.MonthlyLimit,
			&k.LastResetAt,
			&k.AIEnabled,
			&k.AutoTrackLeads,
			&k.IsActive,
			&k.CreatedAt,
		); err != nil {
			return nil, err
		}
		if k.AllowedDomains == nil {
			k.AllowedDomains = []string{}
		}
		keys = append(keys, &k)
	}
	return keys, rows.Err()
}

func (s *PostgresKeyStore) GetKeyByID(ctx context.Context, userID, keyID string) (*AccessKey, error) {
	query := `
		SELECT id, user_id, label, public_key, recipient_email, allowed_domains,
		       monthly_count, monthly_limit, last_reset_at, ai_enabled, auto_track_leads, is_active, created_at
		FROM access_keys
		WHERE id = $1 AND user_id = $2
	`
	var k AccessKey
	err := s.db.QueryRow(ctx, query, keyID, userID).Scan(
		&k.ID,
		&k.UserID,
		&k.Label,
		&k.PublicKey,
		&k.RecipientEmail,
		&k.AllowedDomains,
		&k.MonthlyCount,
		&k.MonthlyLimit,
		&k.LastResetAt,
		&k.AIEnabled,
		&k.AutoTrackLeads,
		&k.IsActive,
		&k.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if k.AllowedDomains == nil {
		k.AllowedDomains = []string{}
	}
	return &k, nil
}

func (s *PostgresKeyStore) UpdateKey(ctx context.Context, userID, keyID string, update KeyUpdate) (*AccessKey, error) {
	existing, err := s.GetKeyByID(ctx, userID, keyID)
	if err != nil {
		return nil, err
	}

	if update.Label != nil {
		existing.Label = *update.Label
	}
	if update.AllowedDomains != nil {
		existing.AllowedDomains = *update.AllowedDomains
	}
	if update.AIEnabled != nil {
		existing.AIEnabled = *update.AIEnabled
	}
	if update.AutoTrackLeads != nil {
		existing.AutoTrackLeads = *update.AutoTrackLeads
	}
	if update.IsActive != nil {
		existing.IsActive = *update.IsActive
	}

	query := `
		UPDATE access_keys
		SET label = $3, allowed_domains = $4, ai_enabled = $5, auto_track_leads = $6, is_active = $7
		WHERE id = $1 AND user_id = $2
		RETURNING id, user_id, label, public_key, recipient_email, allowed_domains,
		          monthly_count, monthly_limit, last_reset_at, ai_enabled, auto_track_leads, is_active, created_at
	`
	var k AccessKey
	err = s.db.QueryRow(
		ctx,
		query,
		keyID,
		userID,
		existing.Label,
		existing.AllowedDomains,
		existing.AIEnabled,
		existing.AutoTrackLeads,
		existing.IsActive,
	).Scan(
		&k.ID,
		&k.UserID,
		&k.Label,
		&k.PublicKey,
		&k.RecipientEmail,
		&k.AllowedDomains,
		&k.MonthlyCount,
		&k.MonthlyLimit,
		&k.LastResetAt,
		&k.AIEnabled,
		&k.AutoTrackLeads,
		&k.IsActive,
		&k.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if k.AllowedDomains == nil {
		k.AllowedDomains = []string{}
	}
	return &k, nil
}

func (s *PostgresKeyStore) RotatePublicKey(ctx context.Context, userID, keyID, newPublicKey string) (*AccessKey, error) {
	query := `
		UPDATE access_keys
		SET public_key = $3
		WHERE id = $1 AND user_id = $2
		RETURNING id, user_id, label, public_key, recipient_email, allowed_domains,
		          monthly_count, monthly_limit, last_reset_at, ai_enabled, auto_track_leads, is_active, created_at
	`
	var k AccessKey
	err := s.db.QueryRow(ctx, query, keyID, userID, newPublicKey).Scan(
		&k.ID,
		&k.UserID,
		&k.Label,
		&k.PublicKey,
		&k.RecipientEmail,
		&k.AllowedDomains,
		&k.MonthlyCount,
		&k.MonthlyLimit,
		&k.LastResetAt,
		&k.AIEnabled,
		&k.AutoTrackLeads,
		&k.IsActive,
		&k.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if k.AllowedDomains == nil {
		k.AllowedDomains = []string{}
	}
	return &k, nil
}

func (s *PostgresKeyStore) DeleteKey(ctx context.Context, userID, keyID string) error {
	query := `DELETE FROM access_keys WHERE id = $1 AND user_id = $2`
	tag, err := s.db.Exec(ctx, query, keyID, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresKeyStore) GetKeyForSubmission(ctx context.Context, publicKey string) (*AccessKeyWithOwner, error) {
	query := `
		SELECT ak.id, ak.user_id, ak.label, ak.public_key, ak.recipient_email, ak.allowed_domains,
		       ak.monthly_count, ak.monthly_limit, ak.last_reset_at, ak.ai_enabled, ak.auto_track_leads, ak.is_active, ak.created_at,
		       u.email_verified, u.is_suspended, u.plan,
		       u.monthly_count, u.monthly_limit, u.quota_reset_at, u.timezone
		FROM access_keys ak
		JOIN users u ON u.id = ak.user_id
		WHERE ak.public_key = $1
	`
	var k AccessKeyWithOwner
	err := s.db.QueryRow(ctx, query, publicKey).Scan(
		&k.ID,
		&k.UserID,
		&k.Label,
		&k.PublicKey,
		&k.RecipientEmail,
		&k.AllowedDomains,
		&k.MonthlyCount,
		&k.MonthlyLimit,
		&k.LastResetAt,
		&k.AIEnabled,
		&k.AutoTrackLeads,
		&k.IsActive,
		&k.CreatedAt,
		&k.OwnerEmailVerified,
		&k.OwnerSuspended,
		&k.OwnerPlan,
		&k.OwnerMonthlyCount,
		&k.OwnerMonthlyLimit,
		&k.OwnerQuotaResetAt,
		&k.OwnerTimezone,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if k.AllowedDomains == nil {
		k.AllowedDomains = []string{}
	}
	return &k, nil
}

// ResetUserQuotaIfExpired lazily resets the account-wide monthly quota (and
// the per-form display counters) once 30 days have elapsed since quota_reset_at.
func (s *PostgresKeyStore) ResetUserQuotaIfExpired(ctx context.Context, userID string) (bool, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	tag, err := tx.Exec(ctx, `
		UPDATE users
		SET monthly_count = 0, quota_reset_at = now()
		WHERE id = $1 AND now() - quota_reset_at >= interval '30 days'
	`, userID)
	if err != nil {
		return false, err
	}
	if tag.RowsAffected() == 0 {
		return false, nil
	}
	if _, err := tx.Exec(ctx, `
		UPDATE access_keys
		SET monthly_count = 0, last_reset_at = now()
		WHERE user_id = $1
	`, userID); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

// IncrementUserQuota atomically increments the account-wide monthly counter
// only while it is below the account limit.
func (s *PostgresKeyStore) IncrementUserQuota(ctx context.Context, userID string) (bool, error) {
	tag, err := s.db.Exec(ctx, `
		UPDATE users
		SET monthly_count = monthly_count + 1
		WHERE id = $1 AND monthly_count < monthly_limit
	`, userID)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

// DecrementUserQuota rolls back an account quota slot on failed mail dispatch.
func (s *PostgresKeyStore) DecrementUserQuota(ctx context.Context, userID string) error {
	_, err := s.db.Exec(ctx, `
		UPDATE users
		SET monthly_count = GREATEST(monthly_count - 1, 0)
		WHERE id = $1
	`, userID)
	return err
}

// IncrementKeyUsage bumps the per-form display counter (no limit check).
func (s *PostgresKeyStore) IncrementKeyUsage(ctx context.Context, keyID string) error {
	_, err := s.db.Exec(ctx, `UPDATE access_keys SET monthly_count = monthly_count + 1 WHERE id = $1`, keyID)
	return err
}

// DecrementKeyUsage rolls back the per-form display counter on failed dispatch.
func (s *PostgresKeyStore) DecrementKeyUsage(ctx context.Context, keyID string) error {
	_, err := s.db.Exec(ctx, `UPDATE access_keys SET monthly_count = GREATEST(monthly_count - 1, 0) WHERE id = $1`, keyID)
	return err
}
