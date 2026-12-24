package api

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/tokens"
)

type fakeAPITokenStore struct {
	byHash map[string]*store.APIToken
	nextID int
}

func newFakeAPITokenStore() *fakeAPITokenStore {
	return &fakeAPITokenStore{byHash: map[string]*store.APIToken{}}
}

func (f *fakeAPITokenStore) CreateAPIToken(_ context.Context, tok *store.APIToken) error {
	f.nextID++
	tok.ID = fmt.Sprintf("tok-%d", f.nextID)
	if tok.CreatedAt.IsZero() {
		tok.CreatedAt = time.Now().UTC()
	}
	cp := *tok
	f.byHash[tok.TokenHash] = &cp
	return nil
}

func (f *fakeAPITokenStore) ListAPITokens(_ context.Context, userID string) ([]*store.APIToken, error) {
	list := []*store.APIToken{}
	for _, tok := range f.byHash {
		if tok.UserID == userID && tok.RevokedAt == nil {
			cp := *tok
			list = append(list, &cp)
		}
	}
	return list, nil
}

func (f *fakeAPITokenStore) RevokeAPIToken(_ context.Context, userID, tokenID string) error {
	for _, tok := range f.byHash {
		if tok.ID == tokenID && tok.UserID == userID {
			now := time.Now().UTC()
			tok.RevokedAt = &now
			return nil
		}
	}
	return store.ErrNotFound
}

func (f *fakeAPITokenStore) GetAPITokenByHash(_ context.Context, hash string) (*store.APIToken, string, error) {
	tok, ok := f.byHash[hash]
	if !ok {
		return nil, "", store.ErrNotFound
	}
	cp := *tok
	return &cp, "dev@example.com", nil
}

func (f *fakeAPITokenStore) TouchAPIToken(_ context.Context, _ string) error { return nil }

func mcpTestServer(t *testing.T) (*httptest.Server, string) {
	t.Helper()
	secret := []byte("mcp-test-secret")
	users := &mockUserStore{user: &store.User{ID: "user-1", Email: "dev@example.com", Plan: "free"}}
	keys := &mockKeyStore{}
	h := NewMCPHandler(users, keys, nil, nil, discardLogger())
	auth := middleware.NewAuthMiddleware(secret, users).WithAPITokens(newFakeAPITokenStore())
	srv := httptest.NewServer(auth.RequireMCPAuthorization(http.HandlerFunc(h.Handle)))
	t.Cleanup(srv.Close)
	tok, err := tokens.SignSessionJWT(secret, "user-1", "dev@example.com", 0, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	return srv, tok
}

func mcpTestServerWithScope(t *testing.T, scope string, fake *fakeAPITokenStore) (*httptest.Server, string) {
	t.Helper()
	users := &mockUserStore{user: &store.User{ID: "user-1", Email: "dev@example.com", Plan: "free"}}
	h := NewMCPHandler(users, &mockKeyStore{}, nil, nil, discardLogger())
	auth := middleware.NewAuthMiddleware([]byte("mcp-test-secret"), users).WithAPITokens(fake)
	srv := httptest.NewServer(auth.RequireMCPAuthorization(http.HandlerFunc(h.Handle)))
	t.Cleanup(srv.Close)

	plain, hash, prefix, err := tokens.GenerateAPIToken()
	if err != nil {
		t.Fatal(err)
	}
	if err := fake.CreateAPIToken(context.Background(), &store.APIToken{
		UserID: "user-1", Name: "test", TokenHash: hash, TokenPrefix: prefix, Scope: scope,
	}); err != nil {
		t.Fatal(err)
	}
	return srv, plain
}

func callMCPTool(t *testing.T, srv *httptest.Server, token, tool, args string) mcpToolCallResult {
	t.Helper()
	body := fmt.Sprintf(`{"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":%q,"arguments":%s}}`, tool, args)
	resp := postMCP(t, srv, token, body)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 from tools/call, got %d", resp.StatusCode)
	}
	var decoded struct {
		Result mcpToolCallResult `json:"result"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&decoded); err != nil {
		t.Fatal(err)
	}
	return decoded.Result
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

func TestMCPReadTokenCannotWriteOrDelete(t *testing.T) {
	fake := newFakeAPITokenStore()
	srv, plain := mcpTestServerWithScope(t, store.APITokenScopeRead, fake)

	listResp := postMCP(t, srv, plain, `{"jsonrpc":"2.0","id":2,"method":"tools/list"}`)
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
	if !names["list_leads"] {
		t.Fatalf("read token should see list_leads")
	}
	if names["create_form"] || names["delete_form"] {
		t.Fatalf("read token must not see write/manage tools, got %v", names)
	}

	result := callMCPTool(t, srv, plain, "create_form", `{"label":"Nope"}`)
	if !result.IsError || !strings.Contains(result.Content[0].Text, `requires "write" scope`) {
		t.Fatalf("expected write-scope error, got %+v", result)
	}

	result = callMCPTool(t, srv, plain, "get_account", `{}`)
	if result.IsError {
		t.Fatalf("read token should allow get_account: %+v", result)
	}
}

func TestMCPDestructiveToolsRequireConfirm(t *testing.T) {
	fake := newFakeAPITokenStore()
	srv, plain := mcpTestServerWithScope(t, store.APITokenScopeManage, fake)

	result := callMCPTool(t, srv, plain, "delete_form", `{"key_id":"key-1"}`)
	if !result.IsError || !strings.Contains(result.Content[0].Text, "confirm_destructive=true") {
		t.Fatalf("expected confirm error, got %+v", result)
	}

	result = callMCPTool(t, srv, plain, "delete_form", `{"key_id":"key-1","confirm_destructive":true}`)
	if result.IsError {
		t.Fatalf("expected confirmed delete to succeed (mock store), got %+v", result)
	}
}

func TestAPITokenCreateListRevoke(t *testing.T) {
	secret := []byte("token-test-secret")
	users := &mockUserStore{user: &store.User{ID: "user-1", Email: "dev@example.com"}}
	fake := newFakeAPITokenStore()
	h := NewAPITokenHandler(fake, discardLogger())
	auth := middleware.NewAuthMiddleware(secret, users)
	mux := http.NewServeMux()
	mux.HandleFunc("POST /", h.HandleCreateAPIToken)
	mux.HandleFunc("DELETE /{id}", h.HandleRevokeAPIToken)
	mux.HandleFunc("/", h.HandleListAPITokens)
	srv := httptest.NewServer(auth.RequireAuth(mux))
	defer srv.Close()

	jwtTok, err := tokens.SignSessionJWT(secret, "user-1", "dev@example.com", 0, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	do := func(method, body string) (*http.Response, string) {
		t.Helper()
		req, _ := http.NewRequest(method, srv.URL, strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+jwtTok)
		req.Header.Set("Content-Type", "application/json")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		var buf strings.Builder
		_, _ = io.Copy(&buf, resp.Body)
		return resp, buf.String()
	}

	resp, body := do(http.MethodPost, `{"name":"Cursor","scope":"read","expires_in_days":30}`)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", resp.StatusCode, body)
	}
	var created struct {
		Token    string         `json:"token"`
		APIToken store.APIToken `json:"api_token"`
	}
	if err := json.Unmarshal([]byte(body), &created); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(created.Token, tokens.APITokenPrefix) {
		t.Fatalf("expected ml_tok_ token, got %q", created.Token)
	}
	if created.APIToken.Scope != "read" || created.APIToken.ID == "" {
		t.Fatalf("unexpected created token: %+v", created.APIToken)
	}
	for _, stored := range fake.byHash {
		if stored.TokenHash == created.Token {
			t.Fatalf("plaintext token must never be stored")
		}
	}

	resp, body = do(http.MethodGet, "")
	if resp.StatusCode != http.StatusOK || !strings.Contains(body, `"token_prefix"`) || strings.Contains(body, created.Token) {
		t.Fatalf("list must show prefix but never plaintext: %d %s", resp.StatusCode, body)
	}

	req, _ := http.NewRequest(http.MethodDelete, srv.URL+"/"+created.APIToken.ID, nil)
	req.Header.Set("Authorization", "Bearer "+jwtTok)
	revokeResp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	revokeResp.Body.Close()
	if revokeResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on revoke, got %d", revokeResp.StatusCode)
	}
	resp, body = do(http.MethodGet, "")
	if strings.Contains(body, created.APIToken.ID) {
		t.Fatalf("revoked token should not be listed: %s", body)
	}
}
