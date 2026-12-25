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
func (m *mockUserStore) GetUserByGoogleSub(_ context.Context, googleSub string) (*store.User, error) {
	if m.user == nil || m.user.GoogleSub == nil || *m.user.GoogleSub != googleSub {
		return nil, store.ErrNotFound
	}
	return m.user, nil
}
func (m *mockUserStore) CreateGoogleUser(_ context.Context, email, googleSub, fullName string, _ *string, accountType string) (*store.User, error) {
	now := time.Now().UTC()
	m.createdAccountType = accountType
	m.user = &store.User{
		ID:            "user-google",
		Email:         email,
		EmailVerified: true,
		Plan:          "free",
		AccountType:   accountType,
		GoogleSub:     &googleSub,
		HasPassword:   false,
		HasGoogle:     true,
		FullName:      fullName,
		CreatedAt:     now,
	}
	return m.user, nil
}
func (m *mockUserStore) LinkGoogleSub(_ context.Context, userID, googleSub string) (*store.User, error) {
	if m.user == nil || m.user.ID != userID {
		return nil, store.ErrNotFound
	}
	if m.user.GoogleSub != nil && *m.user.GoogleSub != googleSub {
		return nil, store.ErrGoogleAccountLinked
	}
	m.user.GoogleSub = &googleSub
	m.user.EmailVerified = true
	m.user.HasGoogle = true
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

type fakeGoogleVerifier struct {
	identity *GoogleIdentity
	err      error
}

func (f fakeGoogleVerifier) Verify(context.Context, string) (*GoogleIdentity, error) {
	return f.identity, f.err
}

func TestGoogleAuthCreatesAndLinksAccounts(t *testing.T) {
	identity := &GoogleIdentity{
		Sub:           "google-sub-1",
		Email:         "Google.User@Example.com",
		EmailVerified: true,
		Name:          "Google User",
	}
	newHandler := func(us *mockUserStore, verifier GoogleVerifier) *AuthHandler {
		h := NewAuthHandler(us, nil, nil, nil, &mockMailer{}, []byte("test-secret"), "http://localhost:8080", "http://localhost:5173", false, discardLogger())
		if verifier != nil {
			h = h.WithGoogleVerifier(verifier)
		}
		return h
	}

	t.Run("creates new organization account", func(t *testing.T) {
		us := &mockUserStore{}
		h := newHandler(us, fakeGoogleVerifier{identity: identity})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", strings.NewReader(`{"credential":"id-token","account_type":"organization","referral_source":"GitHub"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		h.HandleGoogleAuth(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		if us.user == nil || us.user.Email != "google.user@example.com" {
			t.Fatalf("expected normalized google user, got %+v", us.user)
		}
		if us.createdAccountType != "organization" {
			t.Fatalf("expected organization account type, got %q", us.createdAccountType)
		}
		if !us.user.EmailVerified || !us.user.HasGoogle || us.user.HasPassword {
			t.Fatalf("unexpected new google user flags: %+v", us.user)
		}
		if !strings.Contains(rec.Body.String(), `"created":true`) {
			t.Fatalf("expected created=true in response: %s", rec.Body.String())
		}
	})

	t.Run("signs in existing google account", func(t *testing.T) {
		sub := identity.Sub
		us := &mockUserStore{user: &store.User{ID: "user-1", Email: "google.user@example.com", GoogleSub: &sub, HasGoogle: true, Plan: "free"}}
		h := newHandler(us, fakeGoogleVerifier{identity: identity})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", strings.NewReader(`{"credential":"id-token"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		h.HandleGoogleAuth(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		if !strings.Contains(rec.Body.String(), `"created":false`) {
			t.Fatalf("expected created=false in response: %s", rec.Body.String())
		}
	})

	t.Run("links existing email account", func(t *testing.T) {
		us := &mockUserStore{user: &store.User{ID: "user-1", Email: "google.user@example.com", PasswordHash: "$2a$10$hash", HasPassword: true, Plan: "free"}}
		h := newHandler(us, fakeGoogleVerifier{identity: identity})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", strings.NewReader(`{"credential":"id-token"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		h.HandleGoogleAuth(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		if us.user.GoogleSub == nil || *us.user.GoogleSub != identity.Sub || !us.user.HasGoogle || !us.user.HasPassword {
			t.Fatalf("expected linked google account retaining password login: %+v", us.user)
		}
	})

	t.Run("rejects failed verification", func(t *testing.T) {
		us := &mockUserStore{}
		h := newHandler(us, fakeGoogleVerifier{err: errors.New("bad token")})
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", strings.NewReader(`{"credential":"bad"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		h.HandleGoogleAuth(rec, req)
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401, got %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("unconfigured returns 503", func(t *testing.T) {
		h := newHandler(&mockUserStore{}, nil)
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/google", strings.NewReader(`{"credential":"id-token"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		h.HandleGoogleAuth(rec, req)
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("expected 503, got %d: %s", rec.Code, rec.Body.String())
		}
	})
}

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
	mpFail := &mockMailer{err: errors.New(`resend API error (status 403): {"message":"The mailey-mail.co.ke domain is not verified."}`)}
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
