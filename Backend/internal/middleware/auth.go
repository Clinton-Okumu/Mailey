package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

const SessionCookieName = "mailey_session"

type contextKey string

const (
	userIDContextKey    contextKey = "mailey_user_id"
	userEmailContextKey contextKey = "mailey_user_email"
)

// AuthMiddleware verifies the JWT session from the HTTP-only cookie or Authorization header.
type AuthMiddleware struct {
	jwtSecret []byte
	users     store.UserStore
}

func NewAuthMiddleware(jwtSecret []byte, users store.UserStore) *AuthMiddleware {
	return &AuthMiddleware{jwtSecret: jwtSecret, users: users}
}

func (m *AuthMiddleware) RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tokenStr := extractSessionToken(r)
		if tokenStr == "" {
			utils.WriteJSONError(w, http.StatusUnauthorized, "authentication required")
			return
		}

		claims, err := tokens.VerifySessionJWT(m.jwtSecret, tokenStr)
		if err != nil {
			utils.WriteJSONError(w, http.StatusUnauthorized, "invalid or expired session")
			return
		}

		// Reject tokens minted before a session-invalidating event (e.g. password change).
		if m.users != nil {
			version, err := m.users.GetTokenVersion(r.Context(), claims.UserID)
			if err != nil || version != claims.TokenVersion {
				utils.WriteJSONError(w, http.StatusUnauthorized, "invalid or expired session")
				return
			}
		}

		ctx := context.WithValue(r.Context(), userIDContextKey, claims.UserID)
		ctx = context.WithValue(ctx, userEmailContextKey, claims.Email)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func extractSessionToken(r *http.Request) string {
	if cookie, err := r.Cookie(SessionCookieName); err == nil && cookie.Value != "" {
		return cookie.Value
	}
	authHeader := r.Header.Get("Authorization")
	if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
		return strings.TrimSpace(authHeader[7:])
	}
	return ""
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
