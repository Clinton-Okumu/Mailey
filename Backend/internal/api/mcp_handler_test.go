package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
)

func mcpTestServer(t *testing.T) (*httptest.Server, string) {
	t.Helper()
	secret := []byte("mcp-test-secret")
	users := &mockUserStore{user: &store.User{ID: "user-1", Email: "dev@example.com", Plan: "free"}}
	keys := &mockKeyStore{}
	h := NewMCPHandler(users, keys, nil, nil, discardLogger())
	auth := middleware.NewAuthMiddleware(secret, users)
	srv := httptest.NewServer(auth.RequireAuth(http.HandlerFunc(h.Handle)))
	t.Cleanup(srv.Close)
	tok, err := tokens.SignSessionJWT(secret, "user-1", "dev@example.com", 0, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	return srv, tok
}

func postMCP(t *testing.T, srv *httptest.Server, token, body string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json, text/event-stream")
	req.Header.Set("Authorization", "Bearer "+token)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func TestMCPInitializeListToolsAndPing(t *testing.T) {
	srv, tok := mcpTestServer(t)

	resp := postMCP(t, srv, tok, `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}`)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200, got %d", resp.StatusCode)
	}
	var initResp struct {
		Result struct {
			ProtocolVersion string         `json:"protocolVersion"`
			Capabilities    map[string]any `json:"capabilities"`
			ServerInfo      map[string]any `json:"serverInfo"`
		} `json:"result"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&initResp); err != nil {
		t.Fatal(err)
	}
	if initResp.Result.ProtocolVersion != "2025-03-26" {
		t.Fatalf("unexpected protocol version: %q", initResp.Result.ProtocolVersion)
	}
	if _, ok := initResp.Result.Capabilities["tools"]; !ok {
		t.Fatalf("expected tools capability")
	}

	// Notifications return 202 with no body.
	note := postMCP(t, srv, tok, `{"jsonrpc":"2.0","method":"notifications/initialized"}`)
	note.Body.Close()
	if note.StatusCode != http.StatusAccepted {
		t.Fatalf("expected 202 for notification, got %d", note.StatusCode)
	}

	// tools/list exposes the core tools.
	listResp := postMCP(t, srv, tok, `{"jsonrpc":"2.0","id":2,"method":"tools/list"}`)
	defer listResp.Body.Close()
	var list struct {
		Result struct {
			Tools []mcpTool `json:"tools"`
		} `json:"result"`
	}
	if err := json.NewDecoder(listResp.Body).Decode(&list); err != nil {
		t.Fatal(err)
	}
	names := map[string]bool{}
	for _, tool := range list.Result.Tools {
		names[tool.Name] = true
	}
	for _, want := range []string{"list_forms", "create_form", "list_submissions", "list_leads", "update_lead", "track_submission_as_lead"} {
		if !names[want] {
			t.Fatalf("missing tool %q", want)
		}
	}

	// ping
	ping := postMCP(t, srv, tok, `{"jsonrpc":"2.0","id":3,"method":"ping"}`)
	defer ping.Body.Close()
	if ping.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for ping, got %d", ping.StatusCode)
	}

	// Unauthenticated requests are rejected by auth middleware.
	unauthReq, _ := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"ping"}`))
	unauthResp, err := http.DefaultClient.Do(unauthReq)
	if err != nil {
		t.Fatal(err)
	}
	unauthResp.Body.Close()
	if unauthResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 without auth, got %d", unauthResp.StatusCode)
	}
}

func TestMCPToolsCallGetAccountAndListForms(t *testing.T) {
	srv, tok := mcpTestServer(t)

	resp := postMCP(t, srv, tok, `{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"get_account","arguments":{}}}`)
	defer resp.Body.Close()
	var call struct {
		Result mcpToolCallResult `json:"result"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&call); err != nil {
		t.Fatal(err)
	}
	if call.Result.IsError || len(call.Result.Content) == 0 || !strings.Contains(call.Result.Content[0].Text, "dev@example.com") {
		t.Fatalf("unexpected get_account result: %+v", call.Result)
	}

	formsResp := postMCP(t, srv, tok, `{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"list_forms","arguments":{}}}`)
	defer formsResp.Body.Close()
	var formsCall struct {
		Result mcpToolCallResult `json:"result"`
	}
	if err := json.NewDecoder(formsResp.Body).Decode(&formsCall); err != nil {
		t.Fatal(err)
	}
	if formsCall.Result.IsError || !strings.Contains(formsCall.Result.Content[0].Text, `"forms"`) {
		t.Fatalf("unexpected list_forms result: %+v", formsCall.Result)
	}

	// Unknown tool returns a tool error, not a protocol failure.
	badResp := postMCP(t, srv, tok, `{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"nope","arguments":{}}}`)
	defer badResp.Body.Close()
	if badResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for tool-level error, got %d", badResp.StatusCode)
	}
}
