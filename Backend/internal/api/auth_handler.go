package api

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/mailer"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
	"golang.org/x/crypto/bcrypt"
)

const (
	sessionTTL                 = 7 * 24 * time.Hour
	verificationTokenTTL       = 24 * time.Hour
	verificationResendCooldown = 60 * time.Second
	passwordResetTokenTTL      = time.Hour
	passwordResetCooldown      = 60 * time.Second

	googleOAuthAuthorizeEndpoint = "https://accounts.google.com/o/oauth2/v2/auth"
	googleOAuthTokenEndpoint     = "https://oauth2.googleapis.com/token"
	googleOAuthStateCookie       = "mailey_google_oauth_state"
	googleOAuthStateTTL          = 10 * time.Minute
)

var verifyResultTmpl = template.Must(template.New("verifyResult").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{.Title}} — Mailey</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0b1120; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { background: #111827; border: 1px solid #334155; border-radius: 16px; max-width: 440px; width: 100%; padding: 32px; text-align: center; }
    h1 { font-size: 20px; margin: 0 0 10px; color: #f8fafc; }
    p { font-size: 14px; line-height: 1.6; color: #94a3b8; margin: 0 0 24px; }
    a { display: inline-block; background: #f8fafc; color: #0f172a; text-decoration: none; padding: 10px 20px; border-radius: 10px; font-size: 14px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>{{.Title}}</h1>
    <p>{{.Message}}</p>
    {{if .ActionURL}}<a href="{{.ActionURL}}">{{.ActionLabel}}</a>{{end}}
  </div>
</body>
</html>`))

// dummyPasswordHash is compared against when a login email is unknown so that
// response timing does not reveal whether an account exists.
var dummyPasswordHash = func() []byte {
	h, err := bcrypt.GenerateFromPassword([]byte("mailey-timing-equalizer"), bcrypt.DefaultCost)
	if err != nil {
		return nil
	}
	return h
}()

type AuthHandler struct {
	users                 store.UserStore
	keys                  store.KeyStore
	submissions           store.SubmissionStore
	leads                 store.LeadStore
	mailer                mailer.MailProvider
	googleVerifier        GoogleVerifier
	googleClientID        string
	googleClientSecret    string
	googleOAuthTokenURL   string
	googleOAuthHTTPClient *http.Client
	jwtSecret             []byte
	apiBaseURL            string
	appBaseURL            string
	secureCookie          bool
	logger                *slog.Logger

	loginMu       sync.Mutex
	loginFailures map[string][]time.Time
}

// WithGoogleVerifier enables Google sign-in for this handler.
func (h *AuthHandler) WithGoogleVerifier(v GoogleVerifier) *AuthHandler {
	h.googleVerifier = v
	return h
}

// WithGoogleOAuth enables the server-side Google OAuth redirect flow used on
// mobile browsers where Google's popup flow can hang on a blank screen.
func (h *AuthHandler) WithGoogleOAuth(clientID, clientSecret string) *AuthHandler {
	h.googleClientID = strings.TrimSpace(clientID)
	h.googleClientSecret = strings.TrimSpace(clientSecret)
	return h
}

func NewAuthHandler(
	users store.UserStore,
	keys store.KeyStore,
	submissions store.SubmissionStore,
	leads store.LeadStore,
	mailProvider mailer.MailProvider,
	jwtSecret []byte,
	apiBaseURL, appBaseURL string,
	secureCookie bool,
	logger *slog.Logger,
) *AuthHandler {
	return &AuthHandler{
		users:                 users,
		keys:                  keys,
		submissions:           submissions,
		leads:                 leads,
		mailer:                mailProvider,
		googleOAuthTokenURL:   googleOAuthTokenEndpoint,
		googleOAuthHTTPClient: &http.Client{Timeout: 5 * time.Second},
		jwtSecret:             jwtSecret,
		apiBaseURL:            strings.TrimRight(apiBaseURL, "/"),
		appBaseURL:            strings.TrimRight(appBaseURL, "/"),
		secureCookie:          secureCookie,
		logger:                logger,
		loginFailures:         make(map[string][]time.Time),
	}
}

type authCredentialsRequest struct {
	Email          string `json:"email"`
	Password       string `json:"password"`
	ReferralSource string `json:"referral_source,omitempty"`
	AccountType    string `json:"account_type,omitempty"`
}

type googleAuthRequest struct {
	Credential     string `json:"credential"`
	ReferralSource string `json:"referral_source,omitempty"`
	AccountType    string `json:"account_type,omitempty"`
}

type forgotPasswordRequest struct {
	Email string `json:"email"`
}

type resetPasswordRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}

type googleAuthError struct {
	Status  int
	Code    string
	Message string
}

func (e *googleAuthError) Error() string { return e.Message }

type googleOAuthState struct {
	Nonce          string `json:"n"`
	Mode           string `json:"m,omitempty"`
	AccountType    string `json:"at,omitempty"`
	ReferralSource string `json:"rs,omitempty"`
	ExpiresAt      int64  `json:"exp"`
}

func (h *AuthHandler) HandleRegister(w http.ResponseWriter, r *http.Request) {
	var req authCredentialsRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}

	email, err := utils.NormalizeEmail(req.Email)
	if err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "valid email address is required")
		return
	}
	if len(req.Password) < 8 || len(req.Password) > 72 {
		utils.WriteJSONError(w, http.StatusBadRequest, "password must be between 8 and 72 characters")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		h.logger.Error("bcrypt hash failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create account")
		return
	}

	verifyToken, err := tokens.GenerateRandomHex(32)
	if err != nil {
		h.logger.Error("generate verification token failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create account")
		return
	}

	accountType, ok := normalizeAccountType(req.AccountType)
	if !ok {
		utils.WriteJSONError(w, http.StatusBadRequest, "account_type must be personal or organization")
		return
	}
	referralSource := normalizeReferralSource(req.ReferralSource)

	user, err := h.users.CreateUser(r.Context(), email, string(hash), verifyToken, referralSource, accountType)
	if err != nil {
		if errors.Is(err, store.ErrDuplicateEmail) {
			utils.WriteJSONError(w, http.StatusConflict, "an account with this email already exists")
			return
		}
		h.logger.Error("create user failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create account")
		return
	}

	h.createStarterKey(r.Context(), user)

	notice := "Account created. Check your inbox to verify your email address before form submissions go live."
	var emailSent = true
	if err := h.sendVerificationEmail(r, user.Email, verifyToken); err != nil {
		emailSent = false
		h.logger.Error("failed to send verification email on register", "user_id", user.ID, "error", err)
		notice = friendlyMailError(err, "Account created, but we couldn't send the verification email yet.")
	}

	if _, err := h.setSessionCookie(w, user); err != nil {
		h.logger.Error("sign session jwt failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "account created, please log in")
		return
	}

	resp := utils.Envelope{
		"success":                 true,
		"user":                    user,
		"verification_email_sent": emailSent,
		"message":                 notice,
	}
	if emailSent {
		resp["retry_after"] = int(verificationResendCooldown.Seconds())
	}
	_ = utils.WriteJSON(w, http.StatusCreated, resp)
}

const (
	loginFailureLimit  = 10
	loginFailureWindow = 15 * time.Minute
)

func (h *AuthHandler) loginLocked(email string) bool {
	h.loginMu.Lock()
	defer h.loginMu.Unlock()
	if h.loginFailures == nil {
		h.loginFailures = make(map[string][]time.Time)
	}
	attempts := pruneLoginFailures(h.loginFailures[email])
	h.loginFailures[email] = attempts
	return len(attempts) >= loginFailureLimit
}

func (h *AuthHandler) recordLoginFailure(email string) {
	h.loginMu.Lock()
	defer h.loginMu.Unlock()
	if h.loginFailures == nil {
		h.loginFailures = make(map[string][]time.Time)
	}
	attempts := append(pruneLoginFailures(h.loginFailures[email]), time.Now().UTC())
	h.loginFailures[email] = attempts
}

func (h *AuthHandler) clearLoginFailures(email string) {
	h.loginMu.Lock()
	defer h.loginMu.Unlock()
	delete(h.loginFailures, email)
}

func pruneLoginFailures(attempts []time.Time) []time.Time {
	cutoff := time.Now().UTC().Add(-loginFailureWindow)
	kept := attempts[:0]
	for _, at := range attempts {
		if at.After(cutoff) {
			kept = append(kept, at)
		}
	}
	return kept
}

func (h *AuthHandler) HandleLogin(w http.ResponseWriter, r *http.Request) {
	var req authCredentialsRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}

	email, err := utils.NormalizeEmail(req.Email)
	if err != nil || req.Password == "" {
		utils.WriteJSONError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if h.loginLocked(email) {
		utils.WriteJSONError(w, http.StatusTooManyRequests, "Too many failed sign-in attempts. Try again later.")
		return
	}

	user, err := h.users.GetUserByEmail(r.Context(), email)
	if err != nil {
		if !errors.Is(err, store.ErrNotFound) {
			h.logger.Error("lookup user failed", "error", err)
			utils.WriteJSONError(w, http.StatusInternalServerError, "failed to start session")
			return
		}
		_ = bcrypt.CompareHashAndPassword(dummyPasswordHash, []byte(req.Password))
		h.recordLoginFailure(email)
		utils.WriteJSONError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}

	if user.PasswordHash == "" {
		_ = bcrypt.CompareHashAndPassword(dummyPasswordHash, []byte(req.Password))
		h.recordLoginFailure(email)
		utils.WriteJSONError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		h.recordLoginFailure(email)
		utils.WriteJSONError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if user.IsSuspended {
		utils.WriteJSONError(w, http.StatusForbidden, "This account has been suspended. Contact support.")
		return
	}

	if _, err := h.setSessionCookie(w, user); err != nil {
		h.logger.Error("sign session jwt failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to start session")
		return
	}
	h.clearLoginFailures(email)

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"user":    user,
	})
}

// HandleGoogleAuth verifies a Google Identity Services ID token, links or
// creates the Mailey account, and establishes the HTTP-only session cookie.
func (h *AuthHandler) HandleGoogleAuth(w http.ResponseWriter, r *http.Request) {
	if h.googleVerifier == nil {
		utils.WriteJSONError(w, http.StatusServiceUnavailable, "Google sign-in is not configured on this server.")
		return
	}

	var req googleAuthRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}

	user, created, err := h.authenticateGoogle(r.Context(), req.Credential, req.AccountType, req.ReferralSource)
	if err != nil {
		var authErr *googleAuthError
		if errors.As(err, &authErr) {
			utils.WriteJSONError(w, authErr.Status, authErr.Message)
			return
		}
		h.logger.Error("google sign-in failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to sign in with Google")
		return
	}

	if _, err := h.setSessionCookie(w, user); err != nil {
		h.logger.Error("sign session jwt failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to start session")
		return
	}

	resp := utils.Envelope{
		"success": true,
		"user":    user,
		"created": created,
	}
	if created {
		resp["message"] = "Account created with Google. Your starter form is ready."
	}
	_ = utils.WriteJSON(w, http.StatusOK, resp)
}

// HandleGoogleOAuthStart launches Google's server-side OAuth redirect flow used
// on mobile browsers instead of the GIS popup flow.
func (h *AuthHandler) HandleGoogleOAuthStart(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if h.googleVerifier == nil || h.googleClientID == "" || h.googleClientSecret == "" {
		h.redirectGoogleAuthError(w, r, "unconfigured")
		return
	}

	mode := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("mode")))
	accountType := ""
	referralSource := ""
	if mode == "register" {
		normalized, ok := normalizeAccountType(r.URL.Query().Get("account_type"))
		if !ok {
			normalized = "personal"
		}
		accountType = normalized
		referralSource = strings.TrimSpace(r.URL.Query().Get("referral_source"))
		referralSource = utils.TruncateRunes(referralSource, 64)
	}

	nonce, err := tokens.GenerateRandomHex(16)
	if err != nil {
		h.logger.Error("generate google oauth nonce failed", "error", err)
		h.redirectGoogleAuthError(w, r, "failed")
		return
	}
	signedState, err := h.signGoogleOAuthState(googleOAuthState{
		Nonce:          nonce,
		Mode:           mode,
		AccountType:    accountType,
		ReferralSource: referralSource,
		ExpiresAt:      time.Now().UTC().Add(googleOAuthStateTTL).Unix(),
	})
	if err != nil {
		h.logger.Error("sign google oauth state failed", "error", err)
		h.redirectGoogleAuthError(w, r, "failed")
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:     googleOAuthStateCookie,
		Value:    nonce,
		Path:     "/api/v1/auth/google",
		MaxAge:   int(googleOAuthStateTTL.Seconds()),
		HttpOnly: true,
		Secure:   h.secureCookie,
		SameSite: http.SameSiteLaxMode,
	})

	q := url.Values{}
	q.Set("client_id", h.googleClientID)
	q.Set("redirect_uri", h.googleRedirectURI())
	q.Set("response_type", "code")
	q.Set("scope", "openid email profile")
	q.Set("state", signedState)
	q.Set("prompt", "select_account")
	http.Redirect(w, r, googleOAuthAuthorizeEndpoint+"?"+q.Encode(), http.StatusFound)
}

// HandleGoogleOAuthCallback completes Google's redirect flow, verifies the ID
// token, establishes the session cookie, and sends the browser back to the app.
func (h *AuthHandler) HandleGoogleOAuthCallback(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	h.clearGoogleOAuthStateCookie(w)
	if h.googleVerifier == nil || h.googleClientID == "" || h.googleClientSecret == "" {
		h.redirectGoogleAuthError(w, r, "unconfigured")
		return
	}
	if oauthError := strings.TrimSpace(r.URL.Query().Get("error")); oauthError != "" {
		h.logger.Warn("google oauth denied or failed", "error", oauthError)
		if oauthError == "access_denied" {
			h.redirectGoogleAuthError(w, r, "cancelled")
		} else {
			h.redirectGoogleAuthError(w, r, "failed")
		}
		return
	}

	code := strings.TrimSpace(r.URL.Query().Get("code"))
	stateRaw := strings.TrimSpace(r.URL.Query().Get("state"))
	if code == "" || stateRaw == "" {
		h.redirectGoogleAuthError(w, r, "invalid_state")
		return
	}
	state, err := h.parseGoogleOAuthState(stateRaw)
	if err != nil {
		h.logger.Warn("google oauth state validation failed", "error", err)
		h.redirectGoogleAuthError(w, r, "invalid_state")
		return
	}
	cookie, err := r.Cookie(googleOAuthStateCookie)
	if err != nil || cookie.Value == "" || !hmac.Equal([]byte(cookie.Value), []byte(state.Nonce)) {
		h.logger.Warn("google oauth state cookie mismatch")
		h.redirectGoogleAuthError(w, r, "invalid_state")
		return
	}

	idToken, err := h.exchangeGoogleOAuthCode(r.Context(), code)
	if err != nil {
		h.logger.Error("google oauth code exchange failed", "error", err)
		h.redirectGoogleAuthError(w, r, "failed")
		return
	}

	accountType := ""
	referralSource := ""
	if state.Mode == "register" {
		accountType = state.AccountType
		referralSource = state.ReferralSource
	}
	user, _, err := h.authenticateGoogle(r.Context(), idToken, accountType, referralSource)
	if err != nil {
		h.logger.Warn("google oauth callback authentication failed", "error", err)
		var authErr *googleAuthError
		if errors.As(err, &authErr) && authErr.Code != "" {
			h.redirectGoogleAuthError(w, r, authErr.Code)
			return
		}
		h.redirectGoogleAuthError(w, r, "failed")
		return
	}

	if _, err := h.setSessionCookie(w, user); err != nil {
		h.logger.Error("sign session jwt after google oauth failed", "error", err)
		h.redirectGoogleAuthError(w, r, "failed")
		return
	}
	http.Redirect(w, r, h.appBaseURL+"/", http.StatusFound)
}

func (h *AuthHandler) authenticateGoogle(ctx context.Context, credential, accountTypeRaw, referralRaw string) (*store.User, bool, error) {
	if h.googleVerifier == nil {
		return nil, false, &googleAuthError{Status: http.StatusServiceUnavailable, Code: "unconfigured", Message: "Google sign-in is not configured on this server."}
	}
	credential = strings.TrimSpace(credential)
	if credential == "" {
		return nil, false, &googleAuthError{Status: http.StatusBadRequest, Code: "failed", Message: "missing Google credential"}
	}

	identity, err := h.googleVerifier.Verify(ctx, credential)
	if err != nil || identity == nil || !identity.EmailVerified {
		h.logger.Warn("google sign-in verification failed", "error", err)
		return nil, false, &googleAuthError{Status: http.StatusUnauthorized, Code: "failed", Message: "Google sign-in failed. Please try again."}
	}
	email, err := utils.NormalizeEmail(identity.Email)
	if err != nil || strings.TrimSpace(identity.Sub) == "" {
		return nil, false, &googleAuthError{Status: http.StatusUnauthorized, Code: "failed", Message: "Google account did not include a valid email address."}
	}

	accountType, ok := normalizeAccountType(accountTypeRaw)
	if !ok {
		return nil, false, &googleAuthError{Status: http.StatusBadRequest, Code: "failed", Message: "account_type must be personal or organization"}
	}
	referralSource := normalizeReferralSource(referralRaw)

	user, err := h.users.GetUserByGoogleSub(ctx, identity.Sub)
	created := false
	if err != nil {
		if !errors.Is(err, store.ErrNotFound) {
			h.logger.Error("google lookup failed", "error", err)
			return nil, false, &googleAuthError{Status: http.StatusInternalServerError, Code: "failed", Message: "failed to sign in with Google"}
		}

		existing, emailErr := h.users.GetUserByEmail(ctx, email)
		switch {
		case emailErr == nil:
			user, err = h.users.LinkGoogleSub(ctx, existing.ID, identity.Sub)
			if err != nil {
				if errors.Is(err, store.ErrGoogleAccountLinked) {
					return nil, false, &googleAuthError{Status: http.StatusConflict, Code: "conflict", Message: "This email is already linked to a different Google account."}
				}
				h.logger.Error("link google account failed", "user_id", existing.ID, "error", err)
				return nil, false, &googleAuthError{Status: http.StatusInternalServerError, Code: "failed", Message: "failed to link Google account"}
			}
		case errors.Is(emailErr, store.ErrNotFound):
			user, err = h.users.CreateGoogleUser(
				ctx,
				email,
				identity.Sub,
				sanitizeGoogleFullName(identity.Name),
				referralSource,
				accountType,
			)
			if err != nil {
				if errors.Is(err, store.ErrDuplicateEmail) || errors.Is(err, store.ErrGoogleAccountLinked) {
					return nil, false, &googleAuthError{Status: http.StatusConflict, Code: "conflict", Message: "An account with this email already exists. Please try signing in with Google again."}
				}
				h.logger.Error("create google user failed", "error", err)
				return nil, false, &googleAuthError{Status: http.StatusInternalServerError, Code: "failed", Message: "failed to create account"}
			}
			created = true
			h.createStarterKey(ctx, user)
		default:
			h.logger.Error("lookup user by email failed", "error", emailErr)
			return nil, false, &googleAuthError{Status: http.StatusInternalServerError, Code: "failed", Message: "failed to sign in with Google"}
		}
	}
	if user.IsSuspended {
		return nil, false, &googleAuthError{Status: http.StatusForbidden, Code: "suspended", Message: "This account has been suspended. Contact support."}
	}
	return user, created, nil
}

func (h *AuthHandler) googleRedirectURI() string {
	return h.apiBaseURL + "/api/v1/auth/google/callback"
}

func (h *AuthHandler) signGoogleOAuthState(state googleOAuthState) (string, error) {
	payload, err := json.Marshal(state)
	if err != nil {
		return "", err
	}
	encoded := base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, h.jwtSecret)
	mac.Write([]byte(encoded))
	signature := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return encoded + "." + signature, nil
}

func (h *AuthHandler) parseGoogleOAuthState(raw string) (*googleOAuthState, error) {
	parts := strings.Split(raw, ".")
	if len(parts) != 2 {
		return nil, errors.New("malformed state")
	}
	signature, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, errors.New("invalid state signature encoding")
	}
	mac := hmac.New(sha256.New, h.jwtSecret)
	mac.Write([]byte(parts[0]))
	if !hmac.Equal(signature, mac.Sum(nil)) {
		return nil, errors.New("invalid state signature")
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, errors.New("invalid state encoding")
	}
	var state googleOAuthState
	if err := json.Unmarshal(payload, &state); err != nil {
		return nil, errors.New("invalid state payload")
	}
	if state.Nonce == "" || time.Now().UTC().Unix() > state.ExpiresAt {
		return nil, errors.New("state expired")
	}
	return &state, nil
}

func (h *AuthHandler) exchangeGoogleOAuthCode(ctx context.Context, code string) (string, error) {
	form := url.Values{}
	form.Set("code", code)
	form.Set("client_id", h.googleClientID)
	form.Set("client_secret", h.googleClientSecret)
	form.Set("redirect_uri", h.googleRedirectURI())
	form.Set("grant_type", "authorization_code")

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, h.googleOAuthTokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")

	resp, err := h.googleOAuthHTTPClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", err
	}
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("google token exchange failed with status %d", resp.StatusCode)
	}
	var tokenResp struct {
		IDToken string `json:"id_token"`
		Error   string `json:"error"`
	}
	if err := json.Unmarshal(body, &tokenResp); err != nil {
		return "", err
	}
	if tokenResp.Error != "" {
		return "", fmt.Errorf("google token exchange error: %s", tokenResp.Error)
	}
	if strings.TrimSpace(tokenResp.IDToken) == "" {
		return "", errors.New("google token exchange returned no id_token")
	}
	return tokenResp.IDToken, nil
}

func (h *AuthHandler) clearGoogleOAuthStateCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     googleOAuthStateCookie,
		Value:    "",
		Path:     "/api/v1/auth/google",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.secureCookie,
		SameSite: http.SameSiteLaxMode,
	})
}

func (h *AuthHandler) redirectGoogleAuthError(w http.ResponseWriter, r *http.Request, code string) {
	dest := h.appBaseURL + "/"
	if code != "" {
		dest += "?google_error=" + url.QueryEscape(code)
	}
	http.Redirect(w, r, dest, http.StatusFound)
}

// HandleForgotPassword emails a single-use password reset link. The response
// is intentionally generic so it does not reveal whether an account exists.
func (h *AuthHandler) HandleForgotPassword(w http.ResponseWriter, r *http.Request) {
	var req forgotPasswordRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}
	email, err := utils.NormalizeEmail(req.Email)
	if err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "valid email address is required")
		return
	}

	const genericMessage = "If an account exists for that email, we've sent a password reset link. Check your inbox (and spam folder)."
	respondGeneric := func() {
		_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
			"success": true,
			"message": genericMessage,
		})
	}

	user, err := h.users.GetUserByEmail(r.Context(), email)
	if err != nil {
		if !errors.Is(err, store.ErrNotFound) {
			h.logger.Error("lookup user for password reset failed", "error", err)
		}
		respondGeneric()
		return
	}
	if user.PasswordHash == "" || user.IsSuspended {
		respondGeneric()
		return
	}
	if user.PasswordResetSentAt != nil && time.Since(*user.PasswordResetSentAt) < passwordResetCooldown {
		respondGeneric()
		return
	}

	resetToken, err := tokens.GenerateRandomHex(32)
	if err != nil {
		h.logger.Error("generate password reset token failed", "user_id", user.ID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to start password reset")
		return
	}
	expiresAt := time.Now().UTC().Add(passwordResetTokenTTL)
	if err := h.users.SetPasswordResetToken(r.Context(), user.ID, hashToken(resetToken), expiresAt); err != nil {
		h.logger.Error("store password reset token failed", "user_id", user.ID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to start password reset")
		return
	}
	if err := h.sendPasswordResetEmail(r, user.Email, resetToken); err != nil {
		h.logger.Error("send password reset email failed", "user_id", user.ID, "error", err)
		respondGeneric()
		return
	}

	respondGeneric()
}

// HandleResetPassword consumes a single-use reset token, updates the password,
// bumps the session token version, and signs the user in with a fresh session.
func (h *AuthHandler) HandleResetPassword(w http.ResponseWriter, r *http.Request) {
	var req resetPasswordRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}
	token := strings.TrimSpace(req.Token)
	if token == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing password reset token")
		return
	}
	if len(req.Password) < 8 || len(req.Password) > 72 {
		utils.WriteJSONError(w, http.StatusBadRequest, "password must be between 8 and 72 characters")
		return
	}

	newHash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		h.logger.Error("bcrypt hash failed during password reset", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to reset password")
		return
	}

	user, err := h.users.ResetPasswordWithToken(r.Context(), hashToken(token), string(newHash))
	if err == nil && user.IsSuspended {
		utils.WriteJSONError(w, http.StatusForbidden, "This account has been suspended. Contact support.")
		return
	}
	if err != nil {
		switch {
		case errors.Is(err, store.ErrPasswordResetExpired):
			utils.WriteJSONError(w, http.StatusGone, "This password reset link has expired. Request a new one.")
		case errors.Is(err, store.ErrNotFound):
			utils.WriteJSONError(w, http.StatusBadRequest, "This password reset link is invalid or has already been used.")
		default:
			h.logger.Error("reset password failed", "error", err)
			utils.WriteJSONError(w, http.StatusInternalServerError, "failed to reset password")
		}
		return
	}

	if _, err := h.setSessionCookie(w, user); err != nil {
		h.logger.Error("sign session after password reset failed", "user_id", user.ID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "password reset, but failed to start session")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"user":    user,
		"message": "Password reset successfully. You're now signed in.",
	})
}

func (h *AuthHandler) HandleLogout(w http.ResponseWriter, r *http.Request) {
	// Revoke the presented session token (if any) so a copied bearer token
	// cannot be replayed after logout.
	tokenStr := ""
	if cookie, err := r.Cookie(middleware.SessionCookieName); err == nil {
		tokenStr = cookie.Value
	}
	if tokenStr == "" {
		if auth := r.Header.Get("Authorization"); len(auth) > 7 && strings.EqualFold(auth[:7], "Bearer ") {
			tokenStr = strings.TrimSpace(auth[7:])
		}
	}
	if tokenStr != "" && h.jwtSecret != nil {
		if claims, err := tokens.VerifySessionJWT(h.jwtSecret, tokenStr); err == nil && claims.UserID != "" {
			if err := h.users.BumpTokenVersion(r.Context(), claims.UserID); err != nil && !errors.Is(err, store.ErrNotFound) {
				h.logger.Warn("logout: bump token version failed", "user_id", claims.UserID, "error", err)
			}
		}
	}

	http.SetCookie(w, &http.Cookie{
		Name:     middleware.SessionCookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.secureCookie,
		SameSite: http.SameSiteLaxMode,
	})
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{"success": true})
}

func (h *AuthHandler) HandleMe(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	user, err := h.users.GetUserByID(r.Context(), userID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusUnauthorized, "user not found")
			return
		}
		h.logger.Error("get user failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load profile")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"user":    user,
	})
}

type updateProfileRequest struct {
	FullName   *string           `json:"full_name"`
	Timezone   *string           `json:"timezone"`
	EmailPrefs *store.EmailPrefs `json:"email_prefs"`
}

func (h *AuthHandler) HandleUpdateMe(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	var req updateProfileRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}

	var update store.ProfileUpdate
	if req.FullName != nil {
		name := strings.TrimSpace(*req.FullName)
		name = utils.TruncateRunes(name, 100)
		update.FullName = &name
	}
	if req.Timezone != nil {
		tz := strings.TrimSpace(*req.Timezone)
		if tz == "" || len(tz) > 64 {
			tz = "UTC"
		}
		update.Timezone = &tz
	}
	if req.EmailPrefs != nil {
		update.EmailPrefs = req.EmailPrefs
	}

	updated, err := h.users.UpdateProfile(r.Context(), userID, update)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusUnauthorized, "user not found")
			return
		}
		h.logger.Error("update profile failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update profile")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"user":    updated,
	})
}

type changePasswordRequest struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

func (h *AuthHandler) HandleChangePassword(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	var req changePasswordRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}
	if len(req.NewPassword) < 8 || len(req.NewPassword) > 72 {
		utils.WriteJSONError(w, http.StatusBadRequest, "new password must be between 8 and 72 characters")
		return
	}

	user, err := h.users.GetUserByID(r.Context(), userID)
	if err != nil {
		utils.WriteJSONError(w, http.StatusUnauthorized, "user not found")
		return
	}
	if user.PasswordHash == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "This account uses Google sign-in and doesn't have a password yet.")
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.CurrentPassword)); err != nil {
		utils.WriteJSONError(w, http.StatusUnauthorized, "current password is incorrect")
		return
	}

	newHash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update password")
		return
	}
	if err := h.users.UpdatePasswordHash(r.Context(), userID, string(newHash)); err != nil {
		h.logger.Error("update password failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update password")
		return
	}

	// Password change bumps token_version, invalidating all existing sessions.
	// Re-issue a fresh session cookie so the current client stays logged in.
	if updated, err := h.users.GetUserByID(r.Context(), userID); err == nil {
		if _, err := h.setSessionCookie(w, updated); err != nil {
			h.logger.Error("re-sign session after password change failed", "user_id", userID, "error", err)
		}
	} else {
		h.logger.Error("reload user after password change failed", "user_id", userID, "error", err)
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"message": "Password updated successfully.",
	})
}

func (h *AuthHandler) HandleExportData(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	user, err := h.users.GetUserByID(r.Context(), userID)
	if err != nil {
		utils.WriteJSONError(w, http.StatusUnauthorized, "user not found")
		return
	}

	var keys []*store.AccessKey
	if h.keys != nil {
		var err error
		keys, err = h.keys.ListKeysByUser(r.Context(), userID)
		if err != nil {
			h.logger.Error("export access keys failed", "user_id", userID, "error", err)
			utils.WriteJSONError(w, http.StatusInternalServerError, "failed to export data")
			return
		}
	}
	var subs []*store.Submission
	if h.submissions != nil {
		var err error
		subs, err = h.submissions.ListSubmissions(r.Context(), userID, "all", "", 200, 0)
		if err != nil {
			h.logger.Error("export submissions failed", "user_id", userID, "error", err)
			utils.WriteJSONError(w, http.StatusInternalServerError, "failed to export data")
			return
		}
	}
	var leads []*store.Lead
	if h.leads != nil {
		var err error
		leads, err = h.leads.ListLeads(r.Context(), userID, "all", "all", "")
		if err != nil {
			h.logger.Error("export leads failed", "user_id", userID, "error", err)
			utils.WriteJSONError(w, http.StatusInternalServerError, "failed to export data")
			return
		}
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"exported_at": time.Now().UTC(),
		"user":        user,
		"forms":       keys,
		"submissions": subs,
		"leads":       leads,
	})
}

func (h *AuthHandler) HandleDeleteAccount(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	if err := h.users.DeleteUser(r.Context(), userID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "account not found")
			return
		}
		h.logger.Error("delete account failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to delete account")
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:     middleware.SessionCookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.secureCookie,
		SameSite: http.SameSiteLaxMode,
	})

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"message": "Account deleted.",
	})
}

func (h *AuthHandler) HandleVerifyEmail(w http.ResponseWriter, r *http.Request) {
	token := strings.TrimSpace(r.URL.Query().Get("token"))
	if token == "" {
		h.respondVerifyResult(w, r, http.StatusBadRequest, "missing", "Missing verification token", "This verification link is incomplete. Request a new email from your Mailey dashboard.")
		return
	}

	user, err := h.users.VerifyEmailByToken(r.Context(), token)
	if err != nil {
		switch {
		case errors.Is(err, store.ErrVerificationExpired):
			h.respondVerifyResult(w, r, http.StatusGone, "expired", "Verification link expired", "That link has expired. Sign in to Mailey and resend a fresh verification email.")
		case errors.Is(err, store.ErrNotFound):
			h.respondVerifyResult(w, r, http.StatusBadRequest, "invalid", "Verification link invalid", "This verification link is invalid or has already been used.")
		default:
			h.logger.Error("verify email failed", "error", err)
			h.respondVerifyResult(w, r, http.StatusInternalServerError, "error", "Verification failed", "We couldn't verify your email right now. Please try again.")
		}
		return
	}

	if utils.WantsJSON(r) {
		_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
			"success": true,
			"user":    user,
			"message": "Email verified successfully.",
		})
		return
	}

	if h.appBaseURL != "" {
		http.Redirect(w, r, h.appBaseURL+"/?verified=1", http.StatusFound)
		return
	}
	h.writeVerifyHTML(w, http.StatusOK, "Email verified", "Your Mailey account is now verified and ready to receive form submissions.", "", "")
}

func (h *AuthHandler) respondVerifyResult(w http.ResponseWriter, r *http.Request, status int, code, title, msg string) {
	if utils.WantsJSON(r) {
		utils.WriteJSONError(w, status, msg)
		return
	}
	if h.appBaseURL != "" {
		http.Redirect(w, r, h.appBaseURL+"/?verified="+url.QueryEscape(code), http.StatusFound)
		return
	}
	h.writeVerifyHTML(w, status, title, msg, "", "")
}

func (h *AuthHandler) writeVerifyHTML(w http.ResponseWriter, status int, title, msg, actionURL, actionLabel string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(status)
	_ = verifyResultTmpl.Execute(w, struct {
		Title       string
		Message     string
		ActionURL   string
		ActionLabel string
	}{
		Title:       title,
		Message:     msg,
		ActionURL:   actionURL,
		ActionLabel: actionLabel,
	})
}

func (h *AuthHandler) HandleResendVerification(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	user, err := h.users.GetUserByID(r.Context(), userID)
	if err != nil {
		utils.WriteJSONError(w, http.StatusUnauthorized, "user not found")
		return
	}
	if user.EmailVerified {
		_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
			"success": true,
			"user":    user,
			"message": "Your email is already verified.",
		})
		return
	}

	if user.VerificationSentAt != nil {
		elapsed := time.Since(*user.VerificationSentAt)
		if elapsed < verificationResendCooldown {
			remaining := int((verificationResendCooldown - elapsed).Seconds()) + 1
			if remaining < 1 {
				remaining = 1
			}
			_ = utils.WriteJSON(w, http.StatusTooManyRequests, utils.Envelope{
				"success":     false,
				"error":       fmt.Sprintf("Please wait %ds before requesting another verification email.", remaining),
				"retry_after": remaining,
			})
			return
		}
	}

	verifyToken, err := tokens.GenerateRandomHex(32)
	if err != nil {
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to generate verification token")
		return
	}
	expiresAt := time.Now().UTC().Add(verificationTokenTTL)
	if err := h.users.UpdateVerificationToken(r.Context(), user.ID, verifyToken, expiresAt); err != nil {
		h.logger.Error("update verification token failed", "user_id", user.ID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to refresh verification token")
		return
	}

	if err := h.sendVerificationEmail(r, user.Email, verifyToken); err != nil {
		h.logger.Error("resend verification email failed", "user_id", user.ID, "error", err)
		utils.WriteJSONError(w, http.StatusBadGateway, friendlyMailError(err, "Couldn't send the verification email."))
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":     true,
		"message":     fmt.Sprintf("Verification email sent to %s. Check your inbox (and spam folder).", user.Email),
		"retry_after": int(verificationResendCooldown.Seconds()),
	})
}

func friendlyMailError(err error, prefix string) string {
	// Details are logged by callers; never expose mail-provider or server
	// configuration hints to clients.
	_ = err
	return prefix + " Please try again later or contact support."
}

func (h *AuthHandler) sendVerificationEmail(r *http.Request, recipient, verifyToken string) error {
	verifyURL := fmt.Sprintf("%s/api/v1/auth/verify?token=%s", h.apiBaseURL, url.QueryEscape(verifyToken))
	htmlBody, textBody, err := mailer.RenderVerificationEmail(verifyURL)
	if err != nil {
		return err
	}
	return h.mailer.Send(r.Context(), mailer.EmailMessage{
		To:           recipient,
		Subject:      "Verify your Mailey email address",
		HTML:         htmlBody,
		Text:         textBody,
		InlineImages: []mailer.InlineImage{mailer.LogoInlineImage()},
	})
}

func (h *AuthHandler) sendPasswordResetEmail(r *http.Request, recipient, resetToken string) error {
	resetURL := fmt.Sprintf("%s/?reset_token=%s", h.appBaseURL, url.QueryEscape(resetToken))
	htmlBody, textBody, err := mailer.RenderPasswordResetEmail(resetURL)
	if err != nil {
		return err
	}
	return h.mailer.Send(r.Context(), mailer.EmailMessage{
		To:           recipient,
		Subject:      "Reset your Mailey password",
		HTML:         htmlBody,
		Text:         textBody,
		InlineImages: []mailer.InlineImage{mailer.LogoInlineImage()},
	})
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func (h *AuthHandler) createStarterKey(ctx context.Context, user *store.User) {
	if h.keys == nil {
		return
	}
	pubKey, err := tokens.GeneratePublicKey()
	if err != nil {
		h.logger.Warn("failed to generate starter public key", "user_id", user.ID, "error", err)
		return
	}
	starterKey := &store.AccessKey{
		UserID:         user.ID,
		Label:          "Default Form",
		PublicKey:      pubKey,
		RecipientEmail: user.Email,
		AllowedDomains: []string{},
		MonthlyLimit:   250,
		AIEnabled:      false,
	}
	if err := h.keys.CreateKey(ctx, starterKey); err != nil {
		h.logger.Warn("failed to create starter access key", "user_id", user.ID, "error", err)
	}
}

func normalizeAccountType(raw string) (string, bool) {
	accountType := strings.ToLower(strings.TrimSpace(raw))
	if accountType == "" {
		return "personal", true
	}
	if accountType == "personal" || accountType == "organization" {
		return accountType, true
	}
	return "", false
}

func normalizeReferralSource(raw string) *string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil
	}
	trimmed = utils.TruncateRunes(trimmed, 64)
	return &trimmed
}

func sanitizeGoogleFullName(name string) string {
	cleaned := sanitizeSingleLine(strings.TrimSpace(name))
	runes := []rune(cleaned)
	if len(runes) > 100 {
		cleaned = strings.TrimSpace(string(runes[:100]))
	}
	return cleaned
}

func (h *AuthHandler) setSessionCookie(w http.ResponseWriter, user *store.User) (string, error) {
	jwtToken, err := tokens.SignSessionJWT(h.jwtSecret, user.ID, user.Email, user.TokenVersion, sessionTTL)
	if err != nil {
		return "", err
	}
	http.SetCookie(w, &http.Cookie{
		Name:     middleware.SessionCookieName,
		Value:    jwtToken,
		Path:     "/",
		MaxAge:   int(sessionTTL.Seconds()),
		HttpOnly: true,
		Secure:   h.secureCookie,
		SameSite: http.SameSiteLaxMode,
	})
	return jwtToken, nil
}
