package store

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// API token scopes for MCP / programmatic access, ordered by privilege.
const (
	APITokenScopeRead   = "read"
	APITokenScopeWrite  = "write"
	APITokenScopeManage = "manage"
)

// ScopeLevel returns the privilege level of a scope (unknown scopes are 0).
func ScopeLevel(scope string) int {
	switch scope {
	case APITokenScopeRead:
		return 1
	case APITokenScopeWrite:
		return 2
	case APITokenScopeManage:
		return 3
	default:
		return 0
	}
}

// ScopeAllows reports whether have satisfies the required scope.
func ScopeAllows(have, required string) bool {
	if required == "" {
		return true
	}
	return ScopeLevel(have) >= ScopeLevel(required)
}

func ValidAPITokenScope(scope string) bool {
	switch scope {
	case APITokenScopeRead, APITokenScopeWrite, APITokenScopeManage:
		return true
	default:
		return false
	}
}

type APIToken struct {
	ID          string     `json:"id"`
	UserID      string     `json:"user_id"`
	Name        string     `json:"name"`
	TokenHash   string     `json:"-"`
	TokenPrefix string     `json:"token_prefix"`
	Scope       string     `json:"scope"`
	LastUsedAt  *time.Time `json:"last_used_at,omitempty"`
	ExpiresAt   *time.Time `json:"expires_at,omitempty"`
	RevokedAt   *time.Time `json:"revoked_at,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
}

// HashAPIToken returns the SHA-256 hex digest stored in the database.
func HashAPIToken(plain string) string {
	sum := sha256.Sum256([]byte(plain))
	return hex.EncodeToString(sum[:])
}

type APITokenStore interface {
	CreateAPIToken(ctx context.Context, tok *APIToken) error
	ListAPITokens(ctx context.Context, userID string) ([]*APIToken, error)
	RevokeAPIToken(ctx context.Context, userID, tokenID string) error
	GetAPITokenByHash(ctx context.Context, hash string) (*APIToken, string, error)
	TouchAPIToken(ctx context.Context, tokenID string) error
}

type PostgresAPITokenStore struct {
	db *pgxpool.Pool
}

func NewPostgresAPITokenStore(db *pgxpool.Pool) *PostgresAPITokenStore {
	return &PostgresAPITokenStore{db: db}
}

func (s *PostgresAPITokenStore) CreateAPIToken(ctx context.Context, tok *APIToken) error {
	if tok.Scope == "" {
		tok.Scope = APITokenScopeRead
	}
	return s.db.QueryRow(ctx, `
		INSERT INTO api_tokens (user_id, name, token_hash, token_prefix, scope, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, created_at
	`, tok.UserID, tok.Name, tok.TokenHash, tok.TokenPrefix, tok.Scope, tok.ExpiresAt).
		Scan(&tok.ID, &tok.CreatedAt)
}

func (s *PostgresAPITokenStore) ListAPITokens(ctx context.Context, userID string) ([]*APIToken, error) {
	rows, err := s.db.Query(ctx, `
		SELECT id, user_id, name, token_prefix, scope, last_used_at, expires_at, revoked_at, created_at
		FROM api_tokens
		WHERE user_id = $1 AND revoked_at IS NULL
		ORDER BY created_at DESC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]*APIToken, 0)
	for rows.Next() {
		var tok APIToken
		if err := rows.Scan(
			&tok.ID, &tok.UserID, &tok.Name, &tok.TokenPrefix, &tok.Scope,
			&tok.LastUsedAt, &tok.ExpiresAt, &tok.RevokedAt, &tok.CreatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, &tok)
	}
	return list, rows.Err()
}

func (s *PostgresAPITokenStore) RevokeAPIToken(ctx context.Context, userID, tokenID string) error {
	tag, err := s.db.Exec(ctx, `
		UPDATE api_tokens SET revoked_at = now()
		WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
	`, tokenID, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresAPITokenStore) GetAPITokenByHash(ctx context.Context, hash string) (*APIToken, string, error) {
	var tok APIToken
	var email string
	var suspended bool
	err := s.db.QueryRow(ctx, `
		SELECT t.id, t.user_id, t.name, t.token_hash, t.token_prefix, t.scope,
		       t.last_used_at, t.expires_at, t.revoked_at, t.created_at, u.email, u.is_suspended
		FROM api_tokens t
		JOIN users u ON u.id = t.user_id
		WHERE t.token_hash = $1
	`, hash).Scan(
		&tok.ID, &tok.UserID, &tok.Name, &tok.TokenHash, &tok.TokenPrefix, &tok.Scope,
		&tok.LastUsedAt, &tok.ExpiresAt, &tok.RevokedAt, &tok.CreatedAt, &email, &suspended,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, "", ErrNotFound
	}
	if err != nil {
		return nil, "", err
	}
	if suspended {
		return nil, "", ErrNotFound
	}
	return &tok, email, nil
}

func (s *PostgresAPITokenStore) TouchAPIToken(ctx context.Context, tokenID string) error {
	_, err := s.db.Exec(ctx, `UPDATE api_tokens SET last_used_at = now() WHERE id = $1`, tokenID)
	return err
}
