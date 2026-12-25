package routes

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/app"
)

func TestWelcomePage(t *testing.T) {
	handler := welcomeHandler(&app.Application{
		Config: app.Config{AppURL: "https://app.mailey-mail.co.ke"},
	})

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Accept", "text/html,application/xhtml+xml")
	rec := httptest.NewRecorder()
	handler(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.Contains(ct, "text/html") {
		t.Fatalf("expected text/html, got %q", ct)
	}
	body := rec.Body.String()
	for _, want := range []string{"Mailey API", "/submit", "https://app.mailey-mail.co.ke", "/docs"} {
		if !strings.Contains(body, want) {
			t.Fatalf("expected welcome page to contain %q", want)
		}
	}

	reqJSON := httptest.NewRequest(http.MethodGet, "/", nil)
	reqJSON.Header.Set("Accept", "application/json")
	recJSON := httptest.NewRecorder()
	handler(recJSON, reqJSON)
	if recJSON.Code != http.StatusOK || !strings.Contains(recJSON.Body.String(), `"name":"Mailey API"`) {
		t.Fatalf("unexpected JSON response %d: %s", recJSON.Code, recJSON.Body.String())
	}
}
