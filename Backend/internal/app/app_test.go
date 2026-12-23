package app

import (
	"testing"
)

func TestLoadConfigRequiresStrongJWTSecretInProduction(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost:5432/mailey_test?sslmode=disable")
	t.Setenv("ENV", "production")

	t.Setenv("JWT_SECRET", "")
	if _, err := LoadConfig(); err == nil {
		t.Fatal("expected error when JWT_SECRET is missing in production")
	}

	t.Setenv("JWT_SECRET", "short-secret")
	if _, err := LoadConfig(); err == nil {
		t.Fatal("expected error when JWT_SECRET is shorter than 32 chars in production")
	}

	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
	cfg, err := LoadConfig()
	if err != nil {
		t.Fatalf("expected valid config, got error: %v", err)
	}
	if cfg.JWTSecret != "0123456789abcdef0123456789abcdef" {
		t.Fatalf("unexpected jwt secret loaded")
	}
}
