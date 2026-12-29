package tokens

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

var (
	ErrInvalidToken = errors.New("invalid token")
	ErrExpiredToken = errors.New("token expired")
)

type SessionClaims struct {
	UserID       string `json:"sub"`
	Email        string `json:"email"`
	TokenVersion int    `json:"tv"`
	Exp          int64  `json:"exp"`
	Iat          int64  `json:"iat"`
}

type jwtHeader struct {
	Alg string `json:"alg"`
	Typ string `json:"typ"`
}

// SignSessionJWT signs a compact HS256 JWT using only the Go standard library.
func SignSessionJWT(secret []byte, userID, email string, tokenVersion int, ttl time.Duration) (string, error) {
	if len(secret) == 0 {
		return "", errors.New("jwt secret is empty")
	}
	now := time.Now().UTC()
	claims := SessionClaims{
		UserID:       userID,
		Email:        email,
		TokenVersion: tokenVersion,
		Iat:          now.Unix(),
		Exp:          now.Add(ttl).Unix(),
	}

	headerBytes, err := json.Marshal(jwtHeader{Alg: "HS256", Typ: "JWT"})
	if err != nil {
		return "", err
	}
	claimsBytes, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}

	enc := base64.RawURLEncoding
	signingInput := enc.EncodeToString(headerBytes) + "." + enc.EncodeToString(claimsBytes)

	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(signingInput))
	sig := enc.EncodeToString(mac.Sum(nil))

	return signingInput + "." + sig, nil
}

// VerifySessionJWT validates an HS256 JWT signature and expiration.
func VerifySessionJWT(secret []byte, tokenStr string) (*SessionClaims, error) {
	parts := strings.Split(tokenStr, ".")
	if len(parts) != 3 {
		return nil, ErrInvalidToken
	}

	enc := base64.RawURLEncoding
	headerBytes, err := enc.DecodeString(parts[0])
	if err != nil {
		return nil, ErrInvalidToken
	}
	var hdr jwtHeader
	if err := json.Unmarshal(headerBytes, &hdr); err != nil || hdr.Alg != "HS256" {
		return nil, ErrInvalidToken
	}
	if hdr.Typ != "" && hdr.Typ != "JWT" {
		return nil, ErrInvalidToken
	}

	signingInput := parts[0] + "." + parts[1]
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(signingInput))
	expectedSig := mac.Sum(nil)

	actualSig, err := enc.DecodeString(parts[2])
	if err != nil || !hmac.Equal(actualSig, expectedSig) {
		return nil, ErrInvalidToken
	}

	claimsBytes, err := enc.DecodeString(parts[1])
	if err != nil {
		return nil, ErrInvalidToken
	}
	var claims SessionClaims
	if err := json.Unmarshal(claimsBytes, &claims); err != nil {
		return nil, ErrInvalidToken
	}
	nowUnix := time.Now().UTC().Unix()
	if claims.UserID == "" || nowUnix >= claims.Exp {
		return nil, ErrExpiredToken
	}
	// Reject tokens issued in the future (small clock-skew allowance).
	if claims.Iat > nowUnix+60 {
		return nil, ErrInvalidToken
	}

	return &claims, nil
}

// GenerateRandomHex returns a cryptographically secure hex string of nBytes random bytes.
func GenerateRandomHex(nBytes int) (string, error) {
	b := make([]byte, nBytes)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("generate random bytes: %w", err)
	}
	return hex.EncodeToString(b), nil
}

// GeneratePublicKey returns a new Mailey public access key prefixed with ml_live_.
func GeneratePublicKey() (string, error) {
	raw, err := GenerateRandomHex(16)
	if err != nil {
		return "", err
	}
	return "ml_live_" + raw, nil
}

// APITokenPrefix is the leading segment of a personal API token shown in listings.
const APITokenPrefix = "ml_tok_"

// GenerateAPIToken returns a new personal API token (ml_tok_...), its SHA-256
// hash for storage, and a short display prefix. The plaintext is shown to the
// user only once at creation time.
func GenerateAPIToken() (plain, hash, prefix string, err error) {
	raw, err := GenerateRandomHex(32)
	if err != nil {
		return "", "", "", err
	}
	plain = APITokenPrefix + raw
	sum := sha256.Sum256([]byte(plain))
	hash = hex.EncodeToString(sum[:])
	if len(raw) >= 8 {
		prefix = APITokenPrefix + raw[:8]
	} else {
		prefix = APITokenPrefix
	}
	return plain, hash, prefix, nil
}
