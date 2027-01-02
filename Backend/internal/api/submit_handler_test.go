package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/ai"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/mailer"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
)

type mockKeyStore struct {
	key            *store.AccessKeyWithOwner
	lookupCalls    int
	incrementCalls int
	decrementCalls int
	resetCalls     int
	allowIncrement bool
}

func (m *mockKeyStore) CreateKey(context.Context, *store.AccessKey) error { return nil }
func (m *mockKeyStore) ListKeysByUser(context.Context, string) ([]*store.AccessKey, error) {
	return nil, nil
}
func (m *mockKeyStore) GetKeyByID(context.Context, string, string) (*store.AccessKey, error) {
	return nil, nil
}
func (m *mockKeyStore) UpdateKey(context.Context, string, string, store.KeyUpdate) (*store.AccessKey, error) {
	return nil, nil
}
func (m *mockKeyStore) RotatePublicKey(context.Context, string, string, string) (*store.AccessKey, error) {
	return nil, nil
}
func (m *mockKeyStore) DeleteKey(context.Context, string, string) error { return nil }
func (m *mockKeyStore) GetKeyForSubmission(_ context.Context, publicKey string) (*store.AccessKeyWithOwner, error) {
	m.lookupCalls++
	if m.key == nil || m.key.PublicKey != publicKey {
		return nil, store.ErrNotFound
	}
	copyKey := *m.key
	return &copyKey, nil
}
func (m *mockKeyStore) ResetUserQuotaIfExpired(context.Context, string) (bool, error) {
	m.resetCalls++
	if m.key != nil {
		m.key.OwnerMonthlyCount = 0
		m.key.MonthlyCount = 0
	}
	return true, nil
}
func (m *mockKeyStore) IncrementUserQuota(context.Context, string) (bool, error) {
	m.incrementCalls++
	if !m.allowIncrement {
		return false, nil
	}
	if m.key != nil {
		m.key.OwnerMonthlyCount++
	}
	return true, nil
}
func (m *mockKeyStore) DecrementUserQuota(context.Context, string) error {
	m.decrementCalls++
	if m.key != nil && m.key.OwnerMonthlyCount > 0 {
		m.key.OwnerMonthlyCount--
	}
	return nil
}
func (m *mockKeyStore) IncrementKeyUsage(context.Context, string) error {
	if m.key != nil {
		m.key.MonthlyCount++
	}
	return nil
}
func (m *mockKeyStore) DecrementKeyUsage(context.Context, string) error {
	if m.key != nil && m.key.MonthlyCount > 0 {
		m.key.MonthlyCount--
	}
	return nil
}

type mockMailer struct {
	sent []mailer.EmailMessage
	err  error
}

func (m *mockMailer) Send(_ context.Context, msg mailer.EmailMessage) error {
	if m.err != nil {
		return m.err
	}
	m.sent = append(m.sent, msg)
	return nil
}

type mockClassifier struct {
	res ai.Classification
	err error
}

func (m *mockClassifier) Classify(context.Context, string, []ai.Field) (ai.Classification, error) {
	return m.res, m.err
}

func discardLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

func baseKey() *store.AccessKeyWithOwner {
	return &store.AccessKeyWithOwner{
		AccessKey: store.AccessKey{
			ID:             "key-1",
			UserID:         "user-1",
			Label:          "Portfolio Contact",
			PublicKey:      "ml_live_test123",
			RecipientEmail: "owner@example.com",
			AllowedDomains: []string{"example.com", "*.example.org"},
			MonthlyCount:   0,
			MonthlyLimit:   250,
			LastResetAt:    time.Now(),
			IsActive:       true,
		},
		OwnerEmailVerified: true,
		OwnerPlan:          "free",
		OwnerMonthlyCount:  0,
		OwnerMonthlyLimit:  250,
		OwnerQuotaResetAt:  time.Now(),
	}
}

func TestSubmitHoneypotSilentlySucceeds(t *testing.T) {
	ks := &mockKeyStore{key: baseKey(), allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	body := `{"accessKey":"ml_live_test123","honeypot":"i am a bot","message":"buy now"}`
	req := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if ks.lookupCalls != 0 || ks.incrementCalls != 0 || len(mp.sent) != 0 {
		t.Fatalf("honeypot should not touch DB or mailer (lookup=%d inc=%d sent=%d)", ks.lookupCalls, ks.incrementCalls, len(mp.sent))
	}
}

func TestSubmitRejectsUnverifiedOwner(t *testing.T) {
	k := baseKey()
	k.OwnerEmailVerified = false
	ks := &mockKeyStore{key: k, allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	body := `{"accessKey":"ml_live_test123","email":"visitor@site.com","message":"hello"}`
	req := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", "https://example.com")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", rec.Code)
	}
	if len(mp.sent) != 0 {
		t.Fatalf("expected 0 emails sent, got %d", len(mp.sent))
	}
}

func TestSubmitDomainLockAndOpenRedirectProtection(t *testing.T) {
	ks := &mockKeyStore{key: baseKey(), allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	// Disallowed Origin -> 403
	req := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(`{"accessKey":"ml_live_test123","message":"hi"}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", "https://evil.com")
	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for disallowed domain, got %d", rec.Code)
	}

	// Allowed Origin but foreign redirectTo -> 400
	req2 := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(`{"accessKey":"ml_live_test123","redirectTo":"https://phishing.com/steal","message":"hi"}`))
	req2.Header.Set("Content-Type", "application/json")
	req2.Header.Set("Accept", "application/json")
	req2.Header.Set("Origin", "https://sub.example.org")
	rec2 := httptest.NewRecorder()
	h.HandleSubmit(rec2, req2)
	if rec2.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for open redirect, got %d", rec2.Code)
	}
}

func TestSubmitHappyPathEscapesHTMLAndSetsReplyTo(t *testing.T) {
	ks := &mockKeyStore{key: baseKey(), allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	form := url.Values{}
	form.Set("accessKey", "ml_live_test123")
	form.Set("subject", "Project Inquiry")
	form.Set("email", "Alice@Example.com")
	form.Set("message", `<script>alert("xss")</script>`)
	form.Set("redirectTo", "https://example.com/thanks")

	req := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Origin", "https://example.com")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusFound {
		t.Fatalf("expected 302 redirect, got %d", rec.Code)
	}
	if loc := rec.Header().Get("Location"); loc != "https://example.com/thanks" {
		t.Fatalf("unexpected redirect location: %q", loc)
	}
	if len(mp.sent) != 1 {
		t.Fatalf("expected 1 email sent, got %d", len(mp.sent))
	}
	msg := mp.sent[0]
	if msg.ReplyTo != "alice@example.com" {
		t.Fatalf("expected reply-to alice@example.com, got %q", msg.ReplyTo)
	}
	if strings.Contains(msg.HTML, "<script>") {
		t.Fatalf("expected HTML to be escaped, got unescaped script tag")
	}
	if strings.Contains(msg.HTML, "ml_live_test123") {
		t.Fatalf("expected reserved field accessKey to be excluded from email body")
	}
}

func TestSubmitFieldLimitExcludesMagicFields(t *testing.T) {
	ks := &mockKeyStore{key: baseKey(), allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	payload := map[string]string{
		"accessKey":  "ml_live_test123",
		"subject":    "Project Inquiry",
		"replyTo":    "visitor@example.com",
		"redirectTo": "https://example.com/thanks",
		"honeypot":   "",
		"_gotcha":    "",
	}
	for i := 0; i < maxFormFields; i++ {
		payload[fmt.Sprintf("field_%02d", i)] = fmt.Sprintf("value %d", i)
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}

	req := httptest.NewRequest(http.MethodPost, "/submit", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", "https://example.com")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 with %d real fields + magic fields, got %d: %s", maxFormFields, rec.Code, rec.Body.String())
	}
	if len(mp.sent) != 1 {
		t.Fatalf("expected 1 email sent, got %d", len(mp.sent))
	}
}

func TestSubmitFieldLimitCountsRealFields(t *testing.T) {
	ks := &mockKeyStore{key: baseKey(), allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	payload := map[string]string{
		"accessKey": "ml_live_test123",
		"subject":   "Too Many",
		"honeypot":  "",
	}
	for i := 0; i < maxFormFields+1; i++ {
		payload[fmt.Sprintf("field_%02d", i)] = fmt.Sprintf("value %d", i)
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}

	req := httptest.NewRequest(http.MethodPost, "/submit", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", "https://example.com")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for %d real fields, got %d: %s", maxFormFields+1, rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "Too many form fields.") {
		t.Fatalf("unexpected error body: %s", rec.Body.String())
	}
	if ks.incrementCalls != 0 || len(mp.sent) != 0 {
		t.Fatalf("must not increment quota or send mail when field limit exceeded")
	}
}

func TestSubmitFieldLimitCountsEmptyValuedFields(t *testing.T) {
	ks := &mockKeyStore{key: baseKey(), allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	payload := map[string]string{"accessKey": "ml_live_test123"}
	for i := 0; i < maxFormFields; i++ {
		payload[fmt.Sprintf("field_%02d", i)] = fmt.Sprintf("value %d", i)
	}
	// One extra non-magic key with an empty value still counts as a field.
	payload["empty_field"] = ""
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}

	req := httptest.NewRequest(http.MethodPost, "/submit", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", "https://example.com")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 when empty-valued key pushes count over limit, got %d: %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "Too many form fields.") {
		t.Fatalf("unexpected error body: %s", rec.Body.String())
	}
}

func TestSubmitAISpamDropsWithoutBurningQuota(t *testing.T) {
	k := baseKey()
	k.AIEnabled = true
	ks := &mockKeyStore{key: k, allowIncrement: true}
	mp := &mockMailer{}
	cl := &mockClassifier{res: ai.Classification{IsSpam: true}}
	h := NewSubmitHandler(ks, nil, nil, mp, cl, nil, discardLogger())

	body := bytes.NewBufferString(`{"accessKey":"ml_live_test123","message":"free crypto signals"}`)
	req := httptest.NewRequest(http.MethodPost, "/submit", body)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", "https://example.com")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on silent spam drop, got %d", rec.Code)
	}
	if ks.incrementCalls != 0 || len(mp.sent) != 0 {
		t.Fatalf("spam drop should not increment quota or send email (inc=%d sent=%d)", ks.incrementCalls, len(mp.sent))
	}
}

func TestSubmitAIFailOpenAndMailerRollback(t *testing.T) {
	k := baseKey()
	k.AIEnabled = true
	ks := &mockKeyStore{key: k, allowIncrement: true}
	mp := &mockMailer{err: errors.New("resend 503")}
	cl := &mockClassifier{err: context.DeadlineExceeded}
	h := NewSubmitHandler(ks, nil, nil, mp, cl, nil, discardLogger())

	payload, _ := json.Marshal(map[string]string{
		"accessKey": "ml_live_test123",
		"message":   "real customer message",
	})
	req := httptest.NewRequest(http.MethodPost, "/submit", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", "https://example.com")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusBadGateway {
		t.Fatalf("expected 502 when mailer fails, got %d", rec.Code)
	}
	if ks.incrementCalls != 1 || ks.decrementCalls != 1 {
		t.Fatalf("expected 1 increment and 1 rollback decrement, got inc=%d dec=%d", ks.incrementCalls, ks.decrementCalls)
	}
}

func TestSanitizeSingleLineTruncatesValidUTF8(t *testing.T) {
	input := strings.Repeat("é", 250) + "\r\nline"
	got := sanitizeSingleLine(input)

	if !utf8.ValidString(got) {
		t.Fatalf("expected valid UTF-8 after truncation, got invalid bytes")
	}
	if n := utf8.RuneCountInString(got); n > 200 {
		t.Fatalf("expected at most 200 runes, got %d", n)
	}
	if strings.ContainsAny(got, "\r\n") {
		t.Fatalf("expected CR/LF to be stripped, got %q", got)
	}
}

func TestGenerateSubmissionReferenceUsesFormNamePrefix(t *testing.T) {
	cases := []struct {
		label  string
		prefix string
	}{
		{"Contact form", "CF"},
		{"Portfolio Contact", "PC"},
		{"Support", "SUP"},
		{"Customer Support Form", "CSF"},
		{"", "MJ"},
	}
	for _, tc := range cases {
		ref := generateSubmissionReference(tc.label)
		if !strings.HasPrefix(ref, tc.prefix+"-") {
			t.Fatalf("label %q: expected prefix %q, got %q", tc.label, tc.prefix+"-", ref)
		}
		parts := strings.Split(ref, "-")
		if len(parts) != 2 || len(parts[1]) != 8 {
			t.Fatalf("label %q: expected PREFIX-XXXXXXXX reference, got %q", tc.label, ref)
		}
	}
}

func TestSubmitFormatsFieldsWithCanonicalOrderAndEmailRow(t *testing.T) {
	ks := &mockKeyStore{key: baseKey(), allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	body := `{"accessKey":"ml_live_test123","full_name":"Alice Doe","email":"Alice@Example.com","phone_number":"","company_name":"Acme","message":"Need a quote"}`
	req := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", "https://example.com")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	if len(mp.sent) != 1 {
		t.Fatalf("expected 1 email, got %d", len(mp.sent))
	}
	msg := mp.sent[0]
	if !strings.HasPrefix(msg.Subject, "New submission from Alice Doe — Portfolio Contact · #PC-") {
		t.Fatalf("unexpected derived subject: %q", msg.Subject)
	}
	if !strings.Contains(msg.HTML, ">Reference<") || !strings.Contains(msg.HTML, "PC-") {
		t.Fatalf("expected Reference block in email body")
	}
	if msg.ReplyTo != "alice@example.com" {
		t.Fatalf("unexpected reply-to: %q", msg.ReplyTo)
	}
	if !strings.Contains(msg.HTML, ">Full Name<") || !strings.Contains(msg.HTML, ">Email<") {
		t.Fatalf("expected humanized labels in email body")
	}
	if strings.Contains(msg.HTML, "full_name") || strings.Contains(msg.HTML, "company_name") {
		t.Fatalf("expected raw field keys to be hidden in favor of labels")
	}
	if strings.Contains(msg.HTML, "Phone Number") {
		t.Fatalf("expected empty field to be skipped")
	}
	if !strings.Contains(msg.HTML, "Alice@Example.com") {
		t.Fatalf("expected sender email value in field table")
	}
	order := []string{"Full Name", "Email", "Company Name", "Message"}
	last := -1
	for _, label := range order {
		idx := strings.Index(msg.HTML, ">"+label+"<")
		if idx == -1 {
			t.Fatalf("missing field label %q", label)
		}
		if idx < last {
			t.Fatalf("field %q out of order", label)
		}
		last = idx
	}
	if !strings.Contains(msg.Text, "Full Name\nAlice Doe") {
		t.Fatalf("expected plain-text email to use humanized labels, got:\n%s", msg.Text)
	}
}

func TestSubmitReplyToMagicFieldIsShownAsEmailRow(t *testing.T) {
	ks := &mockKeyStore{key: baseKey(), allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	body := `{"accessKey":"ml_live_test123","replyTo":"Bob@Example.com","message":"Hi there"}`
	req := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", "https://example.com")

	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	msg := mp.sent[0]
	if msg.ReplyTo != "bob@example.com" {
		t.Fatalf("unexpected reply-to: %q", msg.ReplyTo)
	}
	if !strings.Contains(msg.HTML, ">Email<") || !strings.Contains(msg.HTML, "bob@example.com") {
		t.Fatalf("expected replyTo magic field to surface as Email row")
	}
}

func TestHumanizeFieldLabel(t *testing.T) {
	cases := map[string]string{
		"full_name":    "Full Name",
		"yourEmail":    "Your Email",
		"phone-number": "Phone Number",
		"message":      "Message",
		"company":      "Company",
	}
	for in, want := range cases {
		if got := humanizeFieldLabel(in); got != want {
			t.Errorf("humanizeFieldLabel(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestSubmitUsesAccountWideQuota(t *testing.T) {
	// Account at its shared limit -> blocked even though this form has no usage.
	k := baseKey()
	k.AllowedDomains = nil
	k.OwnerMonthlyCount = 250
	k.OwnerMonthlyLimit = 250
	k.MonthlyCount = 0
	ks := &mockKeyStore{key: k, allowIncrement: true}
	mp := &mockMailer{}
	h := NewSubmitHandler(ks, nil, nil, mp, nil, nil, discardLogger())

	req := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(`{"accessKey":"ml_live_test123","message":"hi"}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	rec := httptest.NewRecorder()
	h.HandleSubmit(rec, req)

	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 when account quota reached, got %d: %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "account") {
		t.Fatalf("expected account-wide quota message, got %s", rec.Body.String())
	}
	if ks.incrementCalls != 0 || len(mp.sent) != 0 {
		t.Fatalf("must not increment quota or send mail when account quota is exhausted")
	}

	// Below limit: one submission increments both account quota and form counter.
	k2 := baseKey()
	k2.AllowedDomains = nil
	ks2 := &mockKeyStore{key: k2, allowIncrement: true}
	mp2 := &mockMailer{}
	h2 := NewSubmitHandler(ks2, nil, nil, mp2, nil, nil, discardLogger())
	req2 := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(`{"accessKey":"ml_live_test123","message":"hi"}`))
	req2.Header.Set("Content-Type", "application/json")
	req2.Header.Set("Accept", "application/json")
	rec2 := httptest.NewRecorder()
	h2.HandleSubmit(rec2, req2)
	if rec2.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec2.Code, rec2.Body.String())
	}
	if ks2.key.OwnerMonthlyCount != 1 || ks2.key.MonthlyCount != 1 {
		t.Fatalf("expected account and form counters incremented, got owner=%d form=%d", ks2.key.OwnerMonthlyCount, ks2.key.MonthlyCount)
	}

	// Mail failure rolls back both counters.
	k3 := baseKey()
	k3.AllowedDomains = nil
	ks3 := &mockKeyStore{key: k3, allowIncrement: true}
	h3 := NewSubmitHandler(ks3, nil, nil, &mockMailer{err: errors.New("boom")}, nil, nil, discardLogger())
	req3 := httptest.NewRequest(http.MethodPost, "/submit", strings.NewReader(`{"accessKey":"ml_live_test123","message":"hi"}`))
	req3.Header.Set("Content-Type", "application/json")
	req3.Header.Set("Accept", "application/json")
	rec3 := httptest.NewRecorder()
	h3.HandleSubmit(rec3, req3)
	if rec3.Code != http.StatusBadGateway {
		t.Fatalf("expected 502 on mail failure, got %d", rec3.Code)
	}
	if ks3.key.OwnerMonthlyCount != 0 || ks3.key.MonthlyCount != 0 {
		t.Fatalf("expected rollback of both counters, got owner=%d form=%d", ks3.key.OwnerMonthlyCount, ks3.key.MonthlyCount)
	}
}

func TestFormatSubmittedAtUsesAccountTimezone(t *testing.T) {
	ts := time.Date(2026, 12, 29, 12, 30, 0, 0, time.UTC)
	if got := formatSubmittedAt(ts, "Africa/Nairobi"); !strings.Contains(got, "EAT") {
		t.Fatalf("expected East Africa Time label, got %q", got)
	}
	if got := formatSubmittedAt(ts, "America/New_York"); !strings.Contains(got, "EST") {
		t.Fatalf("expected Eastern Time label, got %q", got)
	}
	if got := formatSubmittedAt(ts, "UTC"); got != "29 Dec 2026, 12:30 UTC" {
		t.Fatalf("expected UTC formatting, got %q", got)
	}
	if got := formatSubmittedAt(ts, ""); got != "29 Dec 2026, 12:30 UTC" {
		t.Fatalf("expected UTC fallback for empty timezone, got %q", got)
	}
	if got := formatSubmittedAt(ts, "Not/AZone"); got != "29 Dec 2026, 12:30 UTC" {
		t.Fatalf("expected UTC fallback for invalid timezone, got %q", got)
	}
}
