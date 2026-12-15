package middleware

import (
	"context"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
	"golang.org/x/time/rate"
)

type limiterEntry struct {
	limiter  *rate.Limiter
	lastSeen time.Time
}

// KeyedRateLimiter manages in-memory token buckets keyed by arbitrary string (IP or accessKey)
// with periodic TTL eviction to keep memory usage bounded.
type KeyedRateLimiter struct {
	mu      sync.Mutex
	entries map[string]*limiterEntry
	limit   rate.Limit
	burst   int
	ttl     time.Duration
}

func NewKeyedRateLimiter(ctx context.Context, r rate.Limit, burst int, ttl time.Duration) *KeyedRateLimiter {
	if ttl <= 0 {
		ttl = 15 * time.Minute
	}
	rl := &KeyedRateLimiter{
		entries: make(map[string]*limiterEntry),
		limit:   r,
		burst:   burst,
		ttl:     ttl,
	}
	go rl.cleanupLoop(ctx)
	return rl
}

func (rl *KeyedRateLimiter) Allow(key string) bool {
	now := time.Now()
	rl.mu.Lock()
	entry, exists := rl.entries[key]
	if !exists {
		entry = &limiterEntry{
			limiter:  rate.NewLimiter(rl.limit, rl.burst),
			lastSeen: now,
		}
		rl.entries[key] = entry
	} else {
		entry.lastSeen = now
	}
	rl.mu.Unlock()

	return entry.limiter.Allow()
}

func (rl *KeyedRateLimiter) cleanupLoop(ctx context.Context) {
	interval := rl.ttl / 2
	if interval < time.Minute {
		interval = time.Minute
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			rl.evictExpired(now)
		}
	}
}

func (rl *KeyedRateLimiter) evictExpired(now time.Time) {
	rl.mu.Lock()
	defer rl.mu.Unlock()
	for k, e := range rl.entries {
		if now.Sub(e.lastSeen) > rl.ttl {
			delete(rl.entries, k)
		}
	}
}

// LimitByIP wraps an HTTP handler with per-IP rate limiting.
func (rl *KeyedRateLimiter) LimitByIP(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := ClientIP(r)
		if !rl.Allow(ip) {
			w.Header().Set("Retry-After", "60")
			utils.WriteSubmissionError(w, r, http.StatusTooManyRequests, "Too many requests. Please try again shortly.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// ClientIP extracts the client IP from reverse proxy headers or RemoteAddr.
func ClientIP(r *http.Request) string {
	if cf := strings.TrimSpace(r.Header.Get("CF-Connecting-IP")); cf != "" {
		return cf
	}
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		if len(parts) > 0 {
			if ip := strings.TrimSpace(parts[0]); ip != "" {
				return ip
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}
