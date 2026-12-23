package tokens

import (
	"strings"
	"testing"
	"time"
)

func TestSessionJWTRoundTripAndTamperDetection(t *testing.T) {
	secret := []byte("super-secret-test-key")
	tok, err := SignSessionJWT(secret, "user-123", "dev@example.com", 7, time.Hour)
	if err != nil {
		t.Fatalf("SignSessionJWT failed: %v", err)
	}

	claims, err := VerifySessionJWT(secret, tok)
	if err != nil {
		t.Fatalf("VerifySessionJWT failed: %v", err)
	}
	if claims.UserID != "user-123" || claims.Email != "dev@example.com" || claims.TokenVersion != 7 {
		t.Fatalf("unexpected claims: %+v", claims)
	}

	// Wrong secret must fail
	if _, err := VerifySessionJWT([]byte("wrong-secret"), tok); err == nil {
		t.Fatal("expected error with wrong secret")
	}

	// Expired token must fail
	expired, err := SignSessionJWT(secret, "user-123", "dev@example.com", 7, -time.Second)
	if err != nil {
		t.Fatalf("SignSessionJWT failed: %v", err)
	}
	if _, err := VerifySessionJWT(secret, expired); err == nil {
		t.Fatal("expected error for expired token")
	}
}

func TestGeneratePublicKeyPrefix(t *testing.T) {
	key, err := GeneratePublicKey()
	if err != nil {
		t.Fatalf("GeneratePublicKey failed: %v", err)
	}
	if !strings.HasPrefix(key, "ml_live_") || len(key) != len("ml_live_")+32 {
		t.Fatalf("unexpected key format: %q", key)
	}
}
