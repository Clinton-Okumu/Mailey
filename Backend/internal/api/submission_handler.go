package api

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

type SubmissionHandler struct {
	submissions store.SubmissionStore
	logger      *slog.Logger
}

func NewSubmissionHandler(submissions store.SubmissionStore, logger *slog.Logger) *SubmissionHandler {
	return &SubmissionHandler{
		submissions: submissions,
		logger:      logger,
	}
}

func (h *SubmissionHandler) HandleListSubmissions(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())

	status := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("status")))
	switch status {
	case "inbox", "spam", "all":
	default:
		status = "inbox"
	}

	keyID := strings.TrimSpace(r.URL.Query().Get("key_id"))
	if keyID == "all" {
		keyID = ""
	}

	limit := 20
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			limit = parsed
		}
	}
	if limit > 100 {
		limit = 100
	}
	offset := 0
	if raw := strings.TrimSpace(r.URL.Query().Get("offset")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			offset = parsed
		}
	}

	list, err := h.submissions.ListSubmissions(r.Context(), userID, status, keyID, limit, offset)
	if err != nil {
		h.logger.Error("list submissions failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load submissions")
		return
	}

	counts, err := h.submissions.CountSubmissions(r.Context(), userID, keyID)
	if err != nil {
		h.logger.Error("count submissions failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to count submissions")
		return
	}

	total := counts.All
	switch status {
	case "inbox":
		total = counts.Inbox
	case "spam":
		total = counts.Spam
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":     true,
		"submissions": list,
		"counts":      counts,
		"total":       total,
		"limit":       limit,
		"offset":      offset,
		"has_more":    offset+len(list) < total,
	})
}

type updateSubmissionRequest struct {
	IsRead *bool `json:"is_read"`
	IsSpam *bool `json:"is_spam"`
}

func (h *SubmissionHandler) HandleUpdateSubmission(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing submission id")
		return
	}

	var req updateSubmissionRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}

	updated, err := h.submissions.UpdateSubmission(r.Context(), userID, id, store.SubmissionUpdate{
		IsRead: req.IsRead,
		IsSpam: req.IsSpam,
	})
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "submission not found")
			return
		}
		h.logger.Error("update submission failed", "user_id", userID, "id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update submission")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":    true,
		"submission": updated,
	})
}

func (h *SubmissionHandler) HandleDeleteSubmission(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing submission id")
		return
	}

	if err := h.submissions.DeleteSubmission(r.Context(), userID, id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "submission not found")
			return
		}
		h.logger.Error("delete submission failed", "user_id", userID, "id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to delete submission")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
	})
}
