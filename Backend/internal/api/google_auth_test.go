package api

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"
)

func TestGoogleTokenVerifierValidation(t *testing.T) {
	future := strconv.FormatInt(time.Now().Add(time.Hour).Unix(), 10)
	past := strconv.FormatInt(time.Now().Add(-time.Hour).Unix(), 10)

	cases := []struct {
		name    string
		payload string
		wantErr bool
	}{
		{
			name:    "valid",
			payload: fmt.Sprintf(`{"aud":"client-123","iss":"accounts.google.com","sub":"sub-1","email":"user@example.com","email_verified":"true","name":"Test User","exp":%q}`, future),
		},
		{
			name:    "valid json boolean verification",
			payload: fmt.Sprintf(`{"aud":"client-123","iss":"https://accounts.google.com","sub":"sub-1","email":"user@example.com","email_verified":true,"exp":%q}`, future),
		},
		{
			name:    "wrong audience",
			payload: fmt.Sprintf(`{"aud":"other-client","iss":"accounts.google.com","sub":"sub-1","email":"user@example.com","email_verified":"true","exp":%q}`, future),
			wantErr: true,
		},
		{
			name:    "wrong issuer",
			payload: fmt.Sprintf(`{"aud":"client-123","iss":"https://evil.example.com","sub":"sub-1","email":"user@example.com","email_verified":"true","exp":%q}`, future),
			wantErr: true,
		},
		{
			name:    "expired",
			payload: fmt.Sprintf(`{"aud":"client-123","iss":"accounts.google.com","sub":"sub-1","email":"user@example.com","email_verified":"true","exp":%q}`, past),
			wantErr: true,
		},
		{
			name:    "unverified email",
			payload: fmt.Sprintf(`{"aud":"client-123","iss":"accounts.google.com","sub":"sub-1","email":"user@example.com","email_verified":"false","exp":%q}`, future),
			wantErr: true,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Query().Get("id_token") != "test-credential" {
					http.Error(w, "bad id_token", http.StatusBadRequest)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_, _ = w.Write([]byte(tc.payload))
			}))
			t.Cleanup(server.Close)

			v := NewGoogleTokenVerifier("client-123")
			v.endpoint = server.URL
			identity, err := v.Verify(context.Background(), "test-credential")
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error, got identity %+v", identity)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if identity.Sub != "sub-1" || identity.Email != "user@example.com" || !identity.EmailVerified {
				t.Fatalf("unexpected identity: %+v", identity)
			}
		})
	}
}
