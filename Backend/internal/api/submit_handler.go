package api

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"sort"
	"strings"
	"time"
	"unicode"

	"github.com/Clinton-Okumu/Mailey/Backend/internal/ai"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/mailer"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/middleware"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/store"
	"github.com/Clinton-Okumu/Mailey/Backend/internal/utils"
)

const maxSubmissionBodyBytes = 128 * 1024 // 128 KB
const maxFormFields = 50                  // max non-magic form fields per submission

var reservedFields = map[string]struct{}{
	"accesskey":  {},
	"subject":    {},
	"redirectto": {},
	"honeypot":   {},
	"_gotcha":    {},
	"replyto":    {},
}

type SubmitHandler struct {
	keys        store.KeyStore
	submissions store.SubmissionStore
	leads       store.LeadStore
	mailer      mailer.MailProvider
	classifier  ai.Classifier
	keyLimiter  *middleware.KeyedRateLimiter
	logger      *slog.Logger
}

func NewSubmitHandler(
	keys store.KeyStore,
	submissions store.SubmissionStore,
	leads store.LeadStore,
	mailProvider mailer.MailProvider,
	classifier ai.Classifier,
	keyLimiter *middleware.KeyedRateLimiter,
	logger *slog.Logger,
) *SubmitHandler {
	if classifier == nil {
		classifier = ai.NoopClassifier{}
	}
	return &SubmitHandler{
		keys:        keys,
		submissions: submissions,
		leads:       leads,
		mailer:      mailProvider,
		classifier:  classifier,
		keyLimiter:  keyLimiter,
		logger:      logger,
	}
}

// HandleSubmit executes the 10-step Mailey POST /submit pipeline.
func (h *SubmitHandler) HandleSubmit(w http.ResponseWriter, r *http.Request) {
	// 1. Body Size Cap & Payload Parsing
	r.Body = http.MaxBytesReader(w, r.Body, maxSubmissionBodyBytes)
	payload, err := parseSubmissionPayload(r)
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			utils.WriteSubmissionError(w, r, http.StatusRequestEntityTooLarge, "Submission payload exceeds the 128 KB limit.")
			return
		}
		utils.WriteSubmissionError(w, r, http.StatusBadRequest, "Unable to parse form payload.")
		return
	}

	if countFormFields(payload) > maxFormFields {
		utils.WriteSubmissionError(w, r, http.StatusBadRequest, "Too many form fields.")
		return
	}

	// 2. Honeypot Check (silently succeed without touching DB or Resend quota)
	if strings.TrimSpace(getFieldFold(payload, "honeypot")) != "" ||
		strings.TrimSpace(getFieldFold(payload, "_gotcha")) != "" {
		h.respondSuccess(w, r, "")
		return
	}

	// 3. Key & Verification Check
	accessKey := strings.TrimSpace(getFieldFold(payload, "accessKey"))
	if accessKey == "" {
		utils.WriteSubmissionError(w, r, http.StatusBadRequest, "Missing accessKey field.")
		return
	}

	if h.keyLimiter != nil && !h.keyLimiter.Allow(accessKey) {
		w.Header().Set("Retry-After", "60")
		utils.WriteSubmissionError(w, r, http.StatusTooManyRequests, "Rate limit exceeded for this form. Please try again shortly.")
		return
	}

	keyRecord, err := h.keys.GetKeyForSubmission(r.Context(), accessKey)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			utils.WriteSubmissionError(w, r, http.StatusUnauthorized, "Invalid accessKey.")
			return
		}
		h.logger.Error("lookup access key failed", "error", err)
		utils.WriteSubmissionError(w, r, http.StatusInternalServerError, "Could not process submission.")
		return
	}

	if !keyRecord.IsActive {
		utils.WriteSubmissionError(w, r, http.StatusForbidden, "This access key is currently disabled.")
		return
	}
	if !keyRecord.OwnerEmailVerified {
		utils.WriteSubmissionError(w, r, http.StatusForbidden, "Form owner email is not verified yet.")
		return
	}
	if keyRecord.OwnerSuspended {
		utils.WriteSubmissionError(w, r, http.StatusForbidden, "This form is currently disabled.")
		return
	}

	// 4. Domain Lock Check
	sourceHost := extractRequestHost(r)
	if len(keyRecord.AllowedDomains) > 0 && !utils.DomainAllowed(sourceHost, keyRecord.AllowedDomains) {
		utils.WriteSubmissionError(w, r, http.StatusForbidden, "Submissions from this domain are not allowed.")
		return
	}

	// 5. Account-Wide Quota Pre-Check & Lazy 30-Day Reset
	// The monthly quota is shared by every form owned by the account.
	if keyRecord.OwnerQuotaResetAt.IsZero() || time.Since(keyRecord.OwnerQuotaResetAt) >= 30*24*time.Hour {
		reset, err := h.keys.ResetUserQuotaIfExpired(r.Context(), keyRecord.UserID)
		if err != nil {
			h.logger.Error("reset expired quota failed", "user_id", keyRecord.UserID, "error", err)
			utils.WriteSubmissionError(w, r, http.StatusInternalServerError, "Could not process submission.")
			return
		}
		if reset {
			keyRecord.OwnerMonthlyCount = 0
		}
	}
	if keyRecord.OwnerMonthlyCount >= keyRecord.OwnerMonthlyLimit {
		utils.WriteSubmissionError(w, r, http.StatusTooManyRequests, "Monthly submission quota reached for this account.")
		return
	}

	// 6. Redirect Validation & Reserved Magic Fields
	var validatedRedirect string
	if rawRedirect := strings.TrimSpace(getFieldFold(payload, "redirectTo")); rawRedirect != "" {
		validatedRedirect, err = utils.ValidateRedirectURL(rawRedirect, keyRecord.AllowedDomains)
		if err != nil {
			utils.WriteSubmissionError(w, r, http.StatusBadRequest, err.Error())
			return
		}
		// Without an allowed-domains list, only permit redirects back to the
		// submitting site's own host (when known) to avoid open redirects
		// from crafted cross-site auto-submitted forms.
		if len(keyRecord.AllowedDomains) == 0 && sourceHost != "" {
			if redirectHost := utils.ExtractHostname(validatedRedirect); redirectHost != "" && !strings.EqualFold(redirectHost, sourceHost) {
				utils.WriteSubmissionError(w, r, http.StatusBadRequest, "redirectTo must be on the same host as the form.")
				return
			}
		}
	}

	// 7. Reply-To Extraction (validated single email, no CR/LF)
	var replyTo string
	if candidate := strings.TrimSpace(getFieldFold(payload, "replyTo")); candidate != "" {
		if normalized, err := utils.NormalizeEmail(candidate); err == nil {
			replyTo = normalized
		}
	}
	if replyTo == "" {
		if candidate := strings.TrimSpace(getFieldFold(payload, "email")); candidate != "" {
			if normalized, err := utils.NormalizeEmail(candidate); err == nil {
				replyTo = normalized
			}
		}
	}

	// Collect non-reserved, non-empty fields in canonical order (name, email, phone, custom, message).
	fields := extractDisplayFields(payload)
	if replyTo != "" && strings.TrimSpace(getFieldFold(payload, "email")) == "" {
		// Reply-To came from the magic replyTo field; still surface it in the body.
		fields = append(fields, mailer.FormField{
			Name:  "email",
			Label: humanizeFieldLabel("email"),
			Value: replyTo,
		})
		sortFormFields(fields)
	}
	if len(fields) == 0 {
		utils.WriteSubmissionError(w, r, http.StatusBadRequest, "Submission contains no form fields.")
		return
	}

	subject := strings.TrimSpace(getFieldFold(payload, "subject"))
	if subject == "" {
		subject = defaultSubmissionSubject(payload, keyRecord.Label)
	}
	subject = sanitizeSingleLine(subject)

	// 8. Optional AI Triage (Opt-In, Fail-Open, 1.5s timeout)
	var intentBadge, replyDraft string
	if keyRecord.AIEnabled {
		aiFields := make([]ai.Field, len(fields))
		for i, f := range fields {
			aiFields[i] = ai.Field{Name: f.Name, Value: f.Value}
		}
		classification, aiErr := h.classifier.Classify(r.Context(), subject, aiFields)
		if aiErr != nil {
			// Fail-open: log and continue standard delivery.
			h.logger.Warn("ai triage failed or timed out; falling back to standard delivery", "key_id", keyRecord.ID, "error", aiErr)
		} else {
			if classification.IsSpam {
				// Record in spam folder without burning quota or sending email.
				h.saveSubmissionBestEffort(r.Context(), keyRecord, subject, replyTo, fields, true, "", "", sourceHost)
				h.logger.Info("ai triage dropped spam submission", "key_id", keyRecord.ID)
				h.respondSuccess(w, r, validatedRedirect)
				return
			}
			if classification.IntentTag != "" {
				intentBadge = classification.IntentTag
				subject = fmt.Sprintf("[%s] %s", classification.IntentTag, subject)
			}
			replyDraft = classification.ReplyDraft
		}
	}

	reference := generateSubmissionReference(keyRecord.Label)
	subject = withSubmissionReference(subject, reference)

	htmlBody, textBody, err := mailer.RenderSubmissionEmail(mailer.SubmissionTemplateData{
		FormLabel:   keyRecord.Label,
		Subject:     subject,
		Fields:      fields,
		ReplyTo:     replyTo,
		ReplyDraft:  replyDraft,
		SourceHost:  sourceHost,
		IntentBadge: intentBadge,
		SubmittedAt: formatSubmittedAt(time.Now(), keyRecord.OwnerTimezone),
		Reference:   reference,
	})
	if err != nil {
		h.logger.Error("render submission email failed", "key_id", keyRecord.ID, "error", err)
		utils.WriteSubmissionError(w, r, http.StatusInternalServerError, "Failed to format email.")
		return
	}

	// 9. Atomic Quota Commit & Dispatch
	committed, err := h.keys.IncrementUserQuota(r.Context(), keyRecord.UserID)
	if err != nil {
		h.logger.Error("increment quota failed", "user_id", keyRecord.UserID, "error", err)
		utils.WriteSubmissionError(w, r, http.StatusInternalServerError, "Could not process submission.")
		return
	}
	if !committed {
		utils.WriteSubmissionError(w, r, http.StatusTooManyRequests, "Monthly submission quota reached for this account.")
		return
	}
	// Per-form counter is for dashboard display only (no limit enforcement).
	if err := h.keys.IncrementKeyUsage(r.Context(), keyRecord.ID); err != nil {
		h.logger.Warn("increment per-form usage failed", "key_id", keyRecord.ID, "error", err)
	}

	err = h.mailer.Send(r.Context(), mailer.EmailMessage{
		To:           keyRecord.RecipientEmail,
		ReplyTo:      replyTo,
		Subject:      subject,
		HTML:         htmlBody,
		Text:         textBody,
		InlineImages: []mailer.InlineImage{mailer.LogoInlineImage()},
	})
	if err != nil {
		h.logger.Error("mail dispatch failed; rolling back quota", "key_id", keyRecord.ID, "error", err)
		rbCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		_ = h.keys.DecrementUserQuota(rbCtx, keyRecord.UserID)
		_ = h.keys.DecrementKeyUsage(rbCtx, keyRecord.ID)
		cancel()
		utils.WriteSubmissionError(w, r, http.StatusBadGateway, "Unable to deliver submission right now. Please try again.")
		return
	}

	// Persist received submission for the Inbox reader (best-effort).
	h.saveSubmissionBestEffort(r.Context(), keyRecord, subject, replyTo, fields, false, intentBadge, replyDraft, sourceHost)

	// 10. Respond
	h.respondSuccess(w, r, validatedRedirect)
}

func (h *SubmitHandler) saveSubmissionBestEffort(
	ctx context.Context,
	keyRecord *store.AccessKeyWithOwner,
	subject, replyTo string,
	fields []mailer.FormField,
	isSpam bool,
	intentTag, replyDraft, sourceHost string,
) {
	if h.submissions == nil {
		return
	}
	fieldMap := make(map[string]string, len(fields))
	for _, f := range fields {
		fieldMap[f.Name] = f.Value
	}
	sub := &store.Submission{
		AccessKeyID:  keyRecord.ID,
		FormLabel:    keyRecord.Label,
		UserID:       keyRecord.UserID,
		Subject:      subject,
		SenderEmail:  replyTo,
		Fields:       fieldMap,
		IsSpam:       isSpam,
		IsRead:       false,
		AIIntentTag:  intentTag,
		AIReplyDraft: replyDraft,
		SourceHost:   sourceHost,
	}
	if err := h.submissions.CreateSubmission(ctx, sub); err != nil {
		h.logger.Warn("failed to store submission for inbox", "key_id", keyRecord.ID, "error", err)
		return
	}
	if !isSpam && keyRecord.AutoTrackLeads && h.leads != nil {
		senderName := getFieldFold(fieldMap, "name")
		if senderName == "" {
			senderName = getFieldFold(fieldMap, "full_name")
		}
		if senderName == "" {
			senderName = getFieldFold(fieldMap, "fullName")
		}
		senderMessage := getFieldFold(fieldMap, "message")
		if senderMessage == "" {
			senderMessage = getFieldFold(fieldMap, "comments")
		}
		if senderMessage == "" {
			senderMessage = getFieldFold(fieldMap, "details")
		}
		subID := sub.ID
		var submissionCreated *time.Time
		if !sub.CreatedAt.IsZero() {
			t := sub.CreatedAt
			submissionCreated = &t
		}
		_ = h.leads.CreateLead(ctx, &store.Lead{
			UserID:              keyRecord.UserID,
			AccessKeyID:         keyRecord.ID,
			SubmissionID:        &subID,
			SubmissionCreatedAt: submissionCreated,
			Name:                senderName,
			Email:               replyTo,
			Subject:             subject,
			Message:             senderMessage,
			Stage:               "new",
		})
	}
}

func (h *SubmitHandler) respondSuccess(w http.ResponseWriter, r *http.Request, redirectTo string) {
	if utils.WantsJSON(r) {
		_ = utils.WriteJSON(w, http.StatusOK, utils.Envelope{
			"success": true,
			"message": "Form submitted successfully.",
		})
		return
	}
	if redirectTo != "" {
		http.Redirect(w, r, redirectTo, http.StatusFound)
		return
	}
	http.Redirect(w, r, "/success", http.StatusFound)
}

// HandleSuccessPage renders Mailey's hosted /success confirmation page.
func (h *SubmitHandler) HandleSuccessPage(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Submission Received — Mailey</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 440px; width: 100%; padding: 36px 32px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05); text-align: center; }
    .badge { display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; border-radius: 999px; background: #dcfce7; color: #15803d; font-size: 24px; margin-bottom: 16px; }
    h1 { font-size: 22px; margin: 0 0 10px; }
    p { font-size: 15px; line-height: 1.5; color: #475569; margin: 0 0 24px; }
    a { display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-size: 14px; font-weight: 500; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">&#10003;</div>
    <h1>Thank you!</h1>
    <p>Your form submission has been received.</p>
    <a href="javascript:history.back()">Return to previous page</a>
  </div>
</body>
</html>`))
}

func parseSubmissionPayload(r *http.Request) (map[string]string, error) {
	ct := r.Header.Get("Content-Type")
	mediaType, _, _ := mime.ParseMediaType(ct)

	out := make(map[string]string)

	switch mediaType {
	case "application/json":
		raw, err := io.ReadAll(r.Body)
		if err != nil {
			return nil, err
		}
		var obj map[string]any
		if err := json.Unmarshal(raw, &obj); err != nil {
			return nil, err
		}
		for k, v := range obj {
			if v == nil {
				continue
			}
			switch val := v.(type) {
			case string:
				out[k] = val
			case float64, bool:
				out[k] = fmt.Sprintf("%v", val)
			default:
				b, _ := json.Marshal(val)
				out[k] = string(b)
			}
		}
		return out, nil

	case "multipart/form-data":
		if err := r.ParseMultipartForm(maxSubmissionBodyBytes); err != nil {
			return nil, err
		}
		defer func() {
			if r.MultipartForm != nil {
				r.MultipartForm.RemoveAll()
			}
		}()
		for k, vals := range r.MultipartForm.Value {
			out[k] = strings.Join(vals, ", ")
		}
		return out, nil

	default:
		// application/x-www-form-urlencoded or missing Content-Type
		if err := r.ParseForm(); err != nil {
			return nil, err
		}
		for k, vals := range r.PostForm {
			out[k] = strings.Join(vals, ", ")
		}
		return out, nil
	}
}

func getFieldFold(payload map[string]string, target string) string {
	if v, ok := payload[target]; ok {
		return v
	}
	for k, v := range payload {
		if strings.EqualFold(k, target) {
			return v
		}
	}
	return ""
}

// countFormFields counts submitted form keys excluding magic/reserved fields,
// normalizing key names the same way as extractDisplayFields.
func countFormFields(payload map[string]string) int {
	count := 0
	for k := range payload {
		key := strings.TrimSpace(k)
		if key == "" {
			continue
		}
		if _, isReserved := reservedFields[strings.ToLower(key)]; isReserved {
			continue
		}
		count++
	}
	return count
}

func extractDisplayFields(payload map[string]string) []mailer.FormField {
	fields := make([]mailer.FormField, 0, len(payload))
	for k, v := range payload {
		key := strings.TrimSpace(k)
		if key == "" {
			continue
		}
		if _, isReserved := reservedFields[strings.ToLower(key)]; isReserved {
			continue
		}
		if strings.TrimSpace(v) == "" {
			continue
		}
		fields = append(fields, mailer.FormField{
			Name:  key,
			Label: humanizeFieldLabel(key),
			Value: v,
		})
	}
	sortFormFields(fields)
	return fields
}

func sortFormFields(fields []mailer.FormField) {
	sort.SliceStable(fields, func(i, j int) bool {
		pi, pj := fieldSortPriority(fields[i].Name), fieldSortPriority(fields[j].Name)
		if pi != pj {
			return pi < pj
		}
		li, lj := strings.ToLower(fields[i].Label), strings.ToLower(fields[j].Label)
		if li != lj {
			return li < lj
		}
		return fields[i].Name < fields[j].Name
	})
}

func fieldSortPriority(name string) int {
	n := strings.ToLower(strings.TrimSpace(name))
	n = strings.NewReplacer("-", "_", " ", "_").Replace(n)
	switch n {
	case "name", "full_name", "fullname", "your_name", "first_name", "last_name":
		return 10
	case "email", "e_mail", "your_email", "email_address":
		return 20
	case "phone", "phone_number", "your_phone", "mobile", "tel", "telephone":
		return 30
	case "company", "organisation", "organization":
		return 40
	case "message", "comments", "comment", "details", "enquiry", "inquiry":
		return 90
	}
	return 50
}

// humanizeFieldLabel turns raw form keys like "full_name" or "yourEmail" into "Full Name" / "Your Email".
func humanizeFieldLabel(key string) string {
	trimmed := strings.TrimSpace(key)
	if trimmed == "" {
		return "Field"
	}
	s := strings.NewReplacer("_", " ", "-", " ", ".", " ").Replace(trimmed)
	s = strings.Join(strings.Fields(s), " ")

	var spaced strings.Builder
	var prev rune
	for i, r := range s {
		if i > 0 && unicode.IsUpper(r) && (unicode.IsLower(prev) || unicode.IsDigit(prev)) {
			spaced.WriteRune(' ')
		}
		spaced.WriteRune(r)
		prev = r
	}

	words := strings.Fields(spaced.String())
	for i, w := range words {
		rs := []rune(strings.ToLower(w))
		if len(rs) > 0 {
			rs[0] = unicode.ToUpper(rs[0])
		}
		words[i] = string(rs)
	}
	return strings.Join(words, " ")
}

// defaultSubmissionSubject builds a descriptive fallback subject from the sender's name and form label.
func defaultSubmissionSubject(payload map[string]string, formLabel string) string {
	name := strings.TrimSpace(getFieldFold(payload, "name"))
	if name == "" {
		name = strings.TrimSpace(getFieldFold(payload, "full_name"))
	}
	if name == "" {
		name = strings.TrimSpace(getFieldFold(payload, "fullName"))
	}
	name = sanitizeSingleLine(name)
	if runes := []rune(name); len(runes) > 60 {
		name = strings.TrimSpace(string(runes[:60]))
	}
	label := sanitizeSingleLine(strings.TrimSpace(formLabel))
	switch {
	case name != "" && label != "":
		return fmt.Sprintf("New submission from %s — %s", name, label)
	case name != "":
		return fmt.Sprintf("New submission from %s", name)
	case label != "":
		return "New submission from " + label
	default:
		return "New form submission"
	}
}

func extractRequestHost(r *http.Request) string {
	if origin := r.Header.Get("Origin"); origin != "" {
		if h := utils.ExtractHostname(origin); h != "" {
			return h
		}
	}
	if referer := r.Header.Get("Referer"); referer != "" {
		return utils.ExtractHostname(referer)
	}
	return ""
}

// generateSubmissionReference returns a short unique-ish code included in the
// subject (breaks email threading) and body (Reference block) of each notification.
// Its prefix is derived from the form label, e.g. "Contact form" -> "CF-1A2B3C4D".
func generateSubmissionReference(formLabel string) string {
	prefix := referencePrefixForForm(formLabel)
	var b [4]byte
	if _, err := rand.Read(b[:]); err != nil {
		return fmt.Sprintf("%s-%08X", prefix, uint32(time.Now().UnixNano()))
	}
	return prefix + "-" + strings.ToUpper(hex.EncodeToString(b[:]))
}

// referencePrefixForForm builds a short uppercase prefix from the form name:
// multi-word names use word initials ("Contact form" -> "CF"), single words use
// up to their first three letters ("Support" -> "SUP"), and blank names fall
// back to "MJ" (Mailey).
func referencePrefixForForm(formLabel string) string {
	words := strings.FieldsFunc(formLabel, func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	})
	if len(words) == 0 {
		return "MJ"
	}

	var initials []rune
	if len(words) == 1 {
		for _, r := range strings.ToUpper(words[0]) {
			initials = append(initials, r)
			if len(initials) == 3 {
				break
			}
		}
	} else {
		for _, word := range words {
			upper := strings.ToUpper(word)
			for _, r := range upper {
				initials = append(initials, r)
				break
			}
			if len(initials) == 4 {
				break
			}
		}
	}

	if len(initials) == 0 {
		return "MJ"
	}
	return string(initials)
}

// withSubmissionReference appends " · #<PREFIX>-XXXXXXXX" while keeping the subject <= 200 runes.
func withSubmissionReference(subject, reference string) string {
	subject = sanitizeSingleLine(strings.TrimSpace(subject))
	suffix := " · #" + reference
	const maxSubjectRunes = 200
	sRunes, sufRunes := []rune(subject), []rune(suffix)
	if len(sRunes)+len(sufRunes) > maxSubjectRunes {
		keep := maxSubjectRunes - len(sufRunes)
		if keep < 1 {
			keep = 1
		}
		subject = strings.TrimSpace(string(sRunes[:keep]))
	}
	return subject + suffix
}

func sanitizeSingleLine(s string) string {
	s = strings.ReplaceAll(s, "\r", " ")
	s = strings.ReplaceAll(s, "\n", " ")
	if runes := []rune(s); len(runes) > 200 {
		return string(runes[:200])
	}
	return s
}

// formatSubmittedAt renders a submission timestamp in the account's configured
// notification timezone, falling back to UTC when unset or invalid.
func formatSubmittedAt(t time.Time, timezone string) string {
	tz := strings.TrimSpace(timezone)
	if tz != "" {
		if loc, err := time.LoadLocation(tz); err == nil {
			return t.In(loc).Format("02 Jan 2006, 15:04 MST")
		}
	}
	return t.In(time.UTC).Format("02 Jan 2006, 15:04 MST")
}
