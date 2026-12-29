package middleware

import (
	"context"
	"net"
	"net/http"
	"net/netip"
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
	mu             sync.Mutex
	entries        map[string]*limiterEntry
	limit          rate.Limit
	burst          int
	ttl            time.Duration
	trustedProxies []netip.Prefix
}

// SetTrustedProxies configures which immediate peers may be trusted to set
// forwarding headers (CF-Connecting-IP / X-Forwarded-For). Entries may be IPs
// or CIDRs. With no trusted proxies, forwarding headers are ignored and the
// socket peer address is used, so clients cannot spoof their identity.
func (rl *KeyedRateLimiter) SetTrustedProxies(entries []string) {
	rl.trustedProxies = parseTrustedProxies(entries)
}

func parseTrustedProxies(entries []string) []netip.Prefix {
	var prefixes []netip.Prefix
	for _, entry := range entries {
		entry = strings.TrimSpace(entry)
		if entry == "" {
			continue
		}
		if strings.Contains(entry, "/") {
			if prefix, err := netip.ParsePrefix(entry); err == nil {
				prefixes = append(prefixes, prefix.Masked())
			}
			continue
		}
		if addr, err := netip.ParseAddr(entry); err == nil {
			addr = addr.Unmap()
			prefixes = append(prefixes, netip.PrefixFrom(addr, addr.BitLen()))
		}
	}
	return prefixes
}

func isTrustedProxy(addr netip.Addr, trusted []netip.Prefix) bool {
	addr = addr.Unmap()
	for _, prefix := range trusted {
		if prefix.Contains(addr) {
			return true
		}
	}
	return false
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
		ip := clientIP(r, rl.trustedProxies)
		if !rl.Allow(ip) {
			w.Header().Set("Retry-After", "60")
			utils.WriteSubmissionError(w, r, http.StatusTooManyRequests, "Too many requests. Please try again shortly.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// ClientIP extracts the client IP. Forwarding headers are honored only when
// the immediate peer is a configured trusted proxy; otherwise the socket
// peer address is used so clients cannot spoof their identity.
func ClientIP(r *http.Request) string {
	return clientIP(r, nil)
}

func clientIP(r *http.Request, trusted []netip.Prefix) string {
	remoteIP := parseAddr(r.RemoteAddr)
	if remoteIP.IsValid() && isTrustedProxy(remoteIP, trusted) {
		if cf := strings.TrimSpace(r.Header.Get("CF-Connecting-IP")); cf != "" {
			if ip := parseAddr(cf); ip.IsValid() {
				return ip.String()
			}
		}
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			parts := strings.Split(xff, ",")
			parsed := make([]netip.Addr, 0, len(parts))
			for _, part := range parts {
				if ip := parseAddr(part); ip.IsValid() {
					parsed = append(parsed, ip)
				}
			}
			// Walk right-to-left: first untrusted hop is the real client;
			// everything left of it may have been forged by that client.
			for i := len(parsed) - 1; i >= 0; i-- {
				if !isTrustedProxy(parsed[i], trusted) {
					return parsed[i].String()
				}
			}
			if len(parsed) > 0 {
				return parsed[0].String()
			}
		}
	}
	if remoteIP.IsValid() {
		return remoteIP.String()
	}
	return r.RemoteAddr
}

func parseAddr(value string) netip.Addr {
	value = strings.TrimSpace(value)
	if host, _, err := net.SplitHostPort(value); err == nil {
		value = host
	}
	addr, err := netip.ParseAddr(value)
	if err != nil {
		return netip.Addr{}
	}
	return addr.Unmap()
}
