package store

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type EmailPrefs struct {
	ProductUpdates          bool `json:"product_updates"`
	SetupHelp               bool `json:"setup_help"`
	SubmissionNotifications bool `json:"submission_notifications"`
	QuotaAlerts             bool `json:"quota_alerts"`
}

func DefaultEmailPrefs() EmailPrefs {
	return EmailPrefs{
		ProductUpdates:          false,
		SetupHelp:               true,
		SubmissionNotifications: true,
		QuotaAlerts:             true,
	}
}

type User struct {
	ID                         string     `json:"id"`
	Email                      string     `json:"email"`
	PasswordHash               string     `json:"-"`
	EmailVerified              bool       `json:"email_verified"`
	VerificationToken          *string    `json:"-"`
	VerificationTokenExpiresAt *time.Time `json:"-"`
	VerificationSentAt         *time.Time `json:"-"`
	PasswordResetSentAt        *time.Time `json:"-"`
	Plan                       string     `json:"plan"`
	ReferralSource             *string    `json:"referral_source,omitempty"`
	AccountType                string     `json:"account_type"`
	GoogleSub                  *string    `json:"-"`
	HasPassword                bool       `json:"has_password"`
	HasGoogle                  bool       `json:"has_google"`
	FullName                   string     `json:"full_name"`
	Timezone                   string     `json:"timezone"`
	EmailPrefs                 EmailPrefs `json:"email_prefs"`
	IsAdmin                    bool       `json:"is_admin"`
	IsSuspended                bool       `json:"is_suspended"`
	MonthlyCount               int        `json:"monthly_count"`
	MonthlyLimit               int        `json:"monthly_limit"`
	QuotaResetAt               time.Time  `json:"quota_reset_at"`
	CreatedAt                  time.Time  `json:"created_at"`
	TokenVersion               int        `json:"-"`
}

type ProfileUpdate struct {
	FullName   *string
	Timezone   *string
	EmailPrefs *EmailPrefs
}

type UserStore interface {
	CreateUser(ctx context.Context, email, passwordHash, verificationToken string, referralSource *string, accountType string) (*User, error)
	GetUserByEmail(ctx context.Context, email string) (*User, error)
	GetUserByID(ctx context.Context, id string) (*User, error)
	GetUserByGoogleSub(ctx context.Context, googleSub string) (*User, error)
	CreateGoogleUser(ctx context.Context, email, googleSub, fullName string, referralSource *string, accountType string) (*User, error)
	LinkGoogleSub(ctx context.Context, userID, googleSub string) (*User, error)
	VerifyEmailByToken(ctx context.Context, token string) (*User, error)
	UpdateVerificationToken(ctx context.Context, userID, token string, expiresAt time.Time) error
	SetPasswordResetToken(ctx context.Context, userID, tokenHash string, expiresAt time.Time) error
	ResetPasswordWithToken(ctx context.Context, tokenHash, newHash string) (*User, error)
	UpdateProfile(ctx context.Context, userID string, update ProfileUpdate) (*User, error)
	UpdatePasswordHash(ctx context.Context, userID, newHash string) error
	GetTokenVersion(ctx context.Context, userID string) (int, error)
	IsUserSuspended(ctx context.Context, userID string) (bool, error)
	BumpTokenVersion(ctx context.Context, userID string) error
	DeleteUser(ctx context.Context, userID string) error
}

type PostgresUserStore struct {
	db *pgxpool.Pool
}

func NewPostgresUserStore(db *pgxpool.Pool) *PostgresUserStore {
	return &PostgresUserStore{db: db}
}

func scanUser(row pgx.Row) (*User, error) {
	var u User
	var rawPrefs []byte
	err := row.Scan(
		&u.ID,
		&u.Email,
		&u.PasswordHash,
		&u.EmailVerified,
		&u.VerificationToken,
		&u.VerificationTokenExpiresAt,
		&u.VerificationSentAt,
		&u.PasswordResetSentAt,
		&u.Plan,
		&u.ReferralSource,
		&u.AccountType,
		&u.GoogleSub,
		&u.FullName,
		&u.Timezone,
		&rawPrefs,
		&u.CreatedAt,
		&u.TokenVersion,
		&u.IsAdmin,
		&u.IsSuspended,
		&u.MonthlyCount,
		&u.MonthlyLimit,
		&u.QuotaResetAt,
	)
	if err != nil {
		return nil, err
	}
	u.EmailPrefs = DefaultEmailPrefs()
	if len(rawPrefs) > 0 {
		_ = json.Unmarshal(rawPrefs, &u.EmailPrefs)
	}
	if u.Timezone == "" {
		u.Timezone = "UTC"
	}
	if u.AccountType == "" {
		u.AccountType = "personal"
	}
	if u.MonthlyLimit <= 0 {
		u.MonthlyLimit = 250
	}
	u.HasPassword = u.PasswordHash != ""
	u.HasGoogle = u.GoogleSub != nil && *u.GoogleSub != ""
	return &u, nil
}

const userSelectCols = `id, email, COALESCE(password_hash, '') AS password_hash, email_verified, verification_token, verification_token_expires_at, verification_sent_at, password_reset_sent_at, plan, referral_source, account_type, google_sub, full_name, timezone, email_prefs, created_at, token_version, is_admin, is_suspended, monthly_count, monthly_limit, quota_reset_at`

// hashVerificationToken stores only a SHA-256 hash of email-verification
// tokens, mirroring password-reset token handling.
func hashVerificationToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func (s *PostgresUserStore) CreateUser(ctx context.Context, email, passwordHash, verificationToken string, referralSource *string, accountType string) (*User, error) {
	if accountType == "" {
		accountType = "personal"
	}
	query := `
		INSERT INTO users (email, password_hash, verification_token, verification_token_expires_at, verification_sent_at, referral_source, account_type)
		VALUES ($1, $2, $3, now() + interval '24 hours', now(), $4, $5)
		RETURNING ` + userSelectCols
	var storedVerificationToken *string
	if verificationToken != "" {
		hashed := hashVerificationToken(verificationToken)
		storedVerificationToken = &hashed
	}
	u, err := scanUser(s.db.QueryRow(ctx, query, email, passwordHash, storedVerificationToken, referralSource, accountType))
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrDuplicateEmail
		}
		return nil, err
	}
	return u, nil
}

func (s *PostgresUserStore) GetUserByEmail(ctx context.Context, email string) (*User, error) {
	query := `SELECT ` + userSelectCols + ` FROM users WHERE email = $1`
	u, err := scanUser(s.db.QueryRow(ctx, query, email))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return u, err
}

func (s *PostgresUserStore) GetUserByID(ctx context.Context, id string) (*User, error) {
	query := `SELECT ` + userSelectCols + ` FROM users WHERE id = $1`
	u, err := scanUser(s.db.QueryRow(ctx, query, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return u, err
}

func (s *PostgresUserStore) GetUserByGoogleSub(ctx context.Context, googleSub string) (*User, error) {
	query := `SELECT ` + userSelectCols + ` FROM users WHERE google_sub = $1`
	u, err := scanUser(s.db.QueryRow(ctx, query, googleSub))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return u, err
}

func (s *PostgresUserStore) CreateGoogleUser(ctx context.Context, email, googleSub, fullName string, referralSource *string, accountType string) (*User, error) {
	if accountType == "" {
		accountType = "personal"
	}
	query := `
		INSERT INTO users (email, password_hash, email_verified, referral_source, account_type, google_sub, full_name)
		VALUES ($1, NULL, true, $2, $3, $4, $5)
		RETURNING ` + userSelectCols
	u, err := scanUser(s.db.QueryRow(ctx, query, email, referralSource, accountType, googleSub, fullName))
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			if strings.Contains(pgErr.ConstraintName, "google_sub") {
				return nil, ErrGoogleAccountLinked
			}
			return nil, ErrDuplicateEmail
		}
		return nil, err
	}
	return u, nil
}

func (s *PostgresUserStore) LinkGoogleSub(ctx context.Context, userID, googleSub string) (*User, error) {
	query := `
		UPDATE users
		SET google_sub = $2,
		    email_verified = true,
		    verification_token = NULL,
		    verification_token_expires_at = NULL
		WHERE id = $1 AND (google_sub IS NULL OR google_sub = $2)
		RETURNING ` + userSelectCols
	u, err := scanUser(s.db.QueryRow(ctx, query, userID, googleSub))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrGoogleAccountLinked
		}
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrGoogleAccountLinked
		}
		return nil, err
	}
	return u, nil
}

func (s *PostgresUserStore) VerifyEmailByToken(ctx context.Context, token string) (*User, error) {
	hashed := hashVerificationToken(token)
	var expiresAt *time.Time
	err := s.db.QueryRow(ctx, `SELECT verification_token_expires_at FROM users WHERE verification_token = $1`, hashed).Scan(&expiresAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if expiresAt == nil || time.Now().UTC().After(*expiresAt) {
		return nil, ErrVerificationExpired
	}

	query := `
		UPDATE users
		SET email_verified = true, verification_token = NULL, verification_token_expires_at = NULL
		WHERE verification_token = $1 AND verification_token_expires_at > now()
		RETURNING ` + userSelectCols
	u, err := scanUser(s.db.QueryRow(ctx, query, hashed))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrVerificationExpired
		}
		return nil, err
	}
	return u, nil
}

func (s *PostgresUserStore) UpdateVerificationToken(ctx context.Context, userID, token string, expiresAt time.Time) error {
	tag, err := s.db.Exec(
		ctx,
		`UPDATE users SET verification_token = $2, verification_token_expires_at = $3, verification_sent_at = now() WHERE id = $1 AND email_verified = false`,
		userID, hashVerificationToken(token), expiresAt,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresUserStore) SetPasswordResetToken(ctx context.Context, userID, tokenHash string, expiresAt time.Time) error {
	tag, err := s.db.Exec(
		ctx,
		`UPDATE users
		 SET password_reset_token_hash = $2,
		     password_reset_token_expires_at = $3,
		     password_reset_sent_at = now()
		 WHERE id = $1`,
		userID, tokenHash, expiresAt,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresUserStore) ResetPasswordWithToken(ctx context.Context, tokenHash, newHash string) (*User, error) {
	var expiresAt *time.Time
	err := s.db.QueryRow(
		ctx,
		`SELECT password_reset_token_expires_at FROM users WHERE password_reset_token_hash = $1`,
		tokenHash,
	).Scan(&expiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if expiresAt == nil || time.Now().UTC().After(*expiresAt) {
		return nil, ErrPasswordResetExpired
	}

	query := `
		UPDATE users
		SET password_hash = $2,
		    password_reset_token_hash = NULL,
		    password_reset_token_expires_at = NULL,
		    password_reset_sent_at = NULL,
		    token_version = token_version + 1
		WHERE password_reset_token_hash = $1
		RETURNING ` + userSelectCols
	u, err := scanUser(s.db.QueryRow(ctx, query, tokenHash, newHash))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return u, err
}

func (s *PostgresUserStore) UpdateProfile(ctx context.Context, userID string, update ProfileUpdate) (*User, error) {
	existing, err := s.GetUserByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if update.FullName != nil {
		existing.FullName = *update.FullName
	}
	if update.Timezone != nil {
		existing.Timezone = *update.Timezone
	}
	if update.EmailPrefs != nil {
		existing.EmailPrefs = *update.EmailPrefs
	}
	prefsJSON, err := json.Marshal(existing.EmailPrefs)
	if err != nil {
		return nil, err
	}

	query := `
		UPDATE users
		SET full_name = $2, timezone = $3, email_prefs = $4
		WHERE id = $1
		RETURNING ` + userSelectCols
	u, err := scanUser(s.db.QueryRow(ctx, query, userID, existing.FullName, existing.Timezone, prefsJSON))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return u, err
}

func (s *PostgresUserStore) UpdatePasswordHash(ctx context.Context, userID, newHash string) error {
	tag, err := s.db.Exec(ctx, `UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1`, userID, newHash)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresUserStore) GetTokenVersion(ctx context.Context, userID string) (int, error) {
	var version int
	err := s.db.QueryRow(ctx, `SELECT token_version FROM users WHERE id = $1`, userID).Scan(&version)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, err
	}
	return version, nil
}

// PromoteAdmins marks every existing account whose email matches (case-insensitive)
// as an admin. Used at startup to apply the ADMIN_EMAILS allowlist.
func (s *PostgresUserStore) PromoteAdmins(ctx context.Context, emails []string) (int64, error) {
	if len(emails) == 0 {
		return 0, nil
	}
	normalized := make([]string, 0, len(emails))
	for _, e := range emails {
		if trimmed := strings.ToLower(strings.TrimSpace(e)); trimmed != "" {
			normalized = append(normalized, trimmed)
		}
	}
	if len(normalized) == 0 {
		return 0, nil
	}
	tag, err := s.db.Exec(
		ctx,
		`UPDATE users SET is_admin = true WHERE lower(email) = ANY($1) AND is_admin = false AND email_verified = true`,
		normalized,
	)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// IsUserSuspended reports whether the account is currently stopped by an admin.
func (s *PostgresUserStore) IsUserSuspended(ctx context.Context, userID string) (bool, error) {
	var suspended bool
	err := s.db.QueryRow(ctx, `SELECT is_suspended FROM users WHERE id = $1`, userID).Scan(&suspended)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, ErrNotFound
	}
	return suspended, err
}

// BumpTokenVersion invalidates every outstanding session JWT for the user.
func (s *PostgresUserStore) BumpTokenVersion(ctx context.Context, userID string) error {
	tag, err := s.db.Exec(ctx, `UPDATE users SET token_version = token_version + 1 WHERE id = $1`, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresUserStore) DeleteUser(ctx context.Context, userID string) error {
	tag, err := s.db.Exec(ctx, `DELETE FROM users WHERE id = $1`, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
