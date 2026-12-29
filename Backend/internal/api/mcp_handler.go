package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
)

const (
	mcpServerName       = "mailey"
	mcpServerVersion    = "1.0.0"
	mcpDefaultProtocol  = "2025-06-18"
	mcpMaxRequestBytes  = 1 << 20
	mcpMaxBatchMessages = 50
	mcpToolsListChanged = false
)

var mcpSupportedProtocols = map[string]struct{}{
	"2024-11-05": {},
	"2025-03-26": {},
	"2025-06-18": {},
}

// MCPHandler implements a stateless Streamable-HTTP Model Context Protocol server.
// It authenticates with the same session JWT/cookie as the dashboard API and
// exposes tools for managing forms, submissions, and leads.
type MCPHandler struct {
	users       store.UserStore
	keys        store.KeyStore
	submissions store.SubmissionStore
	leads       store.LeadStore
	logger      *slog.Logger
}

func NewMCPHandler(
	users store.UserStore,
	keys store.KeyStore,
	submissions store.SubmissionStore,
	leads store.LeadStore,
	logger *slog.Logger,
) *MCPHandler {
	return &MCPHandler{
		users:       users,
		keys:        keys,
		submissions: submissions,
		leads:       leads,
		logger:      logger,
	}
}

type mcpRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type mcpError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type mcpResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *mcpError       `json:"error,omitempty"`
}

type mcpTool struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

type mcpToolCallParams struct {
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments,omitempty"`
}

type mcpToolContent struct {
	Type string `json:"type"`
	Text string `json:"text"`
}

type mcpToolCallResult struct {
	Content []mcpToolContent `json:"content"`
	IsError bool             `json:"isError,omitempty"`
}

func (h *MCPHandler) Handle(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST, OPTIONS")
		http.Error(w, "Streamable HTTP MCP endpoint: use POST", http.StatusMethodNotAllowed)
		return
	}

	body, err := io.ReadAll(io.LimitReader(r.Body, mcpMaxRequestBytes+1))
	if err != nil {
		writeMCPResponse(w, http.StatusBadRequest, mcpResponse{
			JSONRPC: "2.0",
			ID:      json.RawMessage("null"),
			Error:   &mcpError{Code: -32700, Message: "could not read request body"},
		})
		return
	}
	if len(body) > mcpMaxRequestBytes {
		writeMCPResponse(w, http.StatusRequestEntityTooLarge, mcpResponse{
			JSONRPC: "2.0",
			ID:      json.RawMessage("null"),
			Error:   &mcpError{Code: -32600, Message: "request body too large"},
		})
		return
	}

	trimmed := strings.TrimSpace(string(body))
	if strings.HasPrefix(trimmed, "[") {
		var rawMessages []json.RawMessage
		if err := json.Unmarshal(body, &rawMessages); err != nil {
			writeMCPResponse(w, http.StatusBadRequest, mcpResponse{
				JSONRPC: "2.0",
				ID:      json.RawMessage("null"),
				Error:   &mcpError{Code: -32700, Message: "parse error"},
			})
			return
		}
		if len(rawMessages) > mcpMaxBatchMessages {
			writeMCPResponse(w, http.StatusBadRequest, mcpResponse{
				JSONRPC: "2.0",
				ID:      json.RawMessage("null"),
				Error:   &mcpError{Code: -32600, Message: "batch too large"},
			})
			return
		}
		responses := make([]mcpResponse, 0, len(rawMessages))
		for _, raw := range rawMessages {
			if resp := h.processMessage(r.Context(), raw); resp != nil {
				responses = append(responses, *resp)
			}
		}
		if len(responses) == 0 {
			w.WriteHeader(http.StatusAccepted)
			return
		}
		writeMCPJSON(w, http.StatusOK, responses)
		return
	}

	resp := h.processMessage(r.Context(), body)
	if resp == nil {
		w.WriteHeader(http.StatusAccepted)
		return
	}
	writeMCPResponse(w, http.StatusOK, *resp)
}

func (h *MCPHandler) processMessage(ctx context.Context, raw []byte) *mcpResponse {
	var req mcpRequest
	if err := json.Unmarshal(raw, &req); err != nil {
		return &mcpResponse{
			JSONRPC: "2.0",
			ID:      json.RawMessage("null"),
			Error:   &mcpError{Code: -32700, Message: "parse error"},
		}
	}

	isNotification := len(req.ID) == 0
	if req.JSONRPC != "2.0" || req.Method == "" {
		if isNotification {
			return nil
		}
		return &mcpResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Error:   &mcpError{Code: -32600, Message: "invalid JSON-RPC request"},
		}
	}

	// Notifications never receive a response.
	if isNotification || strings.HasPrefix(req.Method, "notifications/") {
		return nil
	}

	switch req.Method {
	case "initialize":
		var params struct {
			ProtocolVersion string `json:"protocolVersion"`
		}
		if len(req.Params) > 0 {
			_ = json.Unmarshal(req.Params, &params)
		}
		version := mcpDefaultProtocol
		if _, ok := mcpSupportedProtocols[params.ProtocolVersion]; ok {
			version = params.ProtocolVersion
		}
		return &mcpResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result: map[string]any{
				"protocolVersion": version,
				"capabilities": map[string]any{
					"tools": map[string]any{"listChanged": mcpToolsListChanged},
				},
				"serverInfo": map[string]any{
					"name":    mcpServerName,
					"title":   "Mailey",
					"version": mcpServerVersion,
				},
				"instructions": "Mailey is a form-to-email backend. Use these tools to inspect and manage the authenticated user's forms, submissions (Inbox/Spam), and leads pipeline. Scopes: read tools work for any token; create/update tools require write or manage scope; delete/rotate tools require manage scope AND confirm_destructive=true. Prefer read-only tools unless the user explicitly asks to create, update, or delete data; destructive tools permanently remove records.",
			},
		}

	case "ping":
		return &mcpResponse{JSONRPC: "2.0", ID: req.ID, Result: map[string]any{}}

	case "tools/list":
		return &mcpResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result:  map[string]any{"tools": mcpToolsForScope(middleware.GetAPITokenScope(ctx))},
		}

	case "tools/call":
		var params mcpToolCallParams
		if err := json.Unmarshal(req.Params, &params); err != nil || strings.TrimSpace(params.Name) == "" {
			return &mcpResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Error:   &mcpError{Code: -32602, Message: "tools/call requires params.name"},
			}
		}
		userID := middleware.GetUserID(ctx)
		if userID == "" {
			return &mcpResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Error:   &mcpError{Code: -32001, Message: "authentication required"},
			}
		}
		result := h.callTool(ctx, userID, params.Name, params.Arguments)
		return &mcpResponse{JSONRPC: "2.0", ID: req.ID, Result: result}

	default:
		return &mcpResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Error:   &mcpError{Code: -32601, Message: fmt.Sprintf("method not found: %s", req.Method)},
		}
	}
}

func (h *MCPHandler) callTool(ctx context.Context, userID, name string, rawArgs json.RawMessage) mcpToolCallResult {
	args := rawArgs
	if len(args) == 0 || string(args) == "null" {
		args = json.RawMessage("{}")
	}

	scope := middleware.GetAPITokenScope(ctx)
	if required := mcpToolRequiredScope(name); required != "" && !store.ScopeAllows(scope, required) {
		if _, known := mcpToolScopes[name]; known {
			return mcpToolError(fmt.Sprintf("tool %q requires %q scope; current token scope is %q", name, required, scope))
		}
	}
	if mcpIsDestructiveTool(name) {
		var confirmArgs struct {
			ConfirmDestructive bool `json:"confirm_destructive"`
		}
		if err := json.Unmarshal(args, &confirmArgs); err != nil || !confirmArgs.ConfirmDestructive {
			return mcpToolError(fmt.Sprintf("tool %q is destructive and requires confirm_destructive=true. Re-call with explicit user approval.", name))
		}
	}

	var (
		out any
		err error
	)
	switch name {
	case "get_account":
		out, err = h.toolGetAccount(ctx, userID)
	case "list_forms":
		out, err = h.toolListForms(ctx, userID)
	case "get_form":
		out, err = h.toolGetForm(ctx, userID, args)
	case "create_form":
		out, err = h.toolCreateForm(ctx, userID, args)
	case "update_form":
		out, err = h.toolUpdateForm(ctx, userID, args)
	case "rotate_form_key":
		out, err = h.toolRotateFormKey(ctx, userID, args)
	case "delete_form":
		out, err = h.toolDeleteForm(ctx, userID, args)
	case "list_submissions":
		out, err = h.toolListSubmissions(ctx, userID, args)
	case "update_submission":
		out, err = h.toolUpdateSubmission(ctx, userID, args)
	case "delete_submission":
		out, err = h.toolDeleteSubmission(ctx, userID, args)
	case "list_leads":
		out, err = h.toolListLeads(ctx, userID, args)
	case "list_untracked_submissions":
		out, err = h.toolListUntracked(ctx, userID, args)
	case "track_submission_as_lead":
		out, err = h.toolTrackSubmission(ctx, userID, args)
	case "update_lead":
		out, err = h.toolUpdateLead(ctx, userID, args)
	case "delete_lead":
		out, err = h.toolDeleteLead(ctx, userID, args)
	default:
		return mcpToolError(fmt.Sprintf("unknown tool: %s", name))
	}
	if err != nil {
		if h.logger != nil {
			h.logger.Warn("mcp tool failed", "tool", name, "user_id", userID, "error", err)
		}
		return mcpToolError(err.Error())
	}
	return mcpToolJSON(out)
}

func mcpToolJSON(v any) mcpToolCallResult {
	encoded, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return mcpToolError("failed to encode result")
	}
	return mcpToolCallResult{
		Content: []mcpToolContent{{Type: "text", Text: string(encoded)}},
	}
}

func mcpToolError(msg string) mcpToolCallResult {
	return mcpToolCallResult{
		Content: []mcpToolContent{{Type: "text", Text: msg}},
		IsError: true,
	}
}

func writeMCPResponse(w http.ResponseWriter, status int, resp mcpResponse) {
	writeMCPJSON(w, status, resp)
}

func writeMCPJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func decodeMCPArgs(raw json.RawMessage, dst any) error {
	if err := json.Unmarshal(raw, dst); err != nil {
		return fmt.Errorf("invalid arguments: %w", err)
	}
	return nil
}

// ---- Tool implementations ----

func (h *MCPHandler) toolGetAccount(ctx context.Context, userID string) (any, error) {
	user, err := h.users.GetUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("account not found")
		}
		return nil, errors.New("failed to load account")
	}
	return map[string]any{"account": user}, nil
}

func (h *MCPHandler) toolListForms(ctx context.Context, userID string) (any, error) {
	forms, err := h.keys.ListKeysByUser(ctx, userID)
	if err != nil {
		return nil, errors.New("failed to list forms")
	}
	return map[string]any{"forms": forms}, nil
}

func (h *MCPHandler) toolGetForm(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		KeyID string `json:"key_id"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	keyID := strings.TrimSpace(args.KeyID)
	if keyID == "" {
		return nil, errors.New("key_id is required")
	}
	key, err := h.keys.GetKeyByID(ctx, userID, keyID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("form not found")
		}
		return nil, errors.New("failed to load form")
	}
	return map[string]any{"form": key}, nil
}

func (h *MCPHandler) toolCreateForm(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		Label          string   `json:"label"`
		AllowedDomains []string `json:"allowed_domains"`
		AIEnabled      bool     `json:"ai_enabled"`
		AutoTrackLeads bool     `json:"auto_track_leads"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	label := strings.TrimSpace(args.Label)
	if label == "" || len(label) > 100 {
		return nil, errors.New("label is required (1-100 characters)")
	}
	user, err := h.users.GetUserByID(ctx, userID)
	if err != nil {
		return nil, errors.New("account not found")
	}
	publicKey, err := tokens.GeneratePublicKey()
	if err != nil {
		return nil, errors.New("failed to generate access key")
	}
	key := &store.AccessKey{
		UserID:         user.ID,
		Label:          label,
		PublicKey:      publicKey,
		RecipientEmail: user.Email,
		AllowedDomains: sanitizeDomains(args.AllowedDomains),
		MonthlyLimit:   250,
		AIEnabled:      args.AIEnabled,
		AutoTrackLeads: args.AutoTrackLeads,
	}
	if err := h.keys.CreateKey(ctx, key); err != nil {
		return nil, errors.New("failed to create form")
	}
	return map[string]any{
		"form":    key,
		"message": fmt.Sprintf("Form %q created. Endpoint: POST /submit with accessKey %s.", key.Label, key.PublicKey),
	}, nil
}

func (h *MCPHandler) toolUpdateForm(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		KeyID          string    `json:"key_id"`
		Label          *string   `json:"label"`
		AllowedDomains *[]string `json:"allowed_domains"`
		AIEnabled      *bool     `json:"ai_enabled"`
		AutoTrackLeads *bool     `json:"auto_track_leads"`
		IsActive       *bool     `json:"is_active"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	keyID := strings.TrimSpace(args.KeyID)
	if keyID == "" {
		return nil, errors.New("key_id is required")
	}
	var update store.KeyUpdate
	if args.Label != nil {
		label := strings.TrimSpace(*args.Label)
		if label == "" || len(label) > 100 {
			return nil, errors.New("label must be 1-100 characters")
		}
		update.Label = &label
	}
	if args.AllowedDomains != nil {
		cleaned := sanitizeDomains(*args.AllowedDomains)
		update.AllowedDomains = &cleaned
	}
	update.AIEnabled = args.AIEnabled
	update.AutoTrackLeads = args.AutoTrackLeads
	update.IsActive = args.IsActive
	updated, err := h.keys.UpdateKey(ctx, userID, keyID, update)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("form not found")
		}
		return nil, errors.New("failed to update form")
	}
	return map[string]any{"form": updated}, nil
}

func (h *MCPHandler) toolRotateFormKey(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		KeyID string `json:"key_id"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	keyID := strings.TrimSpace(args.KeyID)
	if keyID == "" {
		return nil, errors.New("key_id is required")
	}
	newKey, err := tokens.GeneratePublicKey()
	if err != nil {
		return nil, errors.New("failed to generate access key")
	}
	updated, err := h.keys.RotatePublicKey(ctx, userID, keyID, newKey)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("form not found")
		}
		return nil, errors.New("failed to rotate form key")
	}
	return map[string]any{
		"form":    updated,
		"message": "Public key rotated. Old key immediately stops accepting submissions; update your site.",
	}, nil
}

func (h *MCPHandler) toolDeleteForm(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		KeyID string `json:"key_id"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	keyID := strings.TrimSpace(args.KeyID)
	if keyID == "" {
		return nil, errors.New("key_id is required")
	}
	if err := h.keys.DeleteKey(ctx, userID, keyID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("form not found")
		}
		return nil, errors.New("failed to delete form")
	}
	return map[string]any{"success": true, "deleted_key_id": keyID}, nil
}

func (h *MCPHandler) toolListSubmissions(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		Status string `json:"status"`
		KeyID  string `json:"key_id"`
		Limit  int    `json:"limit"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	status := strings.ToLower(strings.TrimSpace(args.Status))
	switch status {
	case "inbox", "spam", "all":
	default:
		status = "inbox"
	}
	keyID := strings.TrimSpace(args.KeyID)
	if keyID == "all" {
		keyID = ""
	}
	limit := args.Limit
	if limit <= 0 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}
	list, err := h.submissions.ListSubmissions(ctx, userID, status, keyID, limit, 0)
	if err != nil {
		return nil, errors.New("failed to list submissions")
	}
	counts, err := h.submissions.CountSubmissions(ctx, userID, keyID)
	if err != nil {
		return nil, errors.New("failed to count submissions")
	}
	return map[string]any{
		"submissions": list,
		"counts":      counts,
		"status":      status,
		"limit":       limit,
	}, nil
}

func (h *MCPHandler) toolUpdateSubmission(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		SubmissionID string `json:"submission_id"`
		IsRead       *bool  `json:"is_read"`
		IsSpam       *bool  `json:"is_spam"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	id := strings.TrimSpace(args.SubmissionID)
	if id == "" {
		return nil, errors.New("submission_id is required")
	}
	updated, err := h.submissions.UpdateSubmission(ctx, userID, id, store.SubmissionUpdate{
		IsRead: args.IsRead,
		IsSpam: args.IsSpam,
	})
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("submission not found")
		}
		return nil, errors.New("failed to update submission")
	}
	return map[string]any{"submission": updated}, nil
}

func (h *MCPHandler) toolDeleteSubmission(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		SubmissionID string `json:"submission_id"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	id := strings.TrimSpace(args.SubmissionID)
	if id == "" {
		return nil, errors.New("submission_id is required")
	}
	if err := h.submissions.DeleteSubmission(ctx, userID, id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("submission not found")
		}
		return nil, errors.New("failed to delete submission")
	}
	return map[string]any{"success": true, "deleted_submission_id": id}, nil
}

func (h *MCPHandler) toolListLeads(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		Stage  string `json:"stage"`
		Filter string `json:"filter"`
		Email  string `json:"email"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	stage := strings.ToLower(strings.TrimSpace(args.Stage))
	if stage != "" && stage != "all" {
		if _, ok := validLeadStages[stage]; !ok {
			return nil, errors.New("stage must be one of: all, new, contacted, qualified, won, lost")
		}
	}
	filter := strings.ToLower(strings.TrimSpace(args.Filter))
	if filter != "" && filter != "all" && filter != "needs_attention" {
		return nil, errors.New("filter must be all or needs_attention")
	}
	list, err := h.leads.ListLeads(ctx, userID, stage, filter, strings.TrimSpace(args.Email))
	if err != nil {
		return nil, errors.New("failed to list leads")
	}
	counts, err := h.leads.CountLeads(ctx, userID)
	if err != nil {
		return nil, errors.New("failed to count leads")
	}
	return map[string]any{"leads": list, "counts": counts}, nil
}

func (h *MCPHandler) toolListUntracked(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		KeyID  string `json:"key_id"`
		Limit  int    `json:"limit"`
		Offset int    `json:"offset"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	keyID := strings.TrimSpace(args.KeyID)
	if keyID == "all" {
		keyID = ""
	}
	limit := args.Limit
	if limit <= 0 {
		limit = 20
	}
	if limit > 50 {
		limit = 50
	}
	offset := args.Offset
	if offset < 0 {
		offset = 0
	}
	list, total, err := h.leads.ListUntrackedSubmissions(ctx, userID, keyID, limit, offset)
	if err != nil {
		return nil, errors.New("failed to list untracked submissions")
	}
	return map[string]any{
		"submissions": list,
		"total":       total,
		"limit":       limit,
		"offset":      offset,
		"has_more":    offset+len(list) < total,
	}, nil
}

func (h *MCPHandler) toolTrackSubmission(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		SubmissionID string `json:"submission_id"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	id := strings.TrimSpace(args.SubmissionID)
	if id == "" {
		return nil, errors.New("submission_id is required")
	}
	lead, err := h.leads.CreateLeadFromSubmission(ctx, userID, id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("submission not found")
		}
		return nil, errors.New("failed to track submission as lead")
	}
	return map[string]any{"lead": lead}, nil
}

func (h *MCPHandler) toolUpdateLead(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		LeadID       string  `json:"lead_id"`
		Stage        *string `json:"stage"`
		Notes        *string `json:"notes"`
		NextFollowUp *string `json:"next_follow_up"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	leadID := strings.TrimSpace(args.LeadID)
	if leadID == "" {
		return nil, errors.New("lead_id is required")
	}
	var update store.LeadUpdate
	if args.Stage != nil {
		stage := strings.ToLower(strings.TrimSpace(*args.Stage))
		if _, ok := validLeadStages[stage]; !ok {
			return nil, errors.New("stage must be one of: new, contacted, qualified, won, lost")
		}
		update.Stage = &stage
	}
	if args.Notes != nil {
		notes := strings.TrimSpace(*args.Notes)
		if len(notes) > 4000 {
			notes = notes[:4000]
		}
		update.Notes = &notes
	}
	if args.NextFollowUp != nil {
		rawDate := strings.TrimSpace(*args.NextFollowUp)
		if rawDate == "" {
			update.ClearNextFollowUp = true
		} else {
			parsed, err := time.Parse(time.RFC3339, rawDate)
			if err != nil {
				parsed, err = time.Parse("2006-01-02", rawDate)
				if err != nil {
					return nil, errors.New("next_follow_up must be RFC3339 or YYYY-MM-DD")
				}
			}
			update.NextFollowUp = &parsed
		}
	}
	updated, err := h.leads.UpdateLead(ctx, userID, leadID, update)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("lead not found")
		}
		return nil, errors.New("failed to update lead")
	}
	return map[string]any{"lead": updated}, nil
}

func (h *MCPHandler) toolDeleteLead(ctx context.Context, userID string, raw json.RawMessage) (any, error) {
	var args struct {
		LeadID string `json:"lead_id"`
	}
	if err := decodeMCPArgs(raw, &args); err != nil {
		return nil, err
	}
	leadID := strings.TrimSpace(args.LeadID)
	if leadID == "" {
		return nil, errors.New("lead_id is required")
	}
	if err := h.leads.DeleteLead(ctx, userID, leadID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, errors.New("lead not found")
		}
		return nil, errors.New("failed to delete lead")
	}
	return map[string]any{"success": true, "deleted_lead_id": leadID}, nil
}

// ---- Tool schemas ----

func schemaString(desc string) map[string]any {
	return map[string]any{"type": "string", "description": desc}
}

func schemaBool(desc string) map[string]any {
	return map[string]any{"type": "boolean", "description": desc}
}

func schemaInt(desc string) map[string]any {
	return map[string]any{"type": "integer", "description": desc}
}

func schemaStringArray(desc string) map[string]any {
	return map[string]any{
		"type":        "array",
		"description": desc,
		"items":       map[string]any{"type": "string"},
	}
}

func schemaObject(props map[string]any, required ...string) map[string]any {
	s := map[string]any{
		"type":                 "object",
		"properties":           props,
		"additionalProperties": false,
	}
	if len(required) > 0 {
		s["required"] = required
	}
	return s
}

// mcpToolScopes maps each tool to the minimum API-token scope required to call it.
var mcpToolScopes = map[string]string{
	"get_account":                store.APITokenScopeRead,
	"list_forms":                 store.APITokenScopeRead,
	"get_form":                   store.APITokenScopeRead,
	"list_submissions":           store.APITokenScopeRead,
	"list_leads":                 store.APITokenScopeRead,
	"list_untracked_submissions": store.APITokenScopeRead,
	"create_form":                store.APITokenScopeWrite,
	"update_form":                store.APITokenScopeWrite,
	"update_submission":          store.APITokenScopeWrite,
	"track_submission_as_lead":   store.APITokenScopeWrite,
	"update_lead":                store.APITokenScopeWrite,
	"rotate_form_key":            store.APITokenScopeManage,
	"delete_form":                store.APITokenScopeManage,
	"delete_submission":          store.APITokenScopeManage,
	"delete_lead":                store.APITokenScopeManage,
}

var mcpDestructiveTools = map[string]struct{}{
	"rotate_form_key":   {},
	"delete_form":       {},
	"delete_submission": {},
	"delete_lead":       {},
}

func mcpToolRequiredScope(name string) string {
	return mcpToolScopes[name]
}

func mcpIsDestructiveTool(name string) bool {
	_, ok := mcpDestructiveTools[name]
	return ok
}

func confirmSchema() map[string]any {
	return schemaBool("Must be true to proceed. Destructive actions require explicit user approval.")
}

func mcpToolsForScope(scope string) []mcpTool {
	all := mcpTools()
	filtered := make([]mcpTool, 0, len(all))
	for _, tool := range all {
		required := mcpToolRequiredScope(tool.Name)
		if required == "" || store.ScopeAllows(scope, required) {
			filtered = append(filtered, tool)
		}
	}
	return filtered
}

func mcpTools() []mcpTool {
	return []mcpTool{
		{
			Name:        "get_account",
			Description: "Get the authenticated Mailey account profile, plan, email verification status, and preferences.",
			InputSchema: schemaObject(map[string]any{}),
		},
		{
			Name:        "list_forms",
			Description: "List all Mailey forms (access keys) owned by the account, including public keys, recipient email, allowed domains, quota usage, and settings.",
			InputSchema: schemaObject(map[string]any{}),
		},
		{
			Name:        "get_form",
			Description: "Get one Mailey form by its key_id (UUID shown in the dashboard).",
			InputSchema: schemaObject(map[string]any{
				"key_id": schemaString("Form key UUID."),
			}, "key_id"),
		},
		{
			Name:        "create_form",
			Description: "Create a new Mailey form. Returns the form including its public ml_live_ access key and endpoint instructions.",
			InputSchema: schemaObject(map[string]any{
				"label":            schemaString("Form name shown in dashboard and emails (1-100 chars)."),
				"allowed_domains":  schemaStringArray("Optional Origin/Referer domain allowlist (supports wildcards like *.example.com). Empty allows any domain."),
				"ai_enabled":       schemaBool("Enable AI spam filtering, intent tags, and reply drafts."),
				"auto_track_leads": schemaBool("Automatically add non-spam submissions to the Leads pipeline."),
			}, "label"),
		},
		{
			Name:        "update_form",
			Description: "Update a form's name, allowed domains, AI triage, automatic lead tracking, or active/paused status.",
			InputSchema: schemaObject(map[string]any{
				"key_id":           schemaString("Form key UUID."),
				"label":            schemaString("New form name (1-100 chars)."),
				"allowed_domains":  schemaStringArray("New domain allowlist. Empty array removes the restriction."),
				"ai_enabled":       schemaBool("Enable or disable AI triage."),
				"auto_track_leads": schemaBool("Enable or disable automatic lead tracking."),
				"is_active":        schemaBool("True to accept submissions, false to pause the form."),
			}, "key_id"),
		},
		{
			Name:        "rotate_form_key",
			Description: "Rotate a form's public access key (manage scope; requires confirm_destructive=true). The old key immediately stops working; update embed snippets afterwards.",
			InputSchema: schemaObject(map[string]any{
				"key_id":              schemaString("Form key UUID."),
				"confirm_destructive": confirmSchema(),
			}, "key_id", "confirm_destructive"),
		},
		{
			Name:        "delete_form",
			Description: "Permanently delete a form and its access key (manage scope; requires confirm_destructive=true). Destructive.",
			InputSchema: schemaObject(map[string]any{
				"key_id":              schemaString("Form key UUID."),
				"confirm_destructive": confirmSchema(),
			}, "key_id", "confirm_destructive"),
		},
		{
			Name:        "list_submissions",
			Description: "List received submissions for the authenticated account, filtered by status and optionally by form. Returns submission fields, sender email, AI tag/reply draft, source host, and counts.",
			InputSchema: schemaObject(map[string]any{
				"status": map[string]any{
					"type":        "string",
					"description": "Folder to list: inbox (non-spam, default), spam, or all.",
					"enum":        []string{"inbox", "spam", "all"},
				},
				"key_id": schemaString("Optional form key UUID. Omit or use 'all' for all forms."),
				"limit":  schemaInt("Max results (default 20, max 100)."),
			}),
		},
		{
			Name:        "update_submission",
			Description: "Mark a submission as read/unread or spam/not spam.",
			InputSchema: schemaObject(map[string]any{
				"submission_id": schemaString("Submission UUID."),
				"is_read":       schemaBool("Set read state."),
				"is_spam":       schemaBool("Set spam state."),
			}, "submission_id"),
		},
		{
			Name:        "delete_submission",
			Description: "Permanently delete a submission from Inbox/Spam (manage scope; requires confirm_destructive=true). Destructive.",
			InputSchema: schemaObject(map[string]any{
				"submission_id":       schemaString("Submission UUID."),
				"confirm_destructive": confirmSchema(),
			}, "submission_id", "confirm_destructive"),
		},
		{
			Name:        "list_leads",
			Description: "List tracked leads with stages, notes, follow-up dates, full submission fields, source host, and AI data. Supports stage, needs-attention filter, and email/name search.",
			InputSchema: schemaObject(map[string]any{
				"stage": map[string]any{
					"type":        "string",
					"description": "Filter by stage: all, new, contacted, qualified, won, or lost.",
					"enum":        []string{"all", "new", "contacted", "qualified", "won", "lost"},
				},
				"filter": map[string]any{
					"type":        "string",
					"description": "all or needs_attention (new leads or overdue follow-ups).",
					"enum":        []string{"all", "needs_attention"},
				},
				"email": schemaString("Case-insensitive search by sender email or name."),
			}),
		},
		{
			Name:        "list_untracked_submissions",
			Description: "List recent non-spam submissions that are not tracked as leads yet, with pagination.",
			InputSchema: schemaObject(map[string]any{
				"key_id": schemaString("Optional form key UUID. Omit or use 'all' for all forms."),
				"limit":  schemaInt("Page size (default 20, max 50)."),
				"offset": schemaInt("Offset for pagination (default 0)."),
			}),
		},
		{
			Name:        "track_submission_as_lead",
			Description: "Promote a non-spam submission into a tracked lead in the New stage.",
			InputSchema: schemaObject(map[string]any{
				"submission_id": schemaString("Submission UUID to track as a lead."),
			}, "submission_id"),
		},
		{
			Name:        "update_lead",
			Description: "Update a lead's pipeline stage, notes, or next follow-up date. Pass next_follow_up as YYYY-MM-DD, RFC3339, or empty string to clear.",
			InputSchema: schemaObject(map[string]any{
				"lead_id": schemaString("Lead UUID."),
				"stage": map[string]any{
					"type":        "string",
					"description": "Lead pipeline stage.",
					"enum":        []string{"new", "contacted", "qualified", "won", "lost"},
				},
				"notes":          schemaString("Follow-up notes (max 4000 chars)."),
				"next_follow_up": schemaString("Next follow-up date (YYYY-MM-DD or RFC3339), or empty string to clear."),
			}, "lead_id"),
		},
		{
			Name:        "delete_lead",
			Description: "Remove a lead from the pipeline (manage scope; requires confirm_destructive=true). The original submission stays in Inbox. Destructive.",
			InputSchema: schemaObject(map[string]any{
				"lead_id":             schemaString("Lead UUID."),
				"confirm_destructive": confirmSchema(),
			}, "lead_id", "confirm_destructive"),
		},
	}
}
