package middleware

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

const SessionCookieName = "mailey_session"

type contextKey string

const (
	userIDContextKey        contextKey = "mailey_user_id"
	userEmailContextKey     contextKey = "mailey_user_email"
	apiTokenIDContextKey    contextKey = "mailey_api_token_id"
	apiTokenScopeContextKey contextKey = "mailey_api_token_scope"
)

// AuthMiddleware verifies the JWT session from the HTTP-only cookie or Authorization header.
type AuthMiddleware struct {
	jwtSecret []byte
	users     store.UserStore
	apiTokens store.APITokenStore
}

func NewAuthMiddleware(jwtSecret []byte, users store.UserStore) *AuthMiddleware {
	return &AuthMiddleware{jwtSecret: jwtSecret, users: users}
}

// WithAPITokens enables personal API-token authentication for MCP clients.
func (m *AuthMiddleware) WithAPITokens(apiTokens store.APITokenStore) *AuthMiddleware {
	m.apiTokens = apiTokens
	return m
}

func (m *AuthMiddleware) RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !requireJSONContentType(w, r) {
			return
		}
		claims, ok := m.authenticateJWT(r)
		if !ok {
			utils.WriteJSONError(w, http.StatusUnauthorized, "invalid or expired session")
			return
		}
		ctx := withUserContext(r.Context(), claims.UserID, claims.Email, store.APITokenScopeManage, "")
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// RequireAdmin must be wrapped inside RequireAuth. It re-checks the live user
// record (not the JWT) and requires is_admin, so revoking admin access takes
// effect immediately. Admin accounts are managed via /api/v1/admin/admins.
func (m *AuthMiddleware) RequireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		userID := GetUserID(r.Context())
		if userID == "" {
			utils.WriteJSONError(w, http.StatusUnauthorized, "invalid or expired session")
			return
		}
		if m.users == nil {
			utils.WriteJSONError(w, http.StatusForbidden, "admin access required")
			return
		}
		user, err := m.users.GetUserByID(r.Context(), userID)
		if err != nil {
			if errors.Is(err, store.ErrNotFound) {
				utils.WriteJSONError(w, http.StatusForbidden, "admin access required")
				return
			}
			utils.WriteJSONError(w, http.StatusInternalServerError, "failed to verify admin access")
			return
		}
		if !user.IsAdmin {
			utils.WriteJSONError(w, http.StatusForbidden, "admin access required")
			return
		}
		if user.IsSuspended {
			utils.WriteJSONError(w, http.StatusForbidden, "admin access required")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// RequireMCPAuthorization authenticates MCP requests via a personal API token
// (ml_tok_...) or, for backwards compatibility, the dashboard session JWT.
// API tokens carry a scope (read < write < manage); session JWTs are treated
// as full "manage" access.
func (m *AuthMiddleware) RequireMCPAuthorization(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !requireJSONContentType(w, r) {
			return
		}
		if bearer := extractBearerToken(r); strings.HasPrefix(bearer, tokens.APITokenPrefix) {
			tok, email, ok := m.authenticateAPIToken(r.Context(), bearer)
			if !ok {
				utils.WriteJSONError(w, http.StatusUnauthorized, "invalid, expired, or revoked API token")
				return
			}
			ctx := withUserContext(r.Context(), tok.UserID, email, tok.Scope, tok.ID)
			next.ServeHTTP(w, r.WithContext(ctx))
			return
		}

		claims, ok := m.authenticateJWT(r)
		if !ok {
			utils.WriteJSONError(w, http.StatusUnauthorized, "invalid or expired session")
			return
		}
		ctx := withUserContext(r.Context(), claims.UserID, claims.Email, store.APITokenScopeManage, "")
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (m *AuthMiddleware) authenticateAPIToken(ctx context.Context, plain string) (*store.APIToken, string, bool) {
	if m.apiTokens == nil {
		return nil, "", false
	}
	tok, email, err := m.apiTokens.GetAPITokenByHash(ctx, store.HashAPIToken(plain))
	if err != nil || tok == nil {
		return nil, "", false
	}
	if tok.RevokedAt != nil {
		return nil, "", false
	}
	if tok.ExpiresAt != nil && time.Now().UTC().After(*tok.ExpiresAt) {
		return nil, "", false
	}
	_ = m.apiTokens.TouchAPIToken(ctx, tok.ID)
	return tok, email, true
}

func (m *AuthMiddleware) authenticateJWT(r *http.Request) (*tokens.SessionClaims, bool) {
	tokenStr := extractSessionToken(r)
	if tokenStr == "" {
		return nil, false
	}
	claims, err := tokens.VerifySessionJWT(m.jwtSecret, tokenStr)
	if err != nil {
		return nil, false
	}
	if m.users != nil {
		version, err := m.users.GetTokenVersion(r.Context(), claims.UserID)
		if err != nil || version != claims.TokenVersion {
			return nil, false
		}
		suspended, err := m.users.IsUserSuspended(r.Context(), claims.UserID)
		if err != nil || suspended {
			return nil, false
		}
	}
	return claims, true
}

func withUserContext(ctx context.Context, userID, email, scope, tokenID string) context.Context {
	ctx = context.WithValue(ctx, userIDContextKey, userID)
	ctx = context.WithValue(ctx, userEmailContextKey, email)
	if scope != "" {
		ctx = context.WithValue(ctx, apiTokenScopeContextKey, scope)
	}
	if tokenID != "" {
		ctx = context.WithValue(ctx, apiTokenIDContextKey, tokenID)
	}
	return ctx
}

func extractBearerToken(r *http.Request) string {
	authHeader := r.Header.Get("Authorization")
	if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
		return strings.TrimSpace(authHeader[7:])
	}
	return ""
}

func extractSessionToken(r *http.Request) string {
	if cookie, err := r.Cookie(SessionCookieName); err == nil && cookie.Value != "" {
		return cookie.Value
	}
	return extractBearerToken(r)
}

// GetUserID retrieves the authenticated user ID from the request context.
func GetUserID(ctx context.Context) string {
	v, _ := ctx.Value(userIDContextKey).(string)
	return v
}

// GetUserEmail retrieves the authenticated user email from the request context.
func GetUserEmail(ctx context.Context) string {
	v, _ := ctx.Value(userEmailContextKey).(string)
	return v
}

// GetAPITokenScope returns the effective scope ("read", "write", or "manage").
// Session-JWT requests carry an explicit "manage" scope from RequireAuth;
// anything else without a token scope fails closed (empty).
func GetAPITokenScope(ctx context.Context) string {
	v, _ := ctx.Value(apiTokenScopeContextKey).(string)
	return v
}

// requireJSONContentType rejects cross-origin simple requests that smuggle a
// JSON body with a non-JSON Content-Type (e.g. text/plain CSRF probes).
// Requests without a Content-Type (bodyless POSTs like logout/rotate) pass:
// browsers cannot attach a JSON body cross-origin without a preflight.
func requireJSONContentType(w http.ResponseWriter, r *http.Request) bool {
	switch r.Method {
	case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
	default:
		return true
	}
	ct := strings.ToLower(strings.TrimSpace(r.Header.Get("Content-Type")))
	if ct == "" || strings.Contains(ct, "application/json") {
		return true
	}
	utils.WriteJSONError(w, http.StatusUnsupportedMediaType, "Content-Type must be application/json")
	return false
}

// GetAPITokenID returns the personal API token ID, or "" for session auth.
func GetAPITokenID(ctx context.Context) string {
	v, _ := ctx.Value(apiTokenIDContextKey).(string)
	return v
}
