package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/mailer"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
	"golang.org/x/crypto/bcrypt"
)

// AdminHandler serves the staff-only API mounted under /api/v1/admin.
// Every route is wrapped in RequireAuth + RequireAdmin by the router.
type AdminHandler struct {
	users       store.UserStore
	stats       *store.AdminStore
	keys        store.KeyStore
	submissions store.SubmissionStore
	leads       store.LeadStore
	mail        mailer.MailProvider
	logger      *slog.Logger
}

func NewAdminHandler(
	users store.UserStore,
	stats *store.AdminStore,
	keys store.KeyStore,
	submissions store.SubmissionStore,
	leads store.LeadStore,
	mail mailer.MailProvider,
	logger *slog.Logger,
) *AdminHandler {
	return &AdminHandler{
		users:       users,
		stats:       stats,
		keys:        keys,
		submissions: submissions,
		leads:       leads,
		mail:        mail,
		logger:      logger,
	}
}

// HandleOverview returns database health plus workspace-wide totals for the
// admin overview dashboard. If the database is unavailable it responds 503 so
// the client can show backend up / database down.
func (h *AdminHandler) HandleOverview(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if err := h.stats.Ping(ctx); err != nil {
		h.logger.Warn("admin overview: database ping failed", "error", err)
		_ = utils.WriteJSON(w, http.StatusServiceUnavailable, utils.Envelope{
			"success": false,
			"error":   "database unavailable",
			"health":  map[string]string{"backend": "ok", "database": "unavailable"},
		})
		return
	}

	totals, err := h.stats.Totals(ctx)
	if err != nil {
		h.logger.Error("admin overview: totals query failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load overview")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"health":  map[string]string{"backend": "ok", "database": "ok"},
		"totals":  totals,
	})
}

// HandleMe returns the signed-in admin. The admin frontend uses it to confirm
// the server-side guard accepts the session before rendering the console.
func (h *AdminHandler) HandleMe(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	user, err := h.users.GetUserByID(r.Context(), userID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusUnauthorized, "user not found")
			return
		}
		h.logger.Error("admin me: get user failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load profile")
		return
	}
	if !user.IsAdmin {
		utils.WriteJSONError(w, http.StatusForbidden, "admin access required")
		return
	}
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"admin":   user,
	})
}

// HandleListUsers returns a paginated list of users with per-user counts.
func (h *AdminHandler) HandleListUsers(w http.ResponseWriter, r *http.Request) {
	limit := 20
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= 100 {
			limit = parsed
		}
	}
	offset := 0
	if raw := strings.TrimSpace(r.URL.Query().Get("offset")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			offset = parsed
		}
	}
	query := r.URL.Query().Get("q")

	page, err := h.stats.ListUsers(r.Context(), query, limit, offset)
	if err != nil {
		h.logger.Error("admin list users failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load users")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"users":   page.Users,
		"total":   page.Total,
		"limit":   limit,
		"offset":  offset,
	})
}

type setUserSuspensionRequest struct {
	Suspended *bool `json:"suspended"`
}

// HandleSetUserSuspension stops or restores a client's access to Mailey.
func (h *AdminHandler) HandleSetUserSuspension(w http.ResponseWriter, r *http.Request) {
	userID := strings.TrimSpace(r.PathValue("id"))
	if userID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing user id")
		return
	}
	if userID == middleware.GetUserID(r.Context()) {
		utils.WriteJSONError(w, http.StatusBadRequest, "you cannot stop your own admin account")
		return
	}
	var req setUserSuspensionRequest
	if err := utils.ReadJSON(w, r, &req, 8*1024); err != nil || req.Suspended == nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "suspended must be true or false")
		return
	}
	if err := h.stats.SetUserSuspended(r.Context(), userID, *req.Suspended); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "user not found")
			return
		}
		h.logger.Error("admin suspend user failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update user access")
		return
	}
	h.logger.Info("admin updated user access", "actor_id", middleware.GetUserID(r.Context()), "user_id", userID, "suspended", *req.Suspended)
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":   true,
		"suspended": *req.Suspended,
	})
}

// HandleDeleteUser permanently deletes the user and, through FK cascades, all
// of their forms, submissions, leads, and API tokens.
func (h *AdminHandler) HandleDeleteUser(w http.ResponseWriter, r *http.Request) {
	userID := strings.TrimSpace(r.PathValue("id"))
	if userID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing user id")
		return
	}
	if userID == middleware.GetUserID(r.Context()) {
		utils.WriteJSONError(w, http.StatusBadRequest, "you cannot delete your own admin account")
		return
	}
	if err := h.users.DeleteUser(r.Context(), userID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "user not found")
			return
		}
		h.logger.Error("admin delete user failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to delete user")
		return
	}
	h.logger.Info("admin deleted user", "actor_id", middleware.GetUserID(r.Context()), "user_id", userID)
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{"success": true})
}

type userDataExport struct {
	ExportedAt  time.Time           `json:"exported_at"`
	User        *store.User         `json:"user"`
	Forms       []*store.AccessKey  `json:"forms"`
	Submissions []*store.Submission `json:"submissions"`
	Leads       []*store.Lead       `json:"leads"`
}

// HandleMigrateUser emails the user a full JSON copy of the data Mailey holds
// for them (profile, forms, submissions, leads), attached to their address.
func (h *AdminHandler) HandleMigrateUser(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	userID := strings.TrimSpace(r.PathValue("id"))
	if userID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing user id")
		return
	}

	user, err := h.users.GetUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "user not found")
			return
		}
		h.logger.Error("admin migrate: get user failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load user")
		return
	}

	keys, err := h.keys.ListKeysByUser(ctx, userID)
	if err != nil {
		h.logger.Error("admin migrate: list keys failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load user data")
		return
	}
	leads, err := h.leads.ListLeads(ctx, userID, "all", "all", "")
	if err != nil {
		h.logger.Error("admin migrate: list leads failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load user data")
		return
	}

	const batch = 200
	submissions := make([]*store.Submission, 0)
	for offset := 0; ; offset += batch {
		chunk, err := h.submissions.ListSubmissions(ctx, userID, "all", "", batch, offset)
		if err != nil {
			h.logger.Error("admin migrate: list submissions failed", "user_id", userID, "error", err)
			utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load user data")
			return
		}
		submissions = append(submissions, chunk...)
		if len(chunk) < batch {
			break
		}
	}

	if h.mail == nil {
		utils.WriteJSONError(w, http.StatusServiceUnavailable, "email delivery is not configured")
		return
	}

	payload := userDataExport{
		ExportedAt:  time.Now().UTC(),
		User:        user,
		Forms:       keys,
		Submissions: submissions,
		Leads:       leads,
	}
	data, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		h.logger.Error("admin migrate: marshal export failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to prepare export")
		return
	}

	filename := fmt.Sprintf("mailey-export-%s.json", time.Now().UTC().Format("2006-01-02"))
	name := strings.TrimSpace(user.FullName)
	if name == "" {
		name = user.Email
	}
	htmlBody, textBody, err := mailer.RenderDataExportEmail(name, len(keys), len(submissions), len(leads))
	if err != nil {
		h.logger.Error("admin migrate: render export email failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to prepare export email")
		return
	}

	if err := h.mail.Send(ctx, mailer.EmailMessage{
		To:           user.Email,
		Subject:      "Your Mailey data export",
		HTML:         htmlBody,
		Text:         textBody,
		InlineImages: []mailer.InlineImage{mailer.LogoInlineImage()},
		Attachments: []mailer.Attachment{{
			Filename:    filename,
			ContentType: "application/json",
			Content:     data,
		}},
	}); err != nil {
		h.logger.Error("admin migrate: send export email failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusBadGateway, "failed to send data export email")
		return
	}

	h.logger.Info("admin sent user data export", "actor_id", middleware.GetUserID(ctx), "user_id", userID, "forms", len(keys), "submissions", len(submissions), "leads", len(leads))
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"message": fmt.Sprintf("Data export sent to %s.", user.Email),
		"counts": utils.Envelope{
			"forms":       len(keys),
			"submissions": len(submissions),
			"leads":       len(leads),
		},
	})
}

// HandleListUsage returns paginated per-user usage totals.
func (h *AdminHandler) HandleListUsage(w http.ResponseWriter, r *http.Request) {
	limit := 20
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= 100 {
			limit = parsed
		}
	}
	offset := 0
	if raw := strings.TrimSpace(r.URL.Query().Get("offset")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			offset = parsed
		}
	}
	query := r.URL.Query().Get("q")

	page, err := h.stats.ListUsage(r.Context(), query, limit, offset)
	if err != nil {
		h.logger.Error("admin list usage failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load usage")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"users":   page.Users,
		"total":   page.Total,
		"limit":   limit,
		"offset":  offset,
	})
}

// HandleGetUserUsage returns one user's daily submission series for a month
// and, when ?day= is set, an hourly breakdown for that day.
func (h *AdminHandler) HandleGetUserUsage(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	userID := strings.TrimSpace(r.PathValue("id"))
	if userID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing user id")
		return
	}
	user, err := h.users.GetUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "user not found")
			return
		}
		h.logger.Error("admin user usage: get user failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load user")
		return
	}

	now := time.Now().UTC()
	year := now.Year()
	month := int(now.Month())
	var day *int

	q := r.URL.Query()
	if raw := strings.TrimSpace(q.Get("year")); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 2000 || parsed > 2100 {
			utils.WriteJSONError(w, http.StatusBadRequest, "invalid year")
			return
		}
		year = parsed
	}
	if raw := strings.TrimSpace(q.Get("month")); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 12 {
			utils.WriteJSONError(w, http.StatusBadRequest, "invalid month")
			return
		}
		month = parsed
	}
	lastDay := time.Date(year, time.Month(month)+1, 0, 0, 0, 0, 0, time.UTC).Day()
	if raw := strings.TrimSpace(q.Get("day")); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > lastDay {
			utils.WriteJSONError(w, http.StatusBadRequest, "invalid day")
			return
		}
		day = &parsed
	}

	detail, err := h.stats.UserUsage(ctx, userID, year, month, day)
	if err != nil {
		h.logger.Error("admin user usage query failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load usage")
		return
	}

	resp := utils.Envelope{
		"success": true,
		"user": map[string]any{
			"id":           user.ID,
			"email":        user.Email,
			"full_name":    user.FullName,
			"plan":         user.Plan,
			"is_suspended": user.IsSuspended,
		},
		"year":          year,
		"month":         month,
		"day":           day,
		"years":         detail.Years,
		"daily":         detail.Daily,
		"monthly_total": detail.MonthlyTotal,
	}
	if day != nil {
		resp["hourly"] = detail.Hourly
	}
	_ = utils.WriteJSON(w, http.StatusOK, resp)
}

// HandleListAdmins returns paginated staff accounts (is_admin = true).
func (h *AdminHandler) HandleListAdmins(w http.ResponseWriter, r *http.Request) {
	limit := 20
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= 100 {
			limit = parsed
		}
	}
	offset := 0
	if raw := strings.TrimSpace(r.URL.Query().Get("offset")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			offset = parsed
		}
	}
	query := r.URL.Query().Get("q")

	admins, total, err := h.stats.ListAdmins(r.Context(), query, limit, offset)
	if err != nil {
		h.logger.Error("admin list admins failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load admin users")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"admins":  admins,
		"total":   total,
		"limit":   limit,
		"offset":  offset,
	})
}

type createAdminRequest struct {
	Email    string `json:"email"`
	FullName string `json:"full_name"`
	Password string `json:"password"`
}

// HandleCreateAdmin creates a new verified staff account.
func (h *AdminHandler) HandleCreateAdmin(w http.ResponseWriter, r *http.Request) {
	var req createAdminRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}
	email, err := utils.NormalizeEmail(req.Email)
	if err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "Enter a valid email address.")
		return
	}
	fullName := strings.TrimSpace(req.FullName)
	if len(fullName) > 100 {
		utils.WriteJSONError(w, http.StatusBadRequest, "Full name must be 100 characters or fewer.")
		return
	}
	if len(req.Password) < 8 || len(req.Password) > 72 {
		utils.WriteJSONError(w, http.StatusBadRequest, "Password must be between 8 and 72 characters.")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		h.logger.Error("admin create: hash password failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create admin user")
		return
	}

	admin, err := h.stats.CreateAdmin(r.Context(), email, fullName, string(hash))
	if err != nil {
		if errors.Is(err, store.ErrDuplicateEmail) {
			utils.WriteJSONError(w, http.StatusConflict, "An account with this email already exists.")
			return
		}
		h.logger.Error("admin create failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create admin user")
		return
	}
	h.logger.Info("admin created admin account", "actor_id", middleware.GetUserID(r.Context()), "admin_id", admin.ID, "email", admin.Email)
	_ = utils.WriteJSON(w, http.StatusCreated, utils.Envelope{
		"success": true,
		"admin":   admin,
	})
}

type updateAdminRequest struct {
	Email    *string `json:"email"`
	FullName *string `json:"full_name"`
	Password *string `json:"password"`
}

// HandleUpdateAdmin updates a staff account's name, email, or password.
func (h *AdminHandler) HandleUpdateAdmin(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing admin id")
		return
	}
	var req updateAdminRequest
	if err := utils.ReadJSON(w, r, &req, 16*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}
	if req.Email == nil && req.FullName == nil && req.Password == nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "nothing to update")
		return
	}

	existing, err := h.stats.GetAdminByID(r.Context(), id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "admin user not found")
			return
		}
		h.logger.Error("admin update: get admin failed", "admin_id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load admin user")
		return
	}

	update := store.AdminAccountUpdate{
		Email:    existing.Email,
		FullName: existing.FullName,
	}
	if req.Email != nil {
		email, err := utils.NormalizeEmail(*req.Email)
		if err != nil {
			utils.WriteJSONError(w, http.StatusBadRequest, "Enter a valid email address.")
			return
		}
		if email != existing.Email {
			update.Email = email
			update.BumpTokenVersion = true
		}
	}
	if req.FullName != nil {
		name := strings.TrimSpace(*req.FullName)
		if len(name) > 100 {
			utils.WriteJSONError(w, http.StatusBadRequest, "Full name must be 100 characters or fewer.")
			return
		}
		update.FullName = name
	}
	if req.Password != nil && *req.Password != "" {
		if len(*req.Password) < 8 || len(*req.Password) > 72 {
			utils.WriteJSONError(w, http.StatusBadRequest, "Password must be between 8 and 72 characters.")
			return
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(*req.Password), bcrypt.DefaultCost)
		if err != nil {
			h.logger.Error("admin update: hash password failed", "error", err)
			utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update admin user")
			return
		}
		s := string(hash)
		update.PasswordHash = &s
		update.BumpTokenVersion = true
	}

	admin, err := h.stats.UpdateAdmin(r.Context(), id, update)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "admin user not found")
			return
		}
		if errors.Is(err, store.ErrDuplicateEmail) {
			utils.WriteJSONError(w, http.StatusConflict, "An account with this email already exists.")
			return
		}
		h.logger.Error("admin update failed", "admin_id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update admin user")
		return
	}
	h.logger.Info("admin updated admin account", "actor_id", middleware.GetUserID(r.Context()), "admin_id", admin.ID)
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"admin":   admin,
	})
}

// HandleDeleteAdmin removes a staff account. Admins cannot delete themselves.
func (h *AdminHandler) HandleDeleteAdmin(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing admin id")
		return
	}
	if id == middleware.GetUserID(r.Context()) {
		utils.WriteJSONError(w, http.StatusBadRequest, "you cannot delete your own admin account")
		return
	}
	if err := h.stats.DeleteAdmin(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "admin user not found")
			return
		}
		h.logger.Error("admin delete failed", "admin_id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to delete admin user")
		return
	}
	h.logger.Info("admin deleted admin account", "actor_id", middleware.GetUserID(r.Context()), "admin_id", id)
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{"success": true})
}

func validErrorPriority(value string) bool {
	return value == "low" || value == "medium" || value == "high"
}

func validErrorStatus(value string) bool {
	return value == "open" || value == "closed"
}

// HandleListErrors returns paginated tracked bugs, optionally filtered by
// search query, status, and priority.
func (h *AdminHandler) HandleListErrors(w http.ResponseWriter, r *http.Request) {
	limit := 20
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= 100 {
			limit = parsed
		}
	}
	offset := 0
	if raw := strings.TrimSpace(r.URL.Query().Get("offset")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			offset = parsed
		}
	}
	q := r.URL.Query()
	statusFilter := strings.ToLower(strings.TrimSpace(q.Get("status")))
	if statusFilter != "" && !validErrorStatus(statusFilter) {
		utils.WriteJSONError(w, http.StatusBadRequest, "status must be open or closed")
		return
	}
	priorityFilter := strings.ToLower(strings.TrimSpace(q.Get("priority")))
	if priorityFilter != "" && !validErrorPriority(priorityFilter) {
		utils.WriteJSONError(w, http.StatusBadRequest, "priority must be low, medium, or high")
		return
	}

	list, total, err := h.stats.ListErrorReports(r.Context(), q.Get("q"), statusFilter, priorityFilter, limit, offset)
	if err != nil {
		h.logger.Error("admin list errors failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load errors")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"errors":  list,
		"total":   total,
		"limit":   limit,
		"offset":  offset,
	})
}

type createErrorRequest struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	Priority    string `json:"priority"`
	Status      string `json:"status"`
}

// HandleCreateError creates a tracked bug report.
func (h *AdminHandler) HandleCreateError(w http.ResponseWriter, r *http.Request) {
	var req createErrorRequest
	if err := utils.ReadJSON(w, r, &req, 32*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}
	title := strings.TrimSpace(req.Title)
	if title == "" || len(title) > 200 {
		utils.WriteJSONError(w, http.StatusBadRequest, "Title is required and must be 200 characters or fewer.")
		return
	}
	description := strings.TrimSpace(req.Description)
	if len(description) > 4000 {
		utils.WriteJSONError(w, http.StatusBadRequest, "Description must be 4000 characters or fewer.")
		return
	}
	priority := strings.ToLower(strings.TrimSpace(req.Priority))
	if priority == "" {
		priority = "medium"
	}
	if !validErrorPriority(priority) {
		utils.WriteJSONError(w, http.StatusBadRequest, "priority must be low, medium, or high")
		return
	}
	status := strings.ToLower(strings.TrimSpace(req.Status))
	if status == "" {
		status = "open"
	}
	if !validErrorStatus(status) {
		utils.WriteJSONError(w, http.StatusBadRequest, "status must be open or closed")
		return
	}

	report, err := h.stats.CreateErrorReport(r.Context(), title, description, priority, status, middleware.GetUserID(r.Context()))
	if err != nil {
		h.logger.Error("admin create error failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to create error")
		return
	}
	h.logger.Info("admin created error report", "actor_id", middleware.GetUserID(r.Context()), "error_id", report.ID, "priority", report.Priority)
	_ = utils.WriteJSON(w, http.StatusCreated, utils.Envelope{
		"success": true,
		"report":  report,
	})
}

type updateErrorRequest struct {
	Title       *string `json:"title"`
	Description *string `json:"description"`
	Priority    *string `json:"priority"`
	Status      *string `json:"status"`
}

// HandleUpdateError updates any subset of a tracked bug's fields.
func (h *AdminHandler) HandleUpdateError(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing error id")
		return
	}
	var req updateErrorRequest
	if err := utils.ReadJSON(w, r, &req, 32*1024); err != nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "invalid request payload")
		return
	}
	if req.Title == nil && req.Description == nil && req.Priority == nil && req.Status == nil {
		utils.WriteJSONError(w, http.StatusBadRequest, "nothing to update")
		return
	}

	existing, err := h.stats.GetErrorReportByID(r.Context(), id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "error not found")
			return
		}
		h.logger.Error("admin update error: load failed", "error_id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load error")
		return
	}

	update := store.ErrorReportUpdate{
		Title:       existing.Title,
		Description: existing.Description,
		Priority:    existing.Priority,
		Status:      existing.Status,
	}
	if req.Title != nil {
		title := strings.TrimSpace(*req.Title)
		if title == "" || len(title) > 200 {
			utils.WriteJSONError(w, http.StatusBadRequest, "Title is required and must be 200 characters or fewer.")
			return
		}
		update.Title = title
	}
	if req.Description != nil {
		description := strings.TrimSpace(*req.Description)
		if len(description) > 4000 {
			utils.WriteJSONError(w, http.StatusBadRequest, "Description must be 4000 characters or fewer.")
			return
		}
		update.Description = description
	}
	if req.Priority != nil {
		priority := strings.ToLower(strings.TrimSpace(*req.Priority))
		if !validErrorPriority(priority) {
			utils.WriteJSONError(w, http.StatusBadRequest, "priority must be low, medium, or high")
			return
		}
		update.Priority = priority
	}
	if req.Status != nil {
		status := strings.ToLower(strings.TrimSpace(*req.Status))
		if !validErrorStatus(status) {
			utils.WriteJSONError(w, http.StatusBadRequest, "status must be open or closed")
			return
		}
		update.Status = status
	}

	report, err := h.stats.UpdateErrorReport(r.Context(), id, update)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "error not found")
			return
		}
		h.logger.Error("admin update error failed", "error_id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to update error")
		return
	}
	h.logger.Info("admin updated error report", "actor_id", middleware.GetUserID(r.Context()), "error_id", report.ID, "status", report.Status, "priority", report.Priority)
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"report":  report,
	})
}

// HandleDeleteError removes a tracked bug report.
func (h *AdminHandler) HandleDeleteError(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing error id")
		return
	}
	if err := h.stats.DeleteErrorReport(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "error not found")
			return
		}
		h.logger.Error("admin delete error failed", "error_id", id, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to delete error")
		return
	}
	h.logger.Info("admin deleted error report", "actor_id", middleware.GetUserID(r.Context()), "error_id", id)
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{"success": true})
}

// HandleExportErrors returns tracked bugs for AI export: either every error
// (no ids) or a comma-separated batch of ids via ?ids=.
func (h *AdminHandler) HandleExportErrors(w http.ResponseWriter, r *http.Request) {
	var ids []string
	if raw := strings.TrimSpace(r.URL.Query().Get("ids")); raw != "" {
		seen := make(map[string]struct{})
		for _, part := range strings.Split(raw, ",") {
			id := strings.TrimSpace(part)
			if id == "" {
				continue
			}
			if _, dup := seen[id]; dup {
				continue
			}
			seen[id] = struct{}{}
			ids = append(ids, id)
		}
		if len(ids) > 500 {
			utils.WriteJSONError(w, http.StatusBadRequest, "too many ids (max 500)")
			return
		}
	}

	list, err := h.stats.ExportErrorReports(r.Context(), ids)
	if err != nil {
		h.logger.Error("admin export errors failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to export errors")
		return
	}
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success": true,
		"errors":  list,
		"count":   len(list),
	})
}

// Resend free-tier email caps used by the Security page estimates.
const (
	resendMonthlyCap = 3000
	resendDailyCap   = 100
)

// HandleSecurityOverview returns quota usage, Resend caps, spam totals, and a
// 12-month submission series for the admin Security page.
func (h *AdminHandler) HandleSecurityOverview(w http.ResponseWriter, r *http.Request) {
	overview, err := h.stats.SecurityOverview(r.Context())
	if err != nil {
		h.logger.Error("admin security overview failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load security overview")
		return
	}
	resp := utils.Envelope{
		"success":                 true,
		"quota_used":              overview.QuotaUsed,
		"quota_limit":             overview.QuotaLimit,
		"submissions_this_month":  overview.SubmissionsThisMonth,
		"submissions_total":       overview.SubmissionsTotal,
		"spam_blocked_total":      overview.SpamBlockedTotal,
		"spam_blocked_this_month": overview.SpamBlockedThisMonth,
		"monthly":                 overview.Monthly,
		"resend_monthly_cap":      resendMonthlyCap,
		"resend_daily_cap":        resendDailyCap,
	}
	_ = utils.WriteJSON(w, http.StatusOK, resp)
}

// HandleListStorage returns database storage totals and per-user storage rows.
func (h *AdminHandler) HandleListStorage(w http.ResponseWriter, r *http.Request) {
	limit := 20
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= 100 {
			limit = parsed
		}
	}
	offset := 0
	if raw := strings.TrimSpace(r.URL.Query().Get("offset")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			offset = parsed
		}
	}
	query := r.URL.Query().Get("q")

	page, err := h.stats.ListUserStorage(r.Context(), query, limit, offset)
	if err != nil {
		h.logger.Error("admin list storage failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load storage")
		return
	}
	databaseBytes, appBytes, err := h.stats.StorageTotals(r.Context())
	if err != nil {
		h.logger.Error("admin storage totals failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load storage")
		return
	}

	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":           true,
		"users":             page.Users,
		"total":             page.Total,
		"limit":             limit,
		"offset":            offset,
		"database_bytes":    databaseBytes,
		"app_storage_bytes": appBytes,
	})
}

// HandleFreeUserSpace deletes all of a user's stored usage data (submissions
// and leads, all-time) and resets their account-wide monthly quota counter,
// then vacuums both tables to reclaim space.
func (h *AdminHandler) HandleFreeUserSpace(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	userID := strings.TrimSpace(r.PathValue("id"))
	if userID == "" {
		utils.WriteJSONError(w, http.StatusBadRequest, "missing user id")
		return
	}

	deletedSubs, deletedLeads, resetForms, err := h.stats.FreeUserSpace(ctx, userID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteJSONError(w, http.StatusNotFound, "user not found")
			return
		}
		h.logger.Error("admin free user space failed", "user_id", userID, "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to free up space")
		return
	}

	if deletedSubs > 0 || deletedLeads > 0 {
		if err := h.stats.VacuumAfterFreeSpace(ctx); err != nil {
			h.logger.Warn("vacuum after free-up failed", "error", err)
		}
	}
	h.logger.Info("admin freed user space", "actor_id", middleware.GetUserID(ctx),
		"user_id", userID,
		"deleted_submissions", deletedSubs,
		"deleted_leads", deletedLeads,
		"reset_forms", resetForms,
	)
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":             true,
		"deleted_submissions": deletedSubs,
		"deleted_leads":       deletedLeads,
		"reset_forms":         resetForms,
		"message": fmt.Sprintf(
			"Deleted %d submission(s) and %d lead(s), and reset the account's monthly quota.",
			deletedSubs, deletedLeads,
		),
	})
}

// HandleSecuritySubmissions returns the global submission history series for
// the Security page drill-down: all-time years, months for a year, or days for
// a year + month (all UTC).
func (h *AdminHandler) HandleSecuritySubmissions(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	var year, month *int

	if raw := strings.TrimSpace(q.Get("year")); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 2000 || parsed > 2100 {
			utils.WriteJSONError(w, http.StatusBadRequest, "invalid year")
			return
		}
		year = &parsed
	}
	if raw := strings.TrimSpace(q.Get("month")); raw != "" {
		if year == nil {
			utils.WriteJSONError(w, http.StatusBadRequest, "year is required when month is set")
			return
		}
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 12 {
			utils.WriteJSONError(w, http.StatusBadRequest, "invalid month")
			return
		}
		month = &parsed
	}

	series, err := h.stats.SecuritySubmissionSeries(r.Context(), year, month)
	if err != nil {
		h.logger.Error("admin security submissions failed", "error", err)
		utils.WriteJSONError(w, http.StatusInternalServerError, "failed to load submission history")
		return
	}
	_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
		"success":     true,
		"granularity": series.Granularity,
		"years":       series.Years,
		"series":      series.Series,
		"total":       series.Total,
		"spam_total":  series.SpamTotal,
		"year":        year,
		"month":       month,
	})
}
