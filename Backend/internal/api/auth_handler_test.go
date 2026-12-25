package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
)

type mockUserStore struct {
	user               *store.User
	verifyErr          error
	updatedToken       string
	updatedExpiry      time.Time
	createdAccountType string
}

func (m *mockUserStore) CreateUser(_ context.Context, email, hash, tok string, _ *string, accountType string) (*store.User, error) {
	now := time.Now().UTC()
	exp := now.Add(24 * time.Hour)
	m.createdAccountType = accountType
	m.user = &store.User{
		ID:                         "user-1",
		Email:                      email,
		PasswordHash:               hash,
		VerificationToken:          &tok,
		VerificationTokenExpiresAt: &exp,
		VerificationSentAt:         &now,
		Plan:                       "free",
		AccountType:                accountType,
	}
	return m.user, nil
}
func (m *mockUserStore) GetUserByEmail(context.Context, string) (*store.User, error) {
	if m.user == nil {
		return nil, store.ErrNotFound
	}
	return m.user, nil
}
func (m *mockUserStore) GetUserByID(context.Context, string) (*store.User, error) {
	if m.user == nil {
		return nil, store.ErrNotFound
	}
	return m.user, nil
}
func (m *mockUserStore) VerifyEmailByToken(_ context.Context, token string) (*store.User, error) {
	if m.verifyErr != nil {
		return nil, m.verifyErr
	}
	if m.user == nil || m.user.VerificationToken == nil || *m.user.VerificationToken != token {
		return nil, store.ErrNotFound
	}
	if m.user.VerificationTokenExpiresAt != nil && time.Now().After(*m.user.VerificationTokenExpiresAt) {
		return nil, store.ErrVerificationExpired
	}
	m.user.EmailVerified = true
	m.user.VerificationToken = nil
	m.user.VerificationTokenExpiresAt = nil
	return m.user, nil
}
func (m *mockUserStore) UpdateVerificationToken(_ context.Context, _, token string, expiresAt time.Time) error {
	now := time.Now().UTC()
	m.updatedToken = token
	m.updatedExpiry = expiresAt
	m.user.VerificationToken = &token
	m.user.VerificationTokenExpiresAt = &expiresAt
	m.user.VerificationSentAt = &now
	return nil
}
func (m *mockUserStore) UpdateProfile(context.Context, string, store.ProfileUpdate) (*store.User, error) {
	return m.user, nil
}
func (m *mockUserStore) UpdatePasswordHash(context.Context, string, string) error { return nil }
func (m *mockUserStore) GetTokenVersion(context.Context, string) (int, error)     { return 0, nil }
func (m *mockUserStore) DeleteUser(context.Context, string) error                 { return nil }

func TestRegisterValidatesAndStoresAccountType(t *testing.T) {
	cases := []struct {
		name       string
		body       string
		wantStatus int
		wantType   string
		wantInBody string
	}{
		{
			name:       "organization",
			body:       `{"email":"org@example.com","password":"password123","account_type":"organization"}`,
			wantStatus: http.StatusCreated,
			wantType:   "organization",
			wantInBody: `"account_type":"organization"`,
		},
		{
			name:       "defaults to personal",
			body:       `{"email":"me@example.com","password":"password123"}`,
			wantStatus: http.StatusCreated,
			wantType:   "personal",
			wantInBody: `"account_type":"personal"`,
		},
		{
			name:       "rejects unknown type",
			body:       `{"email":"bad@example.com","password":"password123","account_type":"business"}`,
			wantStatus: http.StatusBadRequest,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			us := &mockUserStore{}
			mp := &mockMailer{}
			h := NewAuthHandler(us, nil, nil, nil, mp, []byte("test-secret"), "http://localhost:8080", "http://localhost:5173", false, discardLogger())
			req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/register", strings.NewReader(tc.body))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			h.HandleRegister(rec, req)

			if rec.Code != tc.wantStatus {
				t.Fatalf("expected status %d, got %d: %s", tc.wantStatus, rec.Code, rec.Body.String())
			}
			if tc.wantType != "" {
				if us.createdAccountType != tc.wantType {
					t.Fatalf("expected stored account type %q, got %q", tc.wantType, us.createdAccountType)
				}
				if !strings.Contains(rec.Body.String(), tc.wantInBody) {
					t.Fatalf("expected response to include %s, got %s", tc.wantInBody, rec.Body.String())
				}
			}
		})
	}
}

func TestVerifyEmailRedirectsForBrowserStates(t *testing.T) {
	tok := "valid-tok"
	future := time.Now().UTC().Add(time.Hour)
	past := time.Now().UTC().Add(-time.Hour)

	cases := []struct {
		name     string
		query    string
		user     *store.User
		wantCode int
		wantLoc  string
	}{
		{
			name:     "missing token",
			query:    "",
			user:     &store.User{ID: "u1"},
			wantCode: http.StatusFound,
			wantLoc:  "http://localhost:5173/?verified=missing",
		},
		{
			name:     "invalid token",
			query:    "?token=wrong",
			user:     &store.User{ID: "u1", VerificationToken: &tok, VerificationTokenExpiresAt: &future},
			wantCode: http.StatusFound,
			wantLoc:  "http://localhost:5173/?verified=invalid",
		},
		{
			name:     "expired token",
			query:    "?token=valid-tok",
			user:     &store.User{ID: "u1", VerificationToken: &tok, VerificationTokenExpiresAt: &past},
			wantCode: http.StatusFound,
			wantLoc:  "http://localhost:5173/?verified=expired",
		},
		{
			name:     "valid token",
			query:    "?token=valid-tok",
			user:     &store.User{ID: "u1", Email: "dev@example.com", VerificationToken: &tok, VerificationTokenExpiresAt: &future},
			wantCode: http.StatusFound,
			wantLoc:  "http://localhost:5173/?verified=1",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			us := &mockUserStore{user: tc.user}
			h := NewAuthHandler(us, nil, nil, nil, &mockMailer{}, []byte("test-secret"), "http://localhost:8080", "http://localhost:5173", false, discardLogger())

			req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/verify"+tc.query, nil)
			rec := httptest.NewRecorder()
			h.HandleVerifyEmail(rec, req)

			if rec.Code != tc.wantCode {
				t.Fatalf("expected status %d, got %d", tc.wantCode, rec.Code)
			}
			if loc := rec.Header().Get("Location"); loc != tc.wantLoc {
				t.Fatalf("expected redirect %q, got %q", tc.wantLoc, loc)
			}
		})
	}
}

func TestResendVerificationCooldownAndFriendlyError(t *testing.T) {
	recent := time.Now().UTC().Add(-10 * time.Second)
	old := time.Now().UTC().Add(-2 * time.Minute)
	secret := []byte("test-secret-key-for-auth-tests")
	authMW := middleware.NewAuthMiddleware(secret, &mockUserStore{user: &store.User{ID: "user-1"}})

	makeAuthReq := func() *http.Request {
		jwtTok, err := tokens.SignSessionJWT(secret, "user-1", "dev@example.com", 0, time.Hour)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/resend-verification", nil)
		req.Header.Set("Accept", "application/json")
		req.AddCookie(&http.Cookie{Name: middleware.SessionCookieName, Value: jwtTok})
		return req
	}

	// 1. Within 60s cooldown -> 429 with retry_after
	us := &mockUserStore{user: &store.User{ID: "user-1", Email: "dev@example.com", VerificationSentAt: &recent}}
	mp := &mockMailer{}
	h := NewAuthHandler(us, nil, nil, nil, mp, secret, "http://localhost:8080", "http://localhost:5173", false, discardLogger())
	rec := httptest.NewRecorder()
	authMW.RequireAuth(http.HandlerFunc(h.HandleResendVerification)).ServeHTTP(rec, makeAuthReq())
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 during cooldown, got %d: %s", rec.Code, rec.Body.String())
	}
	var payload map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &payload)
	if _, ok := payload["retry_after"]; !ok {
		t.Fatalf("expected retry_after in response, got %v", payload)
	}

	// 2. After cooldown -> sends email & sets 24h expiry
	us.user.VerificationSentAt = &old
	rec2 := httptest.NewRecorder()
	authMW.RequireAuth(http.HandlerFunc(h.HandleResendVerification)).ServeHTTP(rec2, makeAuthReq())
	if rec2.Code != http.StatusOK {
		t.Fatalf("expected 200 after cooldown, got %d: %s", rec2.Code, rec2.Body.String())
	}
	if len(mp.sent) != 1 || !strings.Contains(mp.sent[0].HTML, "/api/v1/auth/verify?token=") {
		t.Fatalf("expected verification email with verify URL, got %+v", mp.sent)
	}
	if us.updatedExpiry.Before(time.Now().UTC().Add(23 * time.Hour)) {
		t.Fatalf("expected ~24h token expiry, got %v", us.updatedExpiry)
	}

	// 3. Resend unverified domain error -> friendly 502 message
	us.user.VerificationSentAt = &old
	mpFail := &mockMailer{err: errors.New(`resend API error (status 403): {"message":"The mailey.dev domain is not verified."}`)}
	hFail := NewAuthHandler(us, nil, nil, nil, mpFail, secret, "http://localhost:8080", "http://localhost:5173", false, discardLogger())
	rec3 := httptest.NewRecorder()
	authMW.RequireAuth(http.HandlerFunc(hFail.HandleResendVerification)).ServeHTTP(rec3, makeAuthReq())
	if rec3.Code != http.StatusBadGateway {
		t.Fatalf("expected 502 on Resend failure, got %d", rec3.Code)
	}
	if !strings.Contains(rec3.Body.String(), "onboarding@resend.dev") {
		t.Fatalf("expected actionable domain guidance, got %s", rec3.Body.String())
	}
}
