package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"golang.org/x/time/rate"
)

func TestClientIPIgnoresSpoofedHeadersByDefault(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
	req.RemoteAddr = "198.51.100.9:54321"
	req.Header.Set("CF-Connecting-IP", "203.0.113.77")
	req.Header.Set("X-Forwarded-For", "203.0.113.99")

	if got := ClientIP(req); got != "198.51.100.9" {
		t.Fatalf("untrusted ClientIP = %q, want socket peer 198.51.100.9", got)
	}
}

func TestClientIPHonorsTrustedProxyChain(t *testing.T) {
	ctx := context.Background()
	limiter := NewKeyedRateLimiter(ctx, rate.Every(time.Second), 10, time.Minute)
	limiter.SetTrustedProxies([]string{"10.0.0.0/8"})
	_ = limiter

	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
	req.RemoteAddr = "10.0.0.2:1234"
	// Forged leftmost entry must be skipped; rightmost untrusted hop wins.
	req.Header.Set("X-Forwarded-For", "203.0.113.1, 198.51.100.5, 10.0.0.9")
	if got := clientIP(req, limiter.trustedProxies); got != "198.51.100.5" {
		t.Fatalf("trusted chain ClientIP = %q, want 198.51.100.5", got)
	}

	req2 := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
	req2.RemoteAddr = "10.0.0.2:1234"
	req2.Header.Set("CF-Connecting-IP", "203.0.113.77")
	if got := clientIP(req2, limiter.trustedProxies); got != "203.0.113.77" {
		t.Fatalf("CF trusted ClientIP = %q, want 203.0.113.77", got)
	}
}

func TestSecurityHeaders(t *testing.T) {
	ok := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	})

	apiRec := httptest.NewRecorder()
	SecurityHeaders("production")(ok).ServeHTTP(apiRec, httptest.NewRequest(http.MethodGet, "/api/v1/admin/me", nil))
	if got := apiRec.Header().Get("Content-Security-Policy"); !strings.Contains(got, "default-src 'none'") {
		t.Fatalf("api CSP = %q", got)
	}
	if got := apiRec.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("nosniff = %q", got)
	}
	if got := apiRec.Header().Get("Strict-Transport-Security"); !strings.Contains(got, "max-age=") {
		t.Fatalf("HSTS = %q", got)
	}

	pageRec := httptest.NewRecorder()
	SecurityHeaders("production")(ok).ServeHTTP(pageRec, httptest.NewRequest(http.MethodGet, "/success", nil))
	if got := pageRec.Header().Get("Content-Security-Policy"); !strings.Contains(got, "frame-ancestors 'none'") {
		t.Fatalf("page CSP = %q", got)
	}
	if got := pageRec.Header().Get("X-Frame-Options"); got != "DENY" {
		t.Fatalf("X-Frame-Options = %q", got)
	}
}
