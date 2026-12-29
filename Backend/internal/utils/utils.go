package utils

import (
	"encoding/json"
	"errors"
	"html/template"
	"net/http"
	"net/mail"
	"net/url"
	"strings"
)

// Envelope is a generic JSON response map.
type Envelope map[string]any

// WriteJSON writes a JSON response with the given status code.
func WriteJSON(w http.ResponseWriter, status int, data any) error {
	js, err := json.Marshal(data)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, err = w.Write(js)
	return err
}

// WriteJSONError writes a structured JSON error response: {"success": false, "error": "..."}.
func WriteJSONError(w http.ResponseWriter, status int, msg string) {
	_ = WriteJSON(w, status, Envelope{
		"success": false,
		"error":   msg,
	})
}

// ReadJSON decodes a JSON body with a size limit and rejects unknown fields or trailing data.
func ReadJSON(w http.ResponseWriter, r *http.Request, dst any, maxBytes int64) error {
	if maxBytes <= 0 {
		maxBytes = 1 << 20 // 1 MB default
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()

	if err := dec.Decode(dst); err != nil {
		return err
	}
	if err := dec.Decode(&struct{}{}); err == nil {
		return errors.New("body must contain a single JSON object")
	}
	return nil
}

// WantsJSON returns true if the client prefers a JSON response.
func WantsJSON(r *http.Request) bool {
	accept := strings.ToLower(r.Header.Get("Accept"))
	if strings.Contains(accept, "application/json") {
		return true
	}
	ct := strings.ToLower(r.Header.Get("Content-Type"))
	return strings.Contains(ct, "application/json") && !strings.Contains(accept, "text/html")
}

var errorPageTmpl = template.Must(template.New("error").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Submission Error — Mailey</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 440px; width: 100%; padding: 32px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05); text-align: center; }
    h1 { font-size: 20px; margin: 0 0 12px; color: #b91c1c; }
    p { font-size: 15px; line-height: 1.5; color: #475569; margin: 0 0 24px; }
    a { display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-size: 14px; font-weight: 500; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Unable to Submit Form</h1>
    <p>{{.Message}}</p>
    <a href="javascript:history.back()">Go Back</a>
  </div>
</body>
</html>`))

// WriteHTMLError writes a clean user-friendly HTML error page for browser form submissions.
func WriteHTMLError(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(status)
	_ = errorPageTmpl.Execute(w, struct{ Message string }{Message: msg})
}

// WriteSubmissionError responds with JSON or HTML depending on the request headers.
func WriteSubmissionError(w http.ResponseWriter, r *http.Request, status int, msg string) {
	if WantsJSON(r) {
		WriteJSONError(w, status, msg)
		return
	}
	WriteHTMLError(w, status, msg)
}

// NormalizeEmail trims and lowercases an email address, returning an error if invalid
// or containing CR/LF header injection characters.
func NormalizeEmail(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" || strings.ContainsAny(s, "\r\n") {
		return "", errors.New("invalid email address")
	}
	addr, err := mail.ParseAddress(s)
	if err != nil {
		return "", errors.New("invalid email address")
	}
	// Ensure a single bare email address (not "Name <a@b.com>" with unexpected junk or multiple)
	if strings.ContainsAny(addr.Address, "\r\n") || !strings.Contains(addr.Address, "@") {
		return "", errors.New("invalid email address")
	}
	return strings.ToLower(strings.TrimSpace(addr.Address)), nil
}

// ExtractHostname parses a URL or raw hostname and returns its lowercased hostname without port.
func ExtractHostname(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	if !strings.Contains(s, "://") {
		s = "https://" + s
	}
	u, err := url.Parse(s)
	if err != nil {
		return ""
	}
	return strings.ToLower(u.Hostname())
}

// DomainAllowed checks whether host matches any entry in allowedDomains.
// Supports exact match ("example.com") and wildcard subdomain match ("*.example.com").
func DomainAllowed(host string, allowedDomains []string) bool {
	if len(allowedDomains) == 0 {
		return true
	}
	host = strings.ToLower(strings.TrimSpace(host))
	if host == "" {
		return false
	}
	for _, raw := range allowedDomains {
		pattern := strings.ToLower(strings.TrimSpace(raw))
		if pattern == "" {
			continue
		}
		if strings.HasPrefix(pattern, "*.") {
			suffix := pattern[1:] // ".example.com"
			if strings.HasSuffix(host, suffix) && len(host) > len(suffix) {
				return true
			}
			continue
		}
		// Strip scheme/path if user saved "https://example.com/"
		if strings.Contains(pattern, "://") || strings.Contains(pattern, "/") {
			pattern = ExtractHostname(pattern)
		}
		if host == pattern {
			return true
		}
	}
	return false
}

// ValidateRedirectURL ensures redirectTo is a valid http:// or https:// URL,
// and if allowedDomains is non-empty, verifies its hostname matches allowedDomains.
func ValidateRedirectURL(raw string, allowedDomains []string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", errors.New("empty redirect URL")
	}
	if strings.ContainsAny(s, "\r\n") {
		return "", errors.New("invalid redirect URL")
	}
	u, err := url.Parse(s)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" {
		return "", errors.New("redirectTo must be a valid http:// or https:// URL")
	}
	if len(allowedDomains) > 0 && !DomainAllowed(u.Hostname(), allowedDomains) {
		return "", errors.New("redirectTo domain is not in allowed_domains")
	}
	return u.String(), nil
}

// TruncateRunes truncates s to at most maxRunes runes without splitting a
// multi-byte character.
func TruncateRunes(s string, maxRunes int) string {
	if maxRunes <= 0 {
		return ""
	}
	runes := []rune(s)
	if len(runes) <= maxRunes {
		return s
	}
	return string(runes[:maxRunes])
}
