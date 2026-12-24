package api

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

// APITokenHandler manages personal API tokens (used by MCP clients).
// The plaintext token is returned only once, at creation time; only its
// SHA-256 hash is stored.
type APITokenHandler struct {
	tokens store.APITokenStore
	logger *slog.Logger
}

func NewAPITokenHandler(tokens store.APITokenStore, logger *slog.Logger) *APITokenHandler {
	return &APITokenHandler{tokens: tokens, logger: logger}
}

type createAPITokenRequest struct {
	Name          string `json:"name"`
	Scope         string `json:"scope"`
	ExpiresInDays *int   `json:"expires_in_days"`
}

func (h *APITokenHandler) HandleListAPITokens(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	list, err := h.tokens.ListAPITokens(r.Context(), userID)
	if err != nil {
		h.logger.Error("list api tokens failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to list API tokens")
		return
	}
	if list == nil {
		list = []*store.APIToken{}
	}
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":    true,
		"api_tokens": list,
	})
}

func (h *APITokenHandler) HandleCreateAPIToken(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())

	var req createAPITokenRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}

	name := strings.TrimSpace(req.Name)
	if name == "" || len(name) > 100 {
		utils.WriteJSONError(w, http.StatusBadRequest, "name is required (1-100 characters)")
		return
	}

	scope := strings.ToLower(strings.TrimSpace(req.Scope))
	if scope == "" {
		scope = store.APITokenScopeRead
	}
	if !store.ValidAPITokenScope(scope) {
		utils.WriteJSONError(w, http.StatusBadRequest, "scope must be read, write, or manage")
		return
	}

	var expiresAt *time.Time
	if req.ExpiresInDays != nil && *req.ExpiresInDays > 0 {
		if *req.ExpiresInDays > 365 {
			utils.WriteJSONError(w, http.StatusBadRequest, "expires_in_days must be at most 365")
			return
		}
		exp := time.Now().UTC().Add(time.Duration(*req.ExpiresInDays) * 24 * time.Hour)
		expiresAt = &exp
	}

	plain, hash, prefix, err := tokens.GenerateAPIToken()
	if err != nil {
		h.logger.Error("generate api token failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create API token")
		return
	}

	tok := &store.APIToken{
		UserID:      userID,
		Name:        name,
		TokenHash:   hash,
		TokenPrefix: prefix,
		Scope:       scope,
		ExpiresAt:   expiresAt,
	}
	if err := h.tokens.CreateAPIToken(r.Context(), tok); err != nil {
		h.logger.Error("create api token failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create API token")
		return
	}

	_ = utils.WriteJSON(w, http.StatusCreated, utils.Envelope{
		"success":   true,
		"api_token": tok,
		"token":     plain,
		"message":   "Copy this token now — it will not be shown again.",
	})
}

func (h *APITokenHandler) HandleRevokeAPIToken(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing token id")
		return
	}

	if err := h.tokens.RevokeAPIToken(r.Context(), userID, id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "API token not found")
			return
		}
		h.logger.Error("revoke api token failed", "user_id", userID, "id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to revoke API token")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
	})
}
