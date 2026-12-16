package api

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/ai"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/mailer"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

type KeyHandler struct {
	keys        store.KeyStore
	users       store.UserStore
	submissions store.SubmissionStore
	leads       store.LeadStore
	mailer      mailer.MailProvider
	classifier  ai.Classifier
	logger      *slog.Logger
}

func NewKeyHandler(
	keys store.KeyStore,
	users store.UserStore,
	submissions store.SubmissionStore,
	leads store.LeadStore,
	mailProvider mailer.MailProvider,
	classifier ai.Classifier,
	logger *slog.Logger,
) *KeyHandler {
	if classifier == nil {
		classifier = ai.NoopClassifier{}
	}
	return &KeyHandler{
		keys:        keys,
		users:       users,
		submissions: submissions,
		leads:       leads,
		mailer:      mailProvider,
		classifier:  classifier,
		logger:      logger,
	}
}

type createKeyRequest struct {
	Label          string   `json:"label"`
	AllowedDomains []string `json:"allowed_domains"`
	AIEnabled      bool     `json:"ai_enabled"`
	AutoTrackLeads bool     `json:"auto_track_leads"`
}

type updateKeyRequest struct {
	Label          *string   `json:"label"`
	AllowedDomains *[]string `json:"allowed_domains"`
	AIEnabled      *bool     `json:"ai_enabled"`
	AutoTrackLeads *bool     `json:"auto_track_leads"`
	IsActive       *bool     `json:"is_active"`
}

func (h *KeyHandler) HandleListKeys(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	keys, err := h.keys.ListKeysByUser(r.Context(), userID)
	if err != nil {
		h.logger.Error("list keys failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load access keys")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"keys":    keys,
	})
}

func (h *KeyHandler) HandleCreateKey(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())

	var req createKeyRequest
	if err := utils.ReadJSON(w, r, &req, 32*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}

	label := strings.TrimSpace(req.Label)
	if label == "" || len(label) > 100 {
		utils.WriteJSONError(w, http.StatusBadRequest, "label is required (1-100 characters)")
		return
	}

	user, err := h.users.GetUserByID(r.Context(), userID)
	if err != nil {
		utils.WriteJSONError(w, http.StatusUnauthorized, "user not found")
		return
	}

	publicKey, err := tokens.GeneratePublicKey()
	if err != nil {
		h.logger.Error("generate public key failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to generate access key")
		return
	}

	domains := sanitizeDomains(req.AllowedDomains)

	// On the free tier, recipient_email is locked to the owner's account email
	// to prevent third-party inbox spam.
	key := &store.AccessKey{
		UserID:         user.ID,
		Label:          label,
		PublicKey:      publicKey,
		RecipientEmail: user.Email,
		AllowedDomains: domains,
		MonthlyLimit:   250,
		AIEnabled:      req.AIEnabled,
		AutoTrackLeads: req.AutoTrackLeads,
	}

	if err := h.keys.CreateKey(r.Context(), key); err != nil {
		h.logger.Error("create access key failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create access key")
		return
	}

	_ = utils.WriteJSON(w, http.StatusCreated, utils.Envelope{
		"success": true,
		"key":     key,
	})
}

func (h *KeyHandler) HandleUpdateKey(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	keyID := strings.TrimSpace(r.PathValue("id"))
	if keyID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing key id")
		return
	}

	var req updateKeyRequest
	if err := utils.ReadJSON(w, r, &req, 32*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}

	var update store.KeyUpdate
	if req.Label != nil {
		trimmed := strings.TrimSpace(*req.Label)
		if trimmed == "" || len(trimmed) > 100 {
			utils.WriteJSONError(w, http.StatusBadRequest, "label must be 1-100 characters")
			return
		}
		update.Label = &trimmed
	}
	if req.AllowedDomains != nil {
		cleaned := sanitizeDomains(*req.AllowedDomains)
		update.AllowedDomains = &cleaned
	}
	if req.AIEnabled != nil {
		update.AIEnabled = req.AIEnabled
	}
	if req.AutoTrackLeads != nil {
		update.AutoTrackLeads = req.AutoTrackLeads
	}
	if req.IsActive != nil {
		update.IsActive = req.IsActive
	}

	updated, err := h.keys.UpdateKey(r.Context(), userID, keyID, update)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "access key not found")
			return
		}
		h.logger.Error("update access key failed", "user_id", userID, "key_id", keyID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update access key")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"key":     updated,
	})
}

func (h *KeyHandler) HandleDeleteKey(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	keyID := strings.TrimSpace(r.PathValue("id"))
	if keyID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing key id")
		return
	}

	if err := h.keys.DeleteKey(r.Context(), userID, keyID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "access key not found")
			return
		}
		h.logger.Error("delete access key failed", "user_id", userID, "key_id", keyID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to delete access key")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
	})
}

func (h *KeyHandler) HandleRotateKey(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	keyID := strings.TrimSpace(r.PathValue("id"))
	if keyID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing key id")
		return
	}

	newPubKey, err := tokens.GeneratePublicKey()
	if err != nil {
		h.logger.Error("generate public key for rotation failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to rotate access key")
		return
	}

	updated, err := h.keys.RotatePublicKey(r.Context(), userID, keyID, newPubKey)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "access key not found")
			return
		}
		h.logger.Error("rotate access key failed", "user_id", userID, "key_id", keyID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to rotate access key")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"key":     updated,
	})
}

type testKeySubmissionRequest struct {
	Subject  string `json:"subject"`
	Name     string `json:"name"`
	Email    string `json:"email"`
	Message  string `json:"message"`
	Honeypot string `json:"_gotcha"`
}

// HandleTestKey allows the authenticated owner to send a live test submission to their own key
// from the dashboard without tripping Origin/Referer allowed_domains locks.
func (h *KeyHandler) HandleTestKey(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	keyID := strings.TrimSpace(r.PathValue("id"))
	if keyID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing key id")
		return
	}

	var req testKeySubmissionRequest
	if r.ContentLength != 0 {
		if err := utils.ReadJSON(w, r, &req, 32*1024); err != nil {
			utils.WriteJSONError(w, http.StatusBadRequest, "invalid test payload")
			return
		}
	}

	user, err := h.users.GetUserByID(r.Context(), userID)
	if err != nil {
		utils.WriteJSONError(w, http.StatusUnauthorized, "user not found")
		return
	}
	if !user.EmailVerified {
		utils.WriteJSONError(w, http.StatusForbidden, "Verify your email address before sending a live test.")
		return
	}

	key, err := h.keys.GetKeyByID(r.Context(), userID, keyID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "access key not found")
			return
		}
		h.logger.Error("load key for test failed", "user_id", userID, "key_id", keyID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "could not load access key")
		return
	}

	if !key.IsActive {
		utils.WriteJSONError(w, http.StatusForbidden, "This form is paused. Resume it before sending a test.")
		return
	}

	// Simulate honeypot silently succeeding without burning quota or sending email.
	if strings.TrimSpace(req.Honeypot) != "" {
		_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
			"success":            true,
			"honeypot_triggered": true,
			"message":            "Honeypot triggered — submission silently dropped without using quota.",
			"key":                key,
		})
		return
	}

	// Lazy 30-day reset & quota check
	if time.Since(key.LastResetAt) >= 30*24*time.Hour {
		reset, err := h.keys.ResetQuotaIfExpired(r.Context(), key.ID)
		if err != nil {
			h.logger.Error("reset expired quota failed", "key_id", key.ID, "error", err)
			utils.WriteJSONError(w, http.StatusInternalServerError, "could not process test submission")
			return
		}
		if reset {
			key.MonthlyCount = 0
			key.LastResetAt = time.Now().UTC()
		}
	}
	if key.MonthlyCount >= key.MonthlyLimit {
		utils.WriteJSONError(w, http.StatusTooManyRequests, "Monthly submission quota reached for this form.")
		return
	}

	subject := sanitizeSingleLine(strings.TrimSpace(req.Subject))
	if subject == "" {
		subject = "Test submission from " + key.Label
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		name = "Mailey Test"
	}
	message := strings.TrimSpace(req.Message)
	if message == "" {
		message = "This is a live test submission triggered from your Mailey dashboard."
	}

	var replyTo string
	if rawEmail := strings.TrimSpace(req.Email); rawEmail != "" {
		normalized, err := utils.NormalizeEmail(rawEmail)
		if err != nil {
			utils.WriteJSONError(w, http.StatusBadRequest, "invalid visitor email address")
			return
		}
		replyTo = normalized
	} else {
		replyTo = "test@mailey.dev"
	}

	fields := []mailer.FormField{
		{Name: "email", Value: replyTo},
		{Name: "message", Value: message},
		{Name: "name", Value: name},
	}

	var intentBadge, replyDraft string
	if key.AIEnabled {
		aiFields := make([]ai.Field, len(fields))
		for i, f := range fields {
			aiFields[i] = ai.Field{Name: f.Name, Value: f.Value}
		}
		classification, aiErr := h.classifier.Classify(r.Context(), subject, aiFields)
		if aiErr != nil {
			h.logger.Warn("ai triage failed on test submission; falling back", "key_id", key.ID, "error", aiErr)
		} else {
			if classification.IsSpam {
				_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
					"success":         true,
					"ai_spam_dropped": true,
					"message":         "AI triage classified this test as spam and dropped it without burning quota.",
					"key":             key,
				})
				return
			}
			if classification.IntentTag != "" {
				intentBadge = classification.IntentTag
				subject = fmt.Sprintf("[%s] %s", classification.IntentTag, subject)
			}
			replyDraft = classification.ReplyDraft
		}
	}

	htmlBody, textBody, err := mailer.RenderSubmissionEmail(mailer.SubmissionTemplateData{
		FormLabel:   key.Label,
		Subject:     subject,
		Fields:      fields,
		ReplyTo:     replyTo,
		ReplyDraft:  replyDraft,
		SourceHost:  "dashboard-test",
		IntentBadge: intentBadge,
	})
	if err != nil {
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to render test email")
		return
	}

	committed, err := h.keys.IncrementQuota(r.Context(), key.ID)
	if err != nil {
		utils.WriteJSONError(w, http.StatusInternalServerError, "could not commit quota")
		return
	}
	if !committed {
		utils.WriteJSONError(w, http.StatusTooManyRequests, "Monthly submission quota reached for this form.")
		return
	}

	if err := h.mailer.Send(r.Context(), mailer.EmailMessage{
		To:      key.RecipientEmail,
		ReplyTo: replyTo,
		Subject: subject,
		HTML:    htmlBody,
		Text:    textBody,
	}); err != nil {
		h.logger.Error("test mail dispatch failed; rolling back quota", "key_id", key.ID, "error", err)
		rbCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		_ = h.keys.DecrementQuota(rbCtx, key.ID)
		cancel()
		utils.WriteJSONError(w, http.StatusBadGateway, "Unable to deliver test email right now.")
		return
	}

	key.MonthlyCount++

	var savedSub *store.Submission
	if h.submissions != nil {
		sub := &store.Submission{
			AccessKeyID:  key.ID,
			FormLabel:    key.Label,
			UserID:       key.UserID,
			Subject:      subject,
			SenderEmail:  replyTo,
			Fields:       map[string]string{"name": name, "email": replyTo, "message": message},
			IsSpam:       false,
			IsRead:       false,
			AIIntentTag:  intentBadge,
			AIReplyDraft: replyDraft,
			SourceHost:   "dashboard-test",
		}
		if err := h.submissions.CreateSubmission(r.Context(), sub); err != nil {
			h.logger.Warn("failed to store test submission", "key_id", key.ID, "error", err)
		} else {
			savedSub = sub
			if key.AutoTrackLeads && h.leads != nil {
				subID := sub.ID
				_ = h.leads.CreateLead(r.Context(), &store.Lead{
					UserID:       key.UserID,
					AccessKeyID:  key.ID,
					SubmissionID: &subID,
					Name:         name,
					Email:        replyTo,
					Subject:      subject,
					Message:      message,
					Stage:        "new",
				})
			}
		}
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":       true,
		"message":       fmt.Sprintf("Test submission delivered to %s.", key.RecipientEmail),
		"ai_intent_tag": intentBadge,
		"key":           key,
		"submission":    savedSub,
	})
}

func sanitizeDomains(raw []string) []string {
	seen := make(map[string]struct{}, len(raw))
	out := make([]string, 0, len(raw))
	for _, entry := range raw {
		d := strings.ToLower(strings.TrimSpace(entry))
		if d == "" {
			continue
		}
		if strings.HasPrefix(d, "*.") {
			host := utils.ExtractHostname(d[2:])
			if host == "" {
				continue
			}
			d = "*." + host
		} else {
			host := utils.ExtractHostname(d)
			if host == "" {
				continue
			}
			d = host
		}
		if _, dup := seen[d]; dup {
			continue
		}
		seen[d] = struct{}{}
		out = append(out, d)
	}
	return out
}
