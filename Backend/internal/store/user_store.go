package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type User struct {
	ID                string    `json:"id"`
	Email             string    `json:"email"`
	PasswordHash      string    `json:"-"`
	EmailVerified     bool      `json:"email_verified"`
	VerificationToken *string   `json:"-"`
	Plan              string    `json:"plan"`
	ReferralSource    *string   `json:"referral_source,omitempty"`
	CreatedAt         time.Time `json:"created_at"`
}

type UserStore interface {
	CreateUser(ctx context.Context, email, passwordHash, verificationToken string, referralSource *string) (*User, error)
	GetUserByEmail(ctx context.Context, email string) (*User, error)
	GetUserByID(ctx context.Context, id string) (*User, error)
	VerifyEmailByToken(ctx context.Context, token string) (*User, error)
	UpdateVerificationToken(ctx context.Context, userID, token string) error
}

type PostgresUserStore struct {
	db *pgxpool.Pool
}

func NewPostgresUserStore(db *pgxpool.Pool) *PostgresUserStore {
	return &PostgresUserStore{db: db}
}

func (s *PostgresUserStore) CreateUser(ctx context.Context, email, passwordHash, verificationToken string, referralSource *string) (*User, error) {
	query := `
		INSERT INTO users (email, password_hash, verification_token, referral_source)
		VALUES ($1, $2, $3, $4)
		RETURNING id, email, password_hash, email_verified, verification_token, plan, referral_source, created_at
	`
	var u User
	err := s.db.QueryRow(ctx, query, email, passwordHash, verificationToken, referralSource).Scan(
		&u.ID,
		&u.Email,
		&u.PasswordHash,
		&u.EmailVerified,
		&u.VerificationToken,
		&u.Plan,
		&u.ReferralSource,
		&u.CreatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrDuplicateEmail
		}
		return nil, err
	}
	return &u, nil
}

func (s *PostgresUserStore) GetUserByEmail(ctx context.Context, email string) (*User, error) {
	query := `
		SELECT id, email, password_hash, email_verified, verification_token, plan, referral_source, created_at
		FROM users
		WHERE email = $1
	`
	var u User
	err := s.db.QueryRow(ctx, query, email).Scan(
		&u.ID,
		&u.Email,
		&u.PasswordHash,
		&u.EmailVerified,
		&u.VerificationToken,
		&u.Plan,
		&u.ReferralSource,
		&u.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *PostgresUserStore) GetUserByID(ctx context.Context, id string) (*User, error) {
	query := `
		SELECT id, email, password_hash, email_verified, verification_token, plan, referral_source, created_at
		FROM users
		WHERE id = $1
	`
	var u User
	err := s.db.QueryRow(ctx, query, id).Scan(
		&u.ID,
		&u.Email,
		&u.PasswordHash,
		&u.EmailVerified,
		&u.VerificationToken,
		&u.Plan,
		&u.ReferralSource,
		&u.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *PostgresUserStore) VerifyEmailByToken(ctx context.Context, token string) (*User, error) {
	query := `
		UPDATE users
		SET email_verified = true, verification_token = NULL
		WHERE verification_token = $1
		RETURNING id, email, password_hash, email_verified, verification_token, plan, referral_source, created_at
	`
	var u User
	err := s.db.QueryRow(ctx, query, token).Scan(
		&u.ID,
		&u.Email,
		&u.PasswordHash,
		&u.EmailVerified,
		&u.VerificationToken,
		&u.Plan,
		&u.ReferralSource,
		&u.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *PostgresUserStore) UpdateVerificationToken(ctx context.Context, userID, token string) error {
	query := `
		UPDATE users
		SET verification_token = $2
		WHERE id = $1 AND email_verified = false
	`
	tag, err := s.db.Exec(ctx, query, userID, token)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
