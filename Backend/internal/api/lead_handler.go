package api

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

var validLeadStages = map[string]struct{}{
	"new":       {},
	"contacted": {},
	"qualified": {},
	"won":       {},
	"lost":      {},
}

type LeadHandler struct {
	leads  store.LeadStore
	logger *slog.Logger
}

func NewLeadHandler(leads store.LeadStore, logger *slog.Logger) *LeadHandler {
	return &LeadHandler{
		leads:  leads,
		logger: logger,
	}
}

func (h *LeadHandler) HandleListLeads(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	stage := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("stage")))
	filter := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("filter")))
	emailQuery := strings.TrimSpace(r.URL.Query().Get("email"))

	list, err := h.leads.ListLeads(r.Context(), userID, stage, filter, emailQuery)
	if err != nil {
		h.logger.Error("list leads failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load leads")
		return
	}

	counts, err := h.leads.CountLeads(r.Context(), userID)
	if err != nil {
		h.logger.Error("count leads failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to count leads")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"leads":   list,
		"counts":  counts,
	})
}

func (h *LeadHandler) HandleListUntracked(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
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
	if limit > 50 {
		limit = 50
	}
	offset := 0
	if raw := strings.TrimSpace(r.URL.Query().Get("offset")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			offset = parsed
		}
	}

	list, total, err := h.leads.ListUntrackedSubmissions(r.Context(), userID, keyID, limit, offset)
	if err != nil {
		h.logger.Error("list untracked submissions failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load untracked enquiries")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":     true,
		"submissions": list,
		"total":       total,
		"limit":       limit,
		"offset":      offset,
		"has_more":    offset+len(list) < total,
	})
}

type trackSubmissionRequest struct {
	SubmissionID string `json:"submission_id"`
}

func (h *LeadHandler) HandleTrackFromSubmission(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	var req trackSubmissionRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}
	subID := strings.TrimSpace(req.SubmissionID)
	if subID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "submission_id is required")
		return
	}

	lead, err := h.leads.CreateLeadFromSubmission(r.Context(), userID, subID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "submission not found")
			return
		}
		h.logger.Error("create lead from submission failed", "user_id", userID, "submission_id", subID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to track lead")
		return
	}

	_ = utils.WriteJSON(w, http.StatusCreated, utils.Envelope{
		"success": true,
		"lead":    lead,
	})
}

type updateLeadRequest struct {
	Stage        *string `json:"stage"`
	Notes        *string `json:"notes"`
	NextFollowUp *string `json:"next_follow_up"`
}

func (h *LeadHandler) HandleUpdateLead(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing lead id")
		return
	}

	var req updateLeadRequest
	if err := utils.ReadJSON(w, r, &req, 32*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}

	var update store.LeadUpdate
	if req.Stage != nil {
		s := strings.ToLower(strings.TrimSpace(*req.Stage))
		if _, ok := validLeadStages[s]; !ok {
			utils.WriteJSONError(w, http.StatusBadRequest, "invalid lead stage")
			return
		}
		update.Stage = &s
	}
	if req.Notes != nil {
		n := strings.TrimSpace(*req.Notes)
		if len(n) > 4000 {
			n = n[:4000]
		}
		update.Notes = &n
	}
	if req.NextFollowUp != nil {
		raw := strings.TrimSpace(*req.NextFollowUp)
		if raw == "" {
			update.ClearNextFollowUp = true
		} else {
			parsed, err := time.Parse(time.RFC3339, raw)
			if err != nil {
				// Also accept YYYY-MM-DD from HTML date inputs
				parsed, err = time.Parse("2006-01-02", raw)
				if err != nil {
					utils.WriteJSONError(w, http.StatusBadRequest, "next_follow_up must be RFC3339 or YYYY-MM-DD")
					return
				}
			}
			update.NextFollowUp = &parsed
		}
	}

	updated, err := h.leads.UpdateLead(r.Context(), userID, id, update)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "lead not found")
			return
		}
		h.logger.Error("update lead failed", "user_id", userID, "id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update lead")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"lead":    updated,
	})
}

func (h *LeadHandler) HandleDeleteLead(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing lead id")
		return
	}

	if err := h.leads.DeleteLead(r.Context(), userID, id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "lead not found")
			return
		}
		h.logger.Error("delete lead failed", "user_id", userID, "id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to delete lead")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
	})
}
