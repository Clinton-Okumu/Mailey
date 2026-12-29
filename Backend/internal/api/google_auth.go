package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const googleTokenInfoURL = "https://oauth2.googleapis.com/tokeninfo"

// GoogleIdentity is the verified profile returned by Google for a sign-in.
type GoogleIdentity struct {
	Sub           string
	Email         string
	EmailVerified bool
	Name          string
}

// GoogleVerifier validates a Google ID token (JWT credential) and returns the
// verified profile. It is an interface so tests can supply a fake verifier.
type GoogleVerifier interface {
	Verify(ctx context.Context, credential string) (*GoogleIdentity, error)
}

// GoogleTokenVerifier verifies Google Identity Services ID tokens through
// Google's tokeninfo endpoint using only the standard library.
type GoogleTokenVerifier struct {
	clientID string
	client   *http.Client
	endpoint string
}

func NewGoogleTokenVerifier(clientID string) *GoogleTokenVerifier {
	return &GoogleTokenVerifier{
		clientID: strings.TrimSpace(clientID),
		client:   &http.Client{Timeout: 5 * time.Second},
		endpoint: googleTokenInfoURL,
	}
}

type googleTokenInfo struct {
	Issuer        string          `json:"iss"`
	Audience      string          `json:"aud"`
	Subject       string          `json:"sub"`
	Email         string          `json:"email"`
	EmailVerified json.RawMessage `json:"email_verified"`
	Name          string          `json:"name"`
	ExpiresAt     json.RawMessage `json:"exp"`
}

func (v *GoogleTokenVerifier) Verify(ctx context.Context, credential string) (*GoogleIdentity, error) {
	if v.clientID == "" {
		return nil, errors.New("google client id is not configured")
	}
	credential = strings.TrimSpace(credential)
	if credential == "" {
		return nil, errors.New("missing google credential")
	}

	endpoint, err := url.Parse(v.endpoint)
	if err != nil {
		return nil, fmt.Errorf("invalid google verification endpoint: %w", err)
	}
	query := endpoint.Query()
	query.Set("id_token", credential)
	endpoint.RawQuery = query.Encode()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint.String(), nil)
	if err != nil {
		return nil, errors.New("create google verification request failed")
	}
	resp, err := v.client.Do(req)
	if err != nil {
		// Do not wrap: url.Error embeds the full URL incl. the id_token.
		return nil, errors.New("google verification request failed")
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4<<10))
		return nil, fmt.Errorf("google token rejected with status %d", resp.StatusCode)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("read google verification response: %w", err)
	}
	var info googleTokenInfo
	if err := json.Unmarshal(body, &info); err != nil {
		return nil, fmt.Errorf("decode google verification response: %w", err)
	}

	if info.Audience != v.clientID {
		return nil, errors.New("google token audience mismatch")
	}
	if info.Issuer != "accounts.google.com" && info.Issuer != "https://accounts.google.com" {
		return nil, errors.New("google token issuer mismatch")
	}
	expRaw := rawTokenInfoString(info.ExpiresAt)
	exp, err := strconv.ParseInt(strings.TrimSpace(expRaw), 10, 64)
	if err != nil || exp <= time.Now().Unix() {
		return nil, errors.New("google token is expired")
	}
	if strings.TrimSpace(info.Subject) == "" {
		return nil, errors.New("google token is missing subject")
	}
	if strings.TrimSpace(info.Email) == "" {
		return nil, errors.New("google token is missing email")
	}
	verified := strings.EqualFold(strings.TrimSpace(rawTokenInfoString(info.EmailVerified)), "true")
	if !verified {
		return nil, errors.New("google email is not verified")
	}

	return &GoogleIdentity{
		Sub:           strings.TrimSpace(info.Subject),
		Email:         strings.TrimSpace(info.Email),
		EmailVerified: true,
		Name:          strings.TrimSpace(info.Name),
	}, nil
}

// rawTokenInfoString tolerates string, boolean, and numeric JSON values used by
// Google's tokeninfo endpoint across response versions.
func rawTokenInfoString(raw json.RawMessage) string {
	if len(bytes.TrimSpace(raw)) == 0 {
		return ""
	}
	var s string
	if err := json.Unmarshal(raw, &s); err == nil {
		return s
	}
	var b bool
	if err := json.Unmarshal(raw, &b); err == nil {
		return strconv.FormatBool(b)
	}
	var n json.Number
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if err := decoder.Decode(&n); err == nil {
		return n.String()
	}
	return ""
}
