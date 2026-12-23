package api

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/mailer"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
	"golang.org/x/crypto/bcrypt"
)

const sessionTTL = 7 * 24 * time.Hour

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
	users        store.UserStore
	keys         store.KeyStore
	submissions  store.SubmissionStore
	leads        store.LeadStore
	mailer       mailer.MailProvider
	jwtSecret    []byte
	apiBaseURL   string
	appBaseURL   string
	secureCookie bool
	logger       *slog.Logger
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
		users:        users,
		keys:         keys,
		submissions:  submissions,
		leads:        leads,
		mailer:       mailProvider,
		jwtSecret:    jwtSecret,
		apiBaseURL:   strings.TrimRight(apiBaseURL, "/"),
		appBaseURL:   strings.TrimRight(appBaseURL, "/"),
		secureCookie: secureCookie,
		logger:       logger,
	}
}

type authCredentialsRequest struct {
	Email          string `json:"email"`
	Password       string `json:"password"`
	ReferralSource string `json:"referral_source,omitempty"`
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

	var referralSource *string
	if trimmed := strings.TrimSpace(req.ReferralSource); trimmed != "" {
		if len(trimmed) > 64 {
			trimmed = trimmed[:64]
		}
		referralSource = &trimmed
	}

	user, err := h.users.CreateUser(r.Context(), email, string(hash), verifyToken, referralSource)
	if err != nil {
		if errors.Is(err, store.ErrDuplicateEmail) {
			utils.WriteJSONError(w, http.StatusConflict, "an account with this email already exists")
			return
		}
		h.logger.Error("create user failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create account")
		return
	}

	if h.keys != nil {
		if pubKey, keyErr := tokens.GeneratePublicKey(); keyErr == nil {
			starterKey := &store.AccessKey{
				UserID:         user.ID,
				Label:          "Default Form",
				PublicKey:      pubKey,
				RecipientEmail: user.Email,
				AllowedDomains: []string{},
				MonthlyLimit:   250,
				AIEnabled:      false,
			}
			if err := h.keys.CreateKey(r.Context(), starterKey); err != nil {
				h.logger.Warn("failed to create starter access key on register", "user_id", user.ID, "error", err)
			}
		}
	}

	notice := "Account created. Check your inbox to verify your email address before form submissions go live."
	if err := h.sendVerificationEmail(r, user.Email, verifyToken); err != nil {
		h.logger.Error("failed to send verification email on register", "user_id", user.ID, "error", err)
		notice = "Account created, but we couldn't send the verification email. Check Backend/.env mail settings, then resend it from Account."
	}

	jwtToken, err := h.setSessionCookie(w, user)
	if err != nil {
		h.logger.Error("sign session jwt failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "account created, please log in")
		return
	}

	_ = utils.WriteJSON(w, http.StatusCreated, utils.Envelope{
		"success": true,
		"user":    user,
		"token":   jwtToken,
		"message": notice,
	})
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

	user, err := h.users.GetUserByEmail(r.Context(), email)
	if err != nil {
		if !errors.Is(err, store.ErrNotFound) {
			h.logger.Error("lookup user failed", "error", err)
			utils.WriteJSONError(w, http.StatusInternalServerError, "failed to start session")
			return
		}
		_ = bcrypt.CompareHashAndPassword(dummyPasswordHash, []byte(req.Password))
		utils.WriteJSONError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		utils.WriteJSONError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}

	jwtToken, err := h.setSessionCookie(w, user)
	if err != nil {
		h.logger.Error("sign session jwt failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to start session")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"user":    user,
		"token":   jwtToken,
	})
}

func (h *AuthHandler) HandleLogout(w http.ResponseWriter, _ *http.Request) {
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
		if len(name) > 100 {
			name = name[:100]
		}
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
		subs, err = h.submissions.ListSubmissions(r.Context(), userID, "all", "", 200)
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
		utils.WriteSubmissionError(w, r, http.StatusBadRequest, "Missing verification token.")
		return
	}

	user, err := h.users.VerifyEmailByToken(r.Context(), token)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteSubmissionError(w, r, http.StatusBadRequest, "Verification link is invalid or has already been used.")
			return
		}
		h.logger.Error("verify email failed", "error", err)
		utils.WriteSubmissionError(w, r, http.StatusInternalServerError, "Could not verify email address.")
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
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:48px;"><h1>Email Verified</h1><p>Your Mailey account is now verified and ready to receive form submissions.</p></body></html>`))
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
			"message": "Email is already verified.",
		})
		return
	}

	verifyToken, err := tokens.GenerateRandomHex(32)
	if err != nil {
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to generate verification token")
		return
	}
	if err := h.users.UpdateVerificationToken(r.Context(), user.ID, verifyToken); err != nil {
		h.logger.Error("update verification token failed", "user_id", user.ID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to refresh verification token")
		return
	}

	if err := h.sendVerificationEmail(r, user.Email, verifyToken); err != nil {
		h.logger.Error("resend verification email failed", "user_id", user.ID, "error", err)
		utils.WriteJSONError(w, http.StatusBadGateway, "Couldn't send the verification email. Check that MAIL_FROM uses a verified domain in Resend and that RESEND_API_KEY is valid.")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"message": "Verification email sent.",
	})
}

func (h *AuthHandler) sendVerificationEmail(r *http.Request, recipient, verifyToken string) error {
	verifyURL := fmt.Sprintf("%s/api/v1/auth/verify?token=%s", h.apiBaseURL, url.QueryEscape(verifyToken))
	htmlBody, textBody, err := mailer.RenderVerificationEmail(verifyURL)
	if err != nil {
		return err
	}
	return h.mailer.Send(r.Context(), mailer.EmailMessage{
		To:      recipient,
		Subject: "Verify your Mailey email address",
		HTML:    htmlBody,
		Text:    textBody,
	})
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
