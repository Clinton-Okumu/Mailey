package routes

import (
	"net/http"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/app"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

// SetupRoutes wires all public and authenticated HTTP routes onto a standard net/http ServeMux.
func SetupRoutes(a *app.Application) http.Handler {
	mux := http.NewServeMux()

	// Root welcome/browser page (JSON for API clients).
	mux.HandleFunc("GET /{$}", welcomeHandler(a))

	// Health check
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		if a.DB != nil {
			if err := a.DB.Ping(r.Context()); err != nil {
				utils.WriteJSONError(w, http.StatusServiceUnavailable, "database unavailable")
				return
			}
		}
		_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{"status": "ok"})
	})

	// Public hosted success page
	mux.HandleFunc("GET /success", a.SubmitHandler.HandleSuccessPage)

	// Public form submission endpoint (permissive CORS + IP rate limit)
	submitChain := middleware.PermissiveCORS(a.IPLimiter.LimitByIP(http.HandlerFunc(a.SubmitHandler.HandleSubmit)))
	mux.Handle("POST /submit", submitChain)
	mux.Handle("OPTIONS /submit", middleware.PermissiveCORS(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {})))

	// Dashboard / management API (/api/v1/*) with strict origin CORS
	apiMux := http.NewServeMux()
	apiMux.Handle("POST /api/v1/auth/register", a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleRegister)))
	apiMux.Handle("POST /api/v1/auth/login", a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleLogin)))
	apiMux.Handle("POST /api/v1/auth/google", a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleGoogleAuth)))
	apiMux.Handle("GET /api/v1/auth/google/start", a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleGoogleOAuthStart)))
	apiMux.Handle("GET /api/v1/auth/google/callback", a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleGoogleOAuthCallback)))
	apiMux.Handle("POST /api/v1/auth/forgot-password", a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleForgotPassword)))
	apiMux.Handle("POST /api/v1/auth/reset-password", a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleResetPassword)))
	apiMux.HandleFunc("POST /api/v1/auth/logout", a.AuthHandler.HandleLogout)
	apiMux.Handle("GET /api/v1/auth/verify", a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleVerifyEmail)))

	apiMux.Handle("GET /api/v1/auth/me", a.AuthMW.RequireAuth(http.HandlerFunc(a.AuthHandler.HandleMe)))
	apiMux.Handle("PATCH /api/v1/auth/me", a.AuthMW.RequireAuth(http.HandlerFunc(a.AuthHandler.HandleUpdateMe)))
	apiMux.Handle("DELETE /api/v1/auth/me", a.AuthMW.RequireAuth(http.HandlerFunc(a.AuthHandler.HandleDeleteAccount)))
	apiMux.Handle("POST /api/v1/auth/change-password", a.AuthMW.RequireAuth(a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleChangePassword))))
	apiMux.Handle("GET /api/v1/auth/export", a.AuthMW.RequireAuth(http.HandlerFunc(a.AuthHandler.HandleExportData)))
	apiMux.Handle("POST /api/v1/auth/resend-verification", a.AuthMW.RequireAuth(a.IPLimiter.LimitByIP(http.HandlerFunc(a.AuthHandler.HandleResendVerification))))

	apiMux.Handle("GET /api/v1/keys", a.AuthMW.RequireAuth(http.HandlerFunc(a.KeyHandler.HandleListKeys)))
	apiMux.Handle("POST /api/v1/keys", a.AuthMW.RequireAuth(a.IPLimiter.LimitByIP(http.HandlerFunc(a.KeyHandler.HandleCreateKey))))
	apiMux.Handle("PATCH /api/v1/keys/{id}", a.AuthMW.RequireAuth(http.HandlerFunc(a.KeyHandler.HandleUpdateKey)))
	apiMux.Handle("DELETE /api/v1/keys/{id}", a.AuthMW.RequireAuth(http.HandlerFunc(a.KeyHandler.HandleDeleteKey)))
	apiMux.Handle("POST /api/v1/keys/{id}/rotate", a.AuthMW.RequireAuth(a.IPLimiter.LimitByIP(http.HandlerFunc(a.KeyHandler.HandleRotateKey))))
	apiMux.Handle("POST /api/v1/keys/{id}/test", a.AuthMW.RequireAuth(a.IPLimiter.LimitByIP(http.HandlerFunc(a.KeyHandler.HandleTestKey))))

	apiMux.Handle("GET /api/v1/submissions", a.AuthMW.RequireAuth(http.HandlerFunc(a.SubmissionHandler.HandleListSubmissions)))
	apiMux.Handle("PATCH /api/v1/submissions/{id}", a.AuthMW.RequireAuth(http.HandlerFunc(a.SubmissionHandler.HandleUpdateSubmission)))
	apiMux.Handle("DELETE /api/v1/submissions/{id}", a.AuthMW.RequireAuth(http.HandlerFunc(a.SubmissionHandler.HandleDeleteSubmission)))

	apiMux.Handle("GET /api/v1/leads", a.AuthMW.RequireAuth(http.HandlerFunc(a.LeadHandler.HandleListLeads)))
	apiMux.Handle("GET /api/v1/leads/untracked", a.AuthMW.RequireAuth(http.HandlerFunc(a.LeadHandler.HandleListUntracked)))
	apiMux.Handle("POST /api/v1/leads/from-submission", a.AuthMW.RequireAuth(http.HandlerFunc(a.LeadHandler.HandleTrackFromSubmission)))
	apiMux.Handle("PATCH /api/v1/leads/{id}", a.AuthMW.RequireAuth(http.HandlerFunc(a.LeadHandler.HandleUpdateLead)))
	apiMux.Handle("DELETE /api/v1/leads/{id}", a.AuthMW.RequireAuth(http.HandlerFunc(a.LeadHandler.HandleDeleteLead)))

	apiMux.Handle("GET /api/v1/api-tokens", a.AuthMW.RequireAuth(http.HandlerFunc(a.APITokenHandler.HandleListAPITokens)))
	apiMux.Handle("POST /api/v1/api-tokens", a.AuthMW.RequireAuth(a.IPLimiter.LimitByIP(http.HandlerFunc(a.APITokenHandler.HandleCreateAPIToken))))
	apiMux.Handle("DELETE /api/v1/api-tokens/{id}", a.AuthMW.RequireAuth(http.HandlerFunc(a.APITokenHandler.HandleRevokeAPIToken)))

	// Staff-only admin API (session auth + live is_admin + allowlist check).
	admin := func(h http.HandlerFunc) http.Handler {
		return a.AuthMW.RequireAuth(a.AuthMW.RequireAdmin(h))
	}
	apiMux.Handle("GET /api/v1/admin/me", admin(a.AdminHandler.HandleMe))
	apiMux.Handle("GET /api/v1/admin/overview", admin(a.AdminHandler.HandleOverview))
	apiMux.Handle("GET /api/v1/admin/security", admin(a.AdminHandler.HandleSecurityOverview))
	apiMux.Handle("GET /api/v1/admin/security/submissions", admin(a.AdminHandler.HandleSecuritySubmissions))
	apiMux.Handle("GET /api/v1/admin/storage", admin(a.AdminHandler.HandleListStorage))
	apiMux.Handle("POST /api/v1/admin/users/{id}/free-space", admin(a.AdminHandler.HandleFreeUserSpace))
	apiMux.Handle("GET /api/v1/admin/users", admin(a.AdminHandler.HandleListUsers))
	apiMux.Handle("PATCH /api/v1/admin/users/{id}/suspension", admin(a.AdminHandler.HandleSetUserSuspension))
	apiMux.Handle("DELETE /api/v1/admin/users/{id}", admin(a.AdminHandler.HandleDeleteUser))
	apiMux.Handle("POST /api/v1/admin/users/{id}/migrate", admin(a.AdminHandler.HandleMigrateUser))
	apiMux.Handle("GET /api/v1/admin/usage", admin(a.AdminHandler.HandleListUsage))
	apiMux.Handle("GET /api/v1/admin/users/{id}/usage", admin(a.AdminHandler.HandleGetUserUsage))
	apiMux.Handle("GET /api/v1/admin/admins", admin(a.AdminHandler.HandleListAdmins))
	apiMux.Handle("POST /api/v1/admin/admins", admin(a.AdminHandler.HandleCreateAdmin))
	apiMux.Handle("PATCH /api/v1/admin/admins/{id}", admin(a.AdminHandler.HandleUpdateAdmin))
	apiMux.Handle("DELETE /api/v1/admin/admins/{id}", admin(a.AdminHandler.HandleDeleteAdmin))
	apiMux.Handle("GET /api/v1/admin/errors/export", admin(a.AdminHandler.HandleExportErrors))
	apiMux.Handle("GET /api/v1/admin/errors", admin(a.AdminHandler.HandleListErrors))
	apiMux.Handle("POST /api/v1/admin/errors", admin(a.AdminHandler.HandleCreateError))
	apiMux.Handle("PATCH /api/v1/admin/errors/{id}", admin(a.AdminHandler.HandleUpdateError))
	apiMux.Handle("DELETE /api/v1/admin/errors/{id}", admin(a.AdminHandler.HandleDeleteError))

	strictCORS := middleware.StrictCORS(a.Config.CORSAllowedOrigins)
	mux.Handle("/api/v1/", strictCORS(apiMux))

	// Hosted Streamable-HTTP MCP server for AI agents.
	// Accepts a personal API token (ml_tok_..., scoped) or a dashboard session JWT.
	// mcpCORS answers OPTIONS preflight before auth and allows MCP headers.
	mux.Handle(
		"/mcp",
		mcpCORS(a.MCPLimiter.LimitByIP(a.AuthMW.RequireMCPAuthorization(http.HandlerFunc(a.MCPHandler.Handle)))),
	)

	return middleware.SecurityHeaders(a.Config.Env)(mux)
}

// mcpCORS allows remote MCP clients and browser-based inspectors to call /mcp with auth headers.
func mcpCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set(
			"Access-Control-Allow-Headers",
			"Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version",
		)
		w.Header().Set("Access-Control-Expose-Headers", "Mcp-Session-Id")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
