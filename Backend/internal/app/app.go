package app

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/ai"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/api"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/mailer"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/time/rate"
)

// DefaultAdminEmail is the single account allowed to use the admin console.
const DefaultAdminEmail = "clintonomondiokumu@gmail.com"

type Config struct {
	Port               string
	Env                string
	DatabaseURL        string
	JWTSecret          string
	ResendAPIKey       string
	MailFrom           string
	APIURL             string
	AppURL             string
	CORSAllowedOrigins []string
	GoogleClientID     string
	GoogleClientSecret string
	GeminiAPIKey       string
	GeminiModel        string
	AdminEmails        []string
	TrustedProxyCIDRs  []string
}

type Application struct {
	Config            Config
	Logger            *slog.Logger
	DB                *pgxpool.Pool
	AuthHandler       *api.AuthHandler
	KeyHandler        *api.KeyHandler
	SubmissionHandler *api.SubmissionHandler
	LeadHandler       *api.LeadHandler
	AdminHandler      *api.AdminHandler
	SubmitHandler     *api.SubmitHandler
	MCPHandler        *api.MCPHandler
	APITokenHandler   *api.APITokenHandler
	AuthMW            *middleware.AuthMiddleware
	IPLimiter         *middleware.KeyedRateLimiter
	KeyLimiter        *middleware.KeyedRateLimiter
	MCPLimiter        *middleware.KeyedRateLimiter
}

func LoadConfig() (Config, error) {
	cfg := Config{
		Port:               envOrDefault("PORT", "8080"),
		Env:                envOrDefault("ENV", "development"),
		DatabaseURL:        strings.TrimSpace(os.Getenv("DATABASE_URL")),
		JWTSecret:          strings.TrimSpace(os.Getenv("JWT_SECRET")),
		ResendAPIKey:       strings.TrimSpace(os.Getenv("RESEND_API_KEY")),
		MailFrom:           envOrDefault("MAIL_FROM", "Mailey <forms@mailey-mail.co.ke>"),
		APIURL:             envOrDefault("API_URL", "http://localhost:8080"),
		AppURL:             envOrDefault("APP_URL", "http://localhost:5173"),
		GoogleClientID:     strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID")),
		GoogleClientSecret: strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_SECRET")),
		GeminiAPIKey:       strings.TrimSpace(os.Getenv("GEMINI_API_KEY")),
		GeminiModel:        envOrDefault("GEMINI_MODEL", "gemini-2.0-flash"),
	}

	if cfg.DatabaseURL == "" {
		return cfg, errors.New("DATABASE_URL is required")
	}

	if cfg.JWTSecret == "" {
		if cfg.Env == "production" {
			return cfg, errors.New("JWT_SECRET is required in production")
		}
		cfg.JWTSecret = "mailey-dev-secret-change-in-production"
	}
	if cfg.Env == "production" && len(cfg.JWTSecret) < 32 {
		return cfg, errors.New("JWT_SECRET must be at least 32 characters in production")
	}
	if cfg.Env == "production" && cfg.JWTSecret == "mailey-dev-secret-change-in-production" {
		return cfg, errors.New("JWT_SECRET must not be the known development default in production")
	}

	for _, e := range strings.Split(os.Getenv("TRUSTED_PROXY_CIDRS"), ",") {
		if trimmed := strings.TrimSpace(e); trimmed != "" {
			cfg.TrustedProxyCIDRs = append(cfg.TrustedProxyCIDRs, trimmed)
		}
	}
	for _, e := range strings.Split(os.Getenv("ADMIN_EMAILS"), ",") {
		if trimmed := strings.ToLower(strings.TrimSpace(e)); trimmed != "" {
			cfg.AdminEmails = append(cfg.AdminEmails, trimmed)
		}
	}
	// Admin is single-owner: only this Google account may sign in unless
	// ADMIN_EMAILS explicitly overrides the allowlist.
	if len(cfg.AdminEmails) == 0 {
		cfg.AdminEmails = []string{DefaultAdminEmail}
	}

	rawOrigins := strings.TrimSpace(os.Getenv("CORS_ALLOWED_ORIGINS"))
	if rawOrigins == "" {
		cfg.CORSAllowedOrigins = []string{cfg.AppURL}
	} else {
		for _, o := range strings.Split(rawOrigins, ",") {
			if trimmed := strings.TrimSpace(o); trimmed != "" {
				cfg.CORSAllowedOrigins = append(cfg.CORSAllowedOrigins, trimmed)
			}
		}
	}

	return cfg, nil
}

// NewApplication initializes DB, migrations, stores, mailer, AI classifier, rate limiters, and handlers.
func NewApplication(ctx context.Context, cfg Config, logger *slog.Logger) (*Application, error) {
	db, err := store.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return nil, fmt.Errorf("connect database: %w", err)
	}

	if err := store.Migrate(ctx, db); err != nil {
		db.Close()
		return nil, fmt.Errorf("migrate database: %w", err)
	}

	userStore := store.NewPostgresUserStore(db)
	if len(cfg.AdminEmails) > 0 {
		promoted, err := userStore.PromoteAdmins(ctx, cfg.AdminEmails)
		if err != nil {
			db.Close()
			return nil, fmt.Errorf("promote admin accounts: %w", err)
		}
		if promoted > 0 {
			logger.Info("promoted admin accounts", "count", promoted)
		}
	}
	keyStore := store.NewPostgresKeyStore(db)
	submissionStore := store.NewPostgresSubmissionStore(db)
	leadStore := store.NewPostgresLeadStore(db)
	apiTokenStore := store.NewPostgresAPITokenStore(db)
	adminStore := store.NewAdminStore(db)

	var mailProvider mailer.MailProvider
	if cfg.ResendAPIKey != "" {
		mailProvider = mailer.NewResendProvider(cfg.ResendAPIKey, cfg.MailFrom)
	} else {
		logger.Warn("RESEND_API_KEY is not set; emails will be printed to this log instead of sent. Set RESEND_API_KEY in Backend/.env to deliver real mail.")
		mailProvider = &mailer.LogProvider{Logger: logger}
	}

	var classifier ai.Classifier = ai.NoopClassifier{}
	if cfg.GeminiAPIKey != "" {
		classifier = ai.NewGeminiClassifier(cfg.GeminiAPIKey, cfg.GeminiModel)
	}

	// Per-IP limiter: 10 requests/min (burst 10), evict stale entries after 15m.
	ipLimiter := middleware.NewKeyedRateLimiter(ctx, rate.Every(6*time.Second), 10, 15*time.Minute)
	ipLimiter.SetTrustedProxies(cfg.TrustedProxyCIDRs)
	mcpLimiter := middleware.NewKeyedRateLimiter(ctx, rate.Every(time.Second), 60, 15*time.Minute)
	mcpLimiter.SetTrustedProxies(cfg.TrustedProxyCIDRs)
	// Per-key limiter: protects shared Resend 100/day free-tier cap (1 req / 15s, burst 5).
	keyLimiter := middleware.NewKeyedRateLimiter(ctx, rate.Every(15*time.Second), 5, 30*time.Minute)

	jwtSecret := []byte(cfg.JWTSecret)
	secureCookie := cfg.Env == "production" || strings.HasPrefix(cfg.APIURL, "https://")

	authHandler := api.NewAuthHandler(userStore, keyStore, submissionStore, leadStore, mailProvider, jwtSecret, cfg.APIURL, cfg.AppURL, secureCookie, logger)
	if cfg.GoogleClientID != "" {
		authHandler = authHandler.WithGoogleVerifier(api.NewGoogleTokenVerifier(cfg.GoogleClientID))
		authHandler = authHandler.WithGoogleOAuth(cfg.GoogleClientID, cfg.GoogleClientSecret)
	}

	return &Application{
		Config:            cfg,
		Logger:            logger,
		DB:                db,
		AuthHandler:       authHandler,
		KeyHandler:        api.NewKeyHandler(keyStore, userStore, submissionStore, leadStore, mailProvider, classifier, logger),
		SubmissionHandler: api.NewSubmissionHandler(submissionStore, logger),
		LeadHandler:       api.NewLeadHandler(leadStore, logger),
		AdminHandler:      api.NewAdminHandler(userStore, adminStore, keyStore, submissionStore, leadStore, mailProvider, logger),
		SubmitHandler:     api.NewSubmitHandler(keyStore, submissionStore, leadStore, mailProvider, classifier, keyLimiter, logger),
		MCPHandler:        api.NewMCPHandler(userStore, keyStore, submissionStore, leadStore, logger),
		APITokenHandler:   api.NewAPITokenHandler(apiTokenStore, logger),
		AuthMW:            middleware.NewAuthMiddleware(jwtSecret, userStore).WithAPITokens(apiTokenStore),
		IPLimiter:         ipLimiter,
		KeyLimiter:        keyLimiter,
		MCPLimiter:        mcpLimiter,
	}, nil
}

func (a *Application) Close() {
	if a.DB != nil {
		a.DB.Close()
	}
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}
