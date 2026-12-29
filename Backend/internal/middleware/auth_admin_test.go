package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
)

type stubAdminUsers struct {
	store.UserStore
	users map[string]*store.User
}

func (s *stubAdminUsers) GetUserByID(_ context.Context, id string) (*store.User, error) {
	u, ok := s.users[id]
	if !ok {
		return nil, store.ErrNotFound
	}
	return u, nil
}

func (s *stubAdminUsers) GetTokenVersion(context.Context, string) (int, error) {
	return 0, nil
}

func (s *stubAdminUsers) IsUserSuspended(_ context.Context, id string) (bool, error) {
	u, ok := s.users[id]
	if !ok {
		return false, store.ErrNotFound
	}
	return u.IsSuspended, nil
}

func (s *stubAdminUsers) BumpTokenVersion(context.Context, string) error { return nil }

func TestRequireAdmin(t *testing.T) {
	secret := []byte("0123456789abcdef0123456789abcdef")
	users := &stubAdminUsers{users: map[string]*store.User{
		"admin-1": {ID: "admin-1", Email: "admin@example.com", IsAdmin: true},
		"admin-2": {ID: "admin-2", Email: "other-admin@example.com", IsAdmin: true},
		"user-1":  {ID: "user-1", Email: "user@example.com", IsAdmin: false},
	}}
	mw := NewAuthMiddleware(secret, users)

	handlerCalled := false
	protected := mw.RequireAuth(mw.RequireAdmin(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		handlerCalled = true
		w.WriteHeader(http.StatusOK)
	})))

	tokenFor := func(t *testing.T, userID, email string) string {
		t.Helper()
		tok, err := tokens.SignSessionJWT(secret, userID, email, 0, time.Hour)
		if err != nil {
			t.Fatalf("sign jwt: %v", err)
		}
		return tok
	}

	cases := []struct {
		name       string
		userID     string
		email      string
		withCookie bool
		wantStatus int
	}{
		{name: "no session", withCookie: false, wantStatus: http.StatusUnauthorized},
		{name: "non-admin forbidden", userID: "user-1", email: "user@example.com", withCookie: true, wantStatus: http.StatusForbidden},
		{name: "unknown user unauthenticated", userID: "ghost", email: "ghost@example.com", withCookie: true, wantStatus: http.StatusUnauthorized},
		{name: "second admin allowed", userID: "admin-2", email: "other-admin@example.com", withCookie: true, wantStatus: http.StatusOK},
		{name: "suspended admin unauthenticated", userID: "admin-susp", email: "suspended-admin@example.com", withCookie: true, wantStatus: http.StatusUnauthorized},
		{name: "suspended user unauthenticated", userID: "user-susp", email: "suspended-user@example.com", withCookie: true, wantStatus: http.StatusUnauthorized},
		{name: "admin allowed", userID: "admin-1", email: "admin@example.com", withCookie: true, wantStatus: http.StatusOK},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			handlerCalled = false
			req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/me", nil)
			if tc.withCookie {
				req.AddCookie(&http.Cookie{
					Name:  SessionCookieName,
					Value: tokenFor(t, tc.userID, tc.email),
				})
			}
			rec := httptest.NewRecorder()
			protected.ServeHTTP(rec, req)

			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d (body: %s)", rec.Code, tc.wantStatus, rec.Body.String())
			}
			wantCalled := tc.wantStatus == http.StatusOK
			if handlerCalled != wantCalled {
				t.Fatalf("handlerCalled = %v, want %v", handlerCalled, wantCalled)
			}
		})
	}
}
