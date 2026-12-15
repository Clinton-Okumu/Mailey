package api

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

type KeyHandler struct {
	keys   store.KeyStore
	users  store.UserStore
	logger *slog.Logger
}

func NewKeyHandler(keys store.KeyStore, users store.UserStore, logger *slog.Logger) *KeyHandler {
	return &KeyHandler{
		keys:   keys,
		users:  users,
		logger: logger,
	}
}

type createKeyRequest struct {
	Label          string   `json:"label"`
	AllowedDomains []string `json:"allowed_domains"`
	AIEnabled      bool     `json:"ai_enabled"`
}

type updateKeyRequest struct {
	Label          *string   `json:"label"`
	AllowedDomains *[]string `json:"allowed_domains"`
	AIEnabled      *bool     `json:"ai_enabled"`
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
