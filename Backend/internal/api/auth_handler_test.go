package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/mailer"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
	"golang.org/x/crypto/bcrypt"
)

type mockUserStore struct {
	bumpedTokenVersion bool
	user               *store.User
	verifyErr          error
	updatedToken       string
	updatedExpiry      time.Time
	createdAccountType string
	resetTokenHash     string
	resetExpiry        time.Time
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
func (m *mockUserStore) SetPasswordResetToken(_ context.Context, userID, tokenHash string, expiresAt time.Time) error {
	if m.user == nil || m.user.ID != userID {
		return store.ErrNotFound
	}
	m.resetTokenHash = tokenHash
	m.resetExpiry = expiresAt
	now := time.Now().UTC()
	m.user.PasswordResetSentAt = &now
	return nil
}
func (m *mockUserStore) ResetPasswordWithToken(_ context.Context, tokenHash, newHash string) (*store.User, error) {
	if m.user == nil || m.resetTokenHash == "" || m.resetTokenHash != tokenHash {
		return nil, store.ErrNotFound
	}
	if m.resetExpiry.IsZero() || time.Now().UTC().After(m.resetExpiry) {
		return nil, store.ErrPasswordResetExpired
	}
	m.user.PasswordHash = newHash
	m.user.HasPassword = true
	m.user.TokenVersion++
	m.user.PasswordResetSentAt = nil
	m.resetTokenHash = ""
	return m.user, nil
}
func (m *mockUserStore) UpdateProfile(context.Context, string, store.ProfileUpdate) (*store.User, error) {
	return m.user, nil
}
func (m *mockUserStore) UpdatePasswordHash(context.Context, string, string) error { return nil }
func (m *mockUserStore) GetTokenVersion(context.Context, string) (int, error)     { return 0, nil }
func (m *mockUserStore) IsUserSuspended(context.Context, string) (bool, error) {
	if m.user == nil {
		return false, store.ErrNotFound
	}
	return m.user.IsSuspended, nil
}
func (m *mockUserStore) BumpTokenVersion(context.Context, string) error {
	m.bumpedTokenVersion = true
	return nil
}
func (m *mockUserStore) DeleteUser(context.Context, string) error { return nil }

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

func TestGoogleOAuthRedirectFlow(t *testing.T) {
	newHandler := func(us *mockUserStore) *AuthHandler {
		h := NewAuthHandler(us, nil, nil, nil, &mockMailer{}, []byte("test-secret"), "http://localhost:8080", "http://localhost:5173", false, discardLogger())
		return h.WithGoogleVerifier(fakeGoogleVerifier{}).WithGoogleOAuth("client-123", "client-secret")
	}

	t.Run("start redirects to Google with signed state and sets nonce cookie", func(t *testing.T) {
		us := &mockUserStore{}
		h := newHandler(us)
		req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/google/start?mode=register&account_type=organization&referral_source=GitHub", nil)
		rec := httptest.NewRecorder()
		h.HandleGoogleOAuthStart(rec, req)
		if rec.Code != http.StatusFound {
			t.Fatalf("expected 302, got %d: %s", rec.Code, rec.Body.String())
		}
		loc, err := url.Parse(rec.Header().Get("Location"))
		if err != nil {
			t.Fatalf("parse redirect location: %v", err)
		}
		if loc.Host != "accounts.google.com" || loc.Path != "/o/oauth2/v2/auth" {
			t.Fatalf("unexpected Google authorize URL: %s", loc.String())
		}
		q := loc.Query()
		if q.Get("client_id") != "client-123" || q.Get("redirect_uri") != "http://localhost:8080/api/v1/auth/google/callback" || q.Get("response_type") != "code" || q.Get("scope") != "openid email profile" {
			t.Fatalf("unexpected OAuth query: %v", q)
		}
		state, err := h.parseGoogleOAuthState(q.Get("state"))
		if err != nil {
			t.Fatalf("parse signed state: %v", err)
		}
		if state.Mode != "register" || state.AccountType != "organization" || state.ReferralSource != "GitHub" || state.Nonce == "" {
			t.Fatalf("unexpected state payload: %+v", state)
		}

		var stateCookie *http.Cookie
		for _, c := range rec.Result().Cookies() {
			if c.Name == googleOAuthStateCookie {
				stateCookie = c
			}
		}
		if stateCookie == nil || stateCookie.Value != state.Nonce || !stateCookie.HttpOnly || stateCookie.Path != "/api/v1/auth/google" {
			t.Fatalf("unexpected state cookie: %+v", stateCookie)
		}
	})

	t.Run("unconfigured redirects back with error code", func(t *testing.T) {
		h := NewAuthHandler(&mockUserStore{}, nil, nil, nil, &mockMailer{}, []byte("test-secret"), "http://localhost:8080", "http://localhost:5173", false, discardLogger())
		req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/google/start", nil)
		rec := httptest.NewRecorder()
		h.HandleGoogleOAuthStart(rec, req)
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != "http://localhost:5173/?google_error=unconfigured" {
			t.Fatalf("expected unconfigured redirect, got %d: %s", rec.Code, rec.Header().Get("Location"))
		}
	})

	t.Run("callback exchanges code and signs in new account", func(t *testing.T) {
		var seenForm url.Values
		tokenServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if err := r.ParseForm(); err != nil {
				t.Errorf("parse token form: %v", err)
			}
			seenForm = r.PostForm
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"id_token":"id-token-123"}`))
		}))
		defer tokenServer.Close()

		us := &mockUserStore{}
		h := newHandler(us)
		h.googleOAuthTokenURL = tokenServer.URL
		h.WithGoogleVerifier(fakeGoogleVerifier{identity: &GoogleIdentity{
			Sub:           "google-sub-1",
			Email:         "New.User@Example.com",
			EmailVerified: true,
			Name:          "New User",
		}})

		nonce := "nonce-123"
		state, err := h.signGoogleOAuthState(googleOAuthState{
			Nonce:          nonce,
			Mode:           "register",
			AccountType:    "organization",
			ReferralSource: "GitHub",
			ExpiresAt:      time.Now().UTC().Add(5 * time.Minute).Unix(),
		})
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/google/callback?code=auth-code&state="+url.QueryEscape(state), nil)
		req.AddCookie(&http.Cookie{Name: googleOAuthStateCookie, Value: nonce})
		rec := httptest.NewRecorder()
		h.HandleGoogleOAuthCallback(rec, req)
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != "http://localhost:5173/" {
			t.Fatalf("expected dashboard redirect, got %d: %s", rec.Code, rec.Header().Get("Location"))
		}
		if seenForm.Get("code") != "auth-code" || seenForm.Get("client_id") != "client-123" || seenForm.Get("client_secret") != "client-secret" || seenForm.Get("redirect_uri") != "http://localhost:8080/api/v1/auth/google/callback" || seenForm.Get("grant_type") != "authorization_code" {
			t.Fatalf("unexpected token exchange form: %v", seenForm)
		}
		if us.user == nil || us.user.Email != "new.user@example.com" || us.createdAccountType != "organization" || !us.user.HasGoogle {
			t.Fatalf("expected new Google account, got user=%+v type=%q", us.user, us.createdAccountType)
		}
		var hasSession bool
		for _, c := range rec.Result().Cookies() {
			if c.Name == middleware.SessionCookieName && c.Value != "" {
				hasSession = true
			}
		}
		if !hasSession {
			t.Fatalf("expected Mailey session cookie after Google callback")
		}
	})

	t.Run("callback rejects invalid state and handles denial", func(t *testing.T) {
		h := newHandler(&mockUserStore{})
		req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/google/callback?code=auth-code&state=tampered", nil)
		req.AddCookie(&http.Cookie{Name: googleOAuthStateCookie, Value: "nonce"})
		rec := httptest.NewRecorder()
		h.HandleGoogleOAuthCallback(rec, req)
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != "http://localhost:5173/?google_error=invalid_state" {
			t.Fatalf("expected invalid_state redirect, got %d: %s", rec.Code, rec.Header().Get("Location"))
		}

		reqDenied := httptest.NewRequest(http.MethodGet, "/api/v1/auth/google/callback?error=access_denied", nil)
		recDenied := httptest.NewRecorder()
		h.HandleGoogleOAuthCallback(recDenied, reqDenied)
		if recDenied.Code != http.StatusFound || recDenied.Header().Get("Location") != "http://localhost:5173/?google_error=cancelled" {
			t.Fatalf("expected cancelled redirect, got %d: %s", recDenied.Code, recDenied.Header().Get("Location"))
		}
	})
}

func TestForgotPasswordSendsResetEmailAndShowsGenericResponses(t *testing.T) {
	newHandler := func(us *mockUserStore, mp *mockMailer) *AuthHandler {
		return NewAuthHandler(us, nil, nil, nil, mp, []byte("test-secret"), "http://localhost:8080", "http://localhost:5173", false, discardLogger())
	}
	postForgot := func(h *AuthHandler, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/forgot-password", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		h.HandleForgotPassword(rec, req)
		return rec
	}

	t.Run("sends reset link only within cooldown", func(t *testing.T) {
		us := &mockUserStore{user: &store.User{ID: "user-1", Email: "dev@example.com", PasswordHash: "$2a$10$hash", HasPassword: true, Plan: "free"}}
		mp := &mockMailer{}
		h := newHandler(us, mp)

		rec := postForgot(h, `{"email":" Dev@Example.com "}`)
		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		if !strings.Contains(rec.Body.String(), "If an account exists") {
			t.Fatalf("expected generic message, got %s", rec.Body.String())
		}
		if len(mp.sent) != 1 {
			t.Fatalf("expected 1 reset email, got %d", len(mp.sent))
		}
		msg := mp.sent[0]
		if msg.To != "dev@example.com" || msg.Subject != "Reset your Mailey password" {
			t.Fatalf("unexpected reset email: %+v", msg)
		}
		if !strings.Contains(msg.HTML, "cid:"+mailer.LogoContentID) || !strings.Contains(msg.Text, "http://localhost:5173/?reset_token=") {
			t.Fatalf("reset email missing logo or reset URL: %+v", msg)
		}
		idx := strings.Index(msg.Text, "?reset_token=")
		rest := msg.Text[idx+len("?reset_token="):]
		token := strings.Fields(rest)[0]
		if token == "" || us.resetTokenHash != hashToken(token) {
			t.Fatalf("expected hashed reset token stored, got hash %q for token %q", us.resetTokenHash, token)
		}
		if expiry := time.Until(us.resetExpiry); expiry < 55*time.Minute || expiry > 65*time.Minute {
			t.Fatalf("expected ~1h expiry, got %v", expiry)
		}

		rec2 := postForgot(h, `{"email":"dev@example.com"}`)
		if rec2.Code != http.StatusOK {
			t.Fatalf("expected 200 during cooldown, got %d", rec2.Code)
		}
		if len(mp.sent) != 1 {
			t.Fatalf("expected cooldown to suppress duplicate email, got %d", len(mp.sent))
		}
	})

	t.Run("unknown email and Google-only account stay generic", func(t *testing.T) {
		us := &mockUserStore{}
		mp := &mockMailer{}
		h := newHandler(us, mp)
		rec := postForgot(h, `{"email":"missing@example.com"}`)
		if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "If an account exists") {
			t.Fatalf("expected generic 200 for unknown email, got %d: %s", rec.Code, rec.Body.String())
		}
		if len(mp.sent) != 0 {
			t.Fatalf("expected no email for unknown account")
		}

		us.user = &store.User{ID: "user-google", Email: "g@example.com", HasGoogle: true, Plan: "free"}
		rec2 := postForgot(h, `{"email":"g@example.com"}`)
		if rec2.Code != http.StatusOK || len(mp.sent) != 0 {
			t.Fatalf("expected generic 200 and no email for Google-only account, got %d sent=%d", rec2.Code, len(mp.sent))
		}
	})

	t.Run("rejects invalid email and reports mail failures", func(t *testing.T) {
		us := &mockUserStore{user: &store.User{ID: "user-1", Email: "dev@example.com", PasswordHash: "$2a$10$hash", HasPassword: true, Plan: "free"}}
		h := newHandler(us, &mockMailer{})
		if rec := postForgot(h, `{"email":"not-an-email"}`); rec.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for invalid email, got %d", rec.Code)
		}

		fail := NewAuthHandler(us, nil, nil, nil, &mockMailer{err: errors.New("resend API error (status 401): invalid api key")}, []byte("test-secret"), "http://localhost:8080", "http://localhost:5173", false, discardLogger())
		rec := postForgot(fail, `{"email":"dev@example.com"}`)
		if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "If an account exists") || strings.Contains(rec.Body.String(), "RESEND") {
			t.Fatalf("expected generic 200 without mail details, got %d: %s", rec.Code, rec.Body.String())
		}
	})
}

func TestResetPasswordWithToken(t *testing.T) {
	newHandler := func(us *mockUserStore) *AuthHandler {
		return NewAuthHandler(us, nil, nil, nil, &mockMailer{}, []byte("test-secret"), "http://localhost:8080", "http://localhost:5173", false, discardLogger())
	}
	postReset := func(h *AuthHandler, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/reset-password", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		h.HandleResetPassword(rec, req)
		return rec
	}

	us := &mockUserStore{user: &store.User{ID: "user-1", Email: "dev@example.com", PasswordHash: "$2a$10$old", HasPassword: true, Plan: "free"}}
	h := newHandler(us)
	if err := us.SetPasswordResetToken(context.Background(), "user-1", hashToken("valid-token"), time.Now().UTC().Add(time.Hour)); err != nil {
		t.Fatal(err)
	}

	cases := []struct {
		name     string
		body     string
		wantCode int
	}{
		{name: "missing token", body: `{"token":"","password":"newpassword123"}`, wantCode: http.StatusBadRequest},
		{name: "short password", body: `{"token":"valid-token","password":"short"}`, wantCode: http.StatusBadRequest},
		{name: "wrong token", body: `{"token":"wrong-token","password":"newpassword123"}`, wantCode: http.StatusBadRequest},
		{name: "valid reset", body: `{"token":"valid-token","password":"newpassword123"}`, wantCode: http.StatusOK},
		{name: "token reuse", body: `{"token":"valid-token","password":"anotherpassword"}`, wantCode: http.StatusBadRequest},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := postReset(h, tc.body)
			if rec.Code != tc.wantCode {
				t.Fatalf("expected %d, got %d: %s", tc.wantCode, rec.Code, rec.Body.String())
			}
			if tc.name == "valid reset" {
				if err := bcrypt.CompareHashAndPassword([]byte(us.user.PasswordHash), []byte("newpassword123")); err != nil {
					t.Fatalf("expected stored bcrypt hash of new password: %v", err)
				}
				if us.user.TokenVersion != 1 {
					t.Fatalf("expected token version bump, got %d", us.user.TokenVersion)
				}
				if rec.Result().Cookies() == nil || len(rec.Result().Cookies()) == 0 {
					t.Fatalf("expected session cookie after reset")
				}
				if !strings.Contains(rec.Body.String(), `"has_password":true`) {
					t.Fatalf("expected updated user in response: %s", rec.Body.String())
				}
			}
		})
	}

	expiredStore := &mockUserStore{user: &store.User{ID: "user-2", Email: "expired@example.com", PasswordHash: "$2a$10$old", HasPassword: true, Plan: "free"}}
	_ = expiredStore.SetPasswordResetToken(context.Background(), "user-2", hashToken("expired-token"), time.Now().UTC().Add(-time.Minute))
	rec := postReset(newHandler(expiredStore), `{"token":"expired-token","password":"newpassword123"}`)
	if rec.Code != http.StatusGone || !strings.Contains(rec.Body.String(), "expired") {
		t.Fatalf("expected 410 expired reset link, got %d: %s", rec.Code, rec.Body.String())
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

	// 3. Resend unverified domain error -> 502 with a generic message (no env/config hints)
	us.user.VerificationSentAt = &old
	mpFail := &mockMailer{err: errors.New(`resend API error (status 403): {"message":"The mailey-mail.co.ke domain is not verified."}`)}
	hFail := NewAuthHandler(us, nil, nil, nil, mpFail, secret, "http://localhost:8080", "http://localhost:5173", false, discardLogger())
	rec3 := httptest.NewRecorder()
	authMW.RequireAuth(http.HandlerFunc(hFail.HandleResendVerification)).ServeHTTP(rec3, makeAuthReq())
	if rec3.Code != http.StatusBadGateway {
		t.Fatalf("expected 502 on Resend failure, got %d", rec3.Code)
	}
	if strings.Contains(rec3.Body.String(), "onboarding@resend.dev") || strings.Contains(rec3.Body.String(), "RESEND") || !strings.Contains(rec3.Body.String(), "Please try again later") {
		t.Fatalf("expected generic mail error without config hints, got %s", rec3.Body.String())
	}
}

func TestResetPasswordSuspendedUserGetsNoSession(t *testing.T) {
	us := &mockUserStore{user: &store.User{ID: "susp-1", Email: "susp@example.com", PasswordHash: "$2a$10$old", HasPassword: true, Plan: "free", IsSuspended: true}}
	h := NewAuthHandler(us, nil, nil, nil, &mockMailer{}, []byte("test-secret"), "http://localhost:8080", "http://localhost:5173", false, discardLogger())
	if err := us.SetPasswordResetToken(context.Background(), "susp-1", hashToken("susp-token"), time.Now().UTC().Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/reset-password", strings.NewReader(`{"token":"susp-token","password":"newpassword123"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	h.HandleResetPassword(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for suspended reset, got %d: %s", rec.Code, rec.Body.String())
	}
	for _, c := range rec.Result().Cookies() {
		if c.Name == "mailey_session" && c.Value != "" {
			t.Fatalf("suspended reset must not issue a session cookie")
		}
	}
}

func TestLogoutRevokesPresentedToken(t *testing.T) {
	secret := []byte("test-secret")
	us := &mockUserStore{user: &store.User{ID: "user-1", Email: "dev@example.com"}}
	h := NewAuthHandler(us, nil, nil, nil, &mockMailer{}, secret, "http://localhost:8080", "http://localhost:5173", false, discardLogger())
	tokenStr, err := tokens.SignSessionJWT(secret, "user-1", "dev@example.com", 0, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/logout", nil)
	req.AddCookie(&http.Cookie{Name: "mailey_session", Value: tokenStr})
	rec := httptest.NewRecorder()
	h.HandleLogout(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 logout, got %d: %s", rec.Code, rec.Body.String())
	}
	if !us.bumpedTokenVersion {
		t.Fatalf("expected logout to bump token version")
	}
}
