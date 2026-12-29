package mailer

import (
	"bytes"
	_ "embed"
	"fmt"
	"html/template"
	"net/url"
	"strings"
)

//go:embed logo.png
var logoPNG []byte

// LogoContentID is the CID referenced by the mail templates' <img> tags.
const LogoContentID = "mailey-logo"

// LogoInlineImage returns the embedded logo as a CID inline attachment.
func LogoInlineImage() InlineImage {
	return InlineImage{
		Filename:    "mailey-logo.png",
		ContentID:   LogoContentID,
		ContentType: "image/png",
		Content:     logoPNG,
	}
}

// FormField is a single sanitized key-value pair from a form submission.
type FormField struct {
	Name  string
	Label string
	Value string
}

// SubmissionTemplateData holds all inputs rendered into a notification email.
type SubmissionTemplateData struct {
	FormLabel   string
	Subject     string
	Fields      []FormField
	ReplyTo     string
	ReplyDraft  string
	MailtoHref  template.URL
	SourceHost  string
	IntentBadge string
	SubmittedAt string
	Reference   string
	Preheader   string
	IsTest      bool
	LogoCID     string
}

var submissionEmailTmpl = template.Must(template.New("submission").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>{{.Subject}}</title>
</head>
<body style="margin:0;padding:32px 12px;background-color:#0b0d12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e5e7eb;-webkit-text-size-adjust:100%;">
  {{if .Preheader}}
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:#0b0d12;">{{.Preheader}}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
  {{end}}
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:0;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;border-collapse:separate;">
          <tr>
            <td style="padding:0 0 18px 4px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding-right:10px;vertical-align:middle;"><img src="cid:{{.LogoCID}}" width="28" height="28" alt="Mailey" style="display:block;width:28px;height:28px;border:0;border-radius:8px;"></td>
                  <td style="vertical-align:middle;font-size:14px;font-weight:700;letter-spacing:-0.01em;color:#f9fafb;">Mailey</td>
                  <td style="padding-left:10px;vertical-align:middle;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#8b93a7;">{{if .IsTest}}Test Form Submission{{else}}New Form Submission{{end}}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#111318;border:1px solid #262a35;border-radius:16px;padding:34px 32px 36px;">
              {{if .IntentBadge}}
              <div style="display:inline-block;margin-bottom:18px;padding:4px 10px;border-radius:999px;background:#1c2233;color:#c7d2fe;font-size:12px;font-weight:600;">{{.IntentBadge}}</div>
              {{end}}
              <p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:#e5e7eb;">Hello,</p>
              <p style="margin:0 0 30px;font-size:15px;line-height:1.65;color:#e5e7eb;">A new form has been submitted on your website. Details below.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;">
                {{if .FormLabel}}
                <tr>
                  <td style="padding:0 0 26px;">
                    <div style="font-size:13px;font-weight:600;letter-spacing:0.01em;color:#a5b4fc;line-height:1.4;margin:0 0 6px;">Form Type</div>
                    <div style="font-size:15px;line-height:1.6;color:#e5e7eb;margin:0;word-break:break-word;">{{.FormLabel}}</div>
                  </td>
                </tr>
                {{end}}
                {{if .Reference}}
                <tr>
                  <td style="padding:0 0 26px;">
                    <div style="font-size:13px;font-weight:600;letter-spacing:0.01em;color:#a5b4fc;line-height:1.4;margin:0 0 6px;">Reference</div>
                    <div style="font-size:15px;line-height:1.6;color:#e5e7eb;margin:0;word-break:break-word;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">{{.Reference}}</div>
                  </td>
                </tr>
                {{end}}
                {{range .Fields}}
                <tr>
                  <td style="padding:0 0 26px;">
                    <div style="font-size:13px;font-weight:600;letter-spacing:0.01em;color:#a5b4fc;line-height:1.4;margin:0 0 6px;">{{if .Label}}{{.Label}}{{else}}{{.Name}}{{end}}</div>
                    <div style="font-size:15px;line-height:1.6;color:#e5e7eb;margin:0;white-space:pre-wrap;word-break:break-word;">{{.Value}}</div>
                  </td>
                </tr>
                {{end}}
                {{if .SubmittedAt}}
                <tr>
                  <td style="padding:0 0 26px;">
                    <div style="font-size:13px;font-weight:600;letter-spacing:0.01em;color:#a5b4fc;line-height:1.4;margin:0 0 6px;">Submitted at</div>
                    <div style="font-size:15px;line-height:1.6;color:#e5e7eb;margin:0;word-break:break-word;">{{.SubmittedAt}}</div>
                  </td>
                </tr>
                {{end}}
              </table>
              {{if .MailtoHref}}
              <div style="margin-top:8px;padding-top:22px;border-top:1px solid #1f2430;">
                <div style="font-size:13px;font-weight:600;color:#a5b4fc;line-height:1.4;margin-bottom:8px;">Suggested reply</div>
                <div style="font-size:14px;line-height:1.6;color:#d1d5db;white-space:pre-wrap;margin-bottom:16px;">{{.ReplyDraft}}</div>
                <a href="{{.MailtoHref}}" style="display:inline-block;background:#a5b4fc;color:#0b0d12;text-decoration:none;padding:11px 18px;border-radius:10px;font-size:13px;font-weight:700;">Open Draft Reply</a>
              </div>
              {{end}}
            </td>
          </tr>
          <tr>
            <td style="padding:22px 12px 0;text-align:center;font-size:12px;line-height:1.8;color:#8b93a7;">
              {{if .ReplyTo}}Reply directly to <a href="mailto:{{.ReplyTo}}" style="color:#c7d2fe;text-decoration:underline;">{{.ReplyTo}}</a><br>{{end}}
              {{if .SourceHost}}Source: {{.SourceHost}}<br>{{end}}
              {{if .IsTest}}Test only — not saved to Inbox or Leads.<br>{{end}}
              You received this because a Mailey form received a submission.<br>
              <span style="color:#6b7280;">Delivered by Mailey</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`))

// RenderSubmissionEmail renders both HTML (auto-escaped via html/template) and plain-text versions.
func RenderSubmissionEmail(data SubmissionTemplateData) (htmlOut string, textOut string, err error) {
	if data.ReplyTo != "" && data.ReplyDraft != "" {
		q := url.Values{}
		q.Set("subject", "Re: "+data.Subject)
		q.Set("body", data.ReplyDraft)
		// url.Values.Encode uses '+' for spaces; mailto clients expect '%20'.
		encoded := strings.ReplaceAll(q.Encode(), "+", "%20")
		data.MailtoHref = template.URL("mailto:" + url.PathEscape(data.ReplyTo) + "?" + encoded)
	}

	data.LogoCID = LogoContentID
	for i := range data.Fields {
		if data.Fields[i].Label == "" {
			data.Fields[i].Label = data.Fields[i].Name
		}
	}
	if data.Preheader == "" {
		data.Preheader = buildSubmissionPreheader(data)
	}

	var buf bytes.Buffer
	if err := submissionEmailTmpl.Execute(&buf, data); err != nil {
		return "", "", fmt.Errorf("render submission template: %w", err)
	}

	var textBuf strings.Builder
	textBuf.WriteString("Hello,\n\nA new form has been submitted on your website. Details below.\n")
	if data.FormLabel != "" {
		textBuf.WriteString("\nForm Type\n" + data.FormLabel + "\n")
	}
	if data.Reference != "" {
		textBuf.WriteString("\nReference\n" + data.Reference + "\n")
	}
	for _, f := range data.Fields {
		label := f.Label
		if label == "" {
			label = f.Name
		}
		textBuf.WriteString("\n" + label + "\n" + f.Value + "\n")
	}
	if data.SubmittedAt != "" {
		textBuf.WriteString("\nSubmitted at\n" + data.SubmittedAt + "\n")
	}
	if data.ReplyDraft != "" {
		textBuf.WriteString("\nSuggested reply\n" + data.ReplyDraft + "\n")
		if data.MailtoHref != "" {
			textBuf.WriteString("\nOpen draft reply: " + string(data.MailtoHref) + "\n")
		}
	}
	textBuf.WriteString("\n---\n")
	if data.ReplyTo != "" {
		textBuf.WriteString("Reply directly to " + data.ReplyTo + "\n")
	}
	if data.SourceHost != "" {
		textBuf.WriteString("Source: " + data.SourceHost + "\n")
	}
	if data.IsTest {
		textBuf.WriteString("Test only — not saved to Inbox or Leads.\n")
	}
	textBuf.WriteString("Delivered by Mailey\n")

	return buf.String(), textBuf.String(), nil
}

// buildSubmissionPreheader creates the short inbox-list preview line, e.g.
// "Therapy form · Name: William Mulwa · Email: w@example.com · Ref CF-7F3A9C2D".
func buildSubmissionPreheader(data SubmissionTemplateData) string {
	parts := make([]string, 0, 5)
	if data.IsTest {
		parts = append(parts, "Test submission")
	}
	if data.FormLabel != "" {
		parts = append(parts, data.FormLabel)
	}
	for _, f := range data.Fields {
		label := f.Label
		if label == "" {
			label = f.Name
		}
		value := strings.Join(strings.Fields(f.Value), " ")
		if value == "" {
			continue
		}
		parts = append(parts, label+": "+value)
		if len(parts) >= 5 {
			break
		}
	}
	if data.Reference != "" {
		parts = append(parts, "Ref "+data.Reference)
	}
	if len(parts) == 0 {
		parts = append(parts, data.Subject)
	}
	summary := strings.Join(parts, " · ")
	runes := []rune(summary)
	if len(runes) > 140 {
		summary = strings.TrimSpace(string(runes[:139])) + "…"
	}
	return summary
}

var verifyEmailTmpl = template.Must(template.New("verify").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Verify your Mailey email</title>
</head>
<body style="margin:0;padding:32px 12px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;background:#0f172a;color:#ffffff;">
        <table role="presentation" cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding-right:10px;vertical-align:middle;"><img src="cid:{{.LogoCID}}" width="32" height="32" alt="Mailey" style="display:block;width:32px;height:32px;border:0;border-radius:8px;"></td>
            <td style="vertical-align:middle;font-size:16px;font-weight:700;letter-spacing:-0.01em;color:#ffffff;">Mailey</td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;color:#0f172a;">Verify your email address</h1>
        <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">
          Click the button below to confirm your email address and activate form delivery for your Mailey account. This link expires in 24 hours.
        </p>
        <a href="{{.VerifyURL}}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:14px;font-weight:600;">Verify email address</a>
        <p style="margin:24px 0 6px;font-size:12px;color:#64748b;">
          Or paste this link into your browser:
        </p>
        <p style="margin:0;font-size:12px;color:#334155;word-break:break-all;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">
          {{.VerifyURL}}
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b;">
        If you did not create a Mailey account, you can safely ignore this email.
      </td>
    </tr>
  </table>
</body>
</html>`))

var passwordResetEmailTmpl = template.Must(template.New("passwordReset").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Reset your Mailey password</title>
</head>
<body style="margin:0;padding:32px 12px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;background:#0f172a;color:#ffffff;">
        <table role="presentation" cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding-right:10px;vertical-align:middle;"><img src="cid:{{.LogoCID}}" width="32" height="32" alt="Mailey" style="display:block;width:32px;height:32px;border:0;border-radius:8px;"></td>
            <td style="vertical-align:middle;font-size:16px;font-weight:700;letter-spacing:-0.01em;color:#ffffff;">Mailey</td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;color:#0f172a;">Reset your password</h1>
        <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">
          We received a request to reset the password for your Mailey account. Click the button below to choose a new password. This link expires in 1 hour.
        </p>
        <a href="{{.ResetURL}}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:14px;font-weight:600;">Reset password</a>
        <p style="margin:24px 0 6px;font-size:12px;color:#64748b;">
          Or paste this link into your browser:
        </p>
        <p style="margin:0;font-size:12px;color:#334155;word-break:break-all;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">
          {{.ResetURL}}
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b;">
        If you did not request a password reset, you can safely ignore this email. Your password will not change.
      </td>
    </tr>
  </table>
</body>
</html>`))

var dataExportEmailTmpl = template.Must(template.New("dataExport").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Your Mailey data export</title>
</head>
<body style="margin:0;padding:32px 12px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;background:#0f172a;color:#ffffff;">
        <table role="presentation" cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding-right:10px;vertical-align:middle;"><img src="cid:{{.LogoCID}}" width="32" height="32" alt="Mailey" style="display:block;width:32px;height:32px;border:0;border-radius:8px;"></td>
            <td style="vertical-align:middle;font-size:16px;font-weight:700;letter-spacing:-0.01em;color:#ffffff;">Mailey</td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;color:#0f172a;">Your Mailey data export</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">Hi {{.Name}},</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">
          Attached is a complete copy of the data Mailey holds for your account: your profile, {{.Forms}} form(s), {{.Submissions}} submission(s), and {{.Leads}} lead(s).
        </p>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">
          If you did not expect this email, please contact the Mailey team.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b;">
        Delivered by Mailey.
      </td>
    </tr>
  </table>
</body>
</html>`))

// RenderDataExportEmail renders the admin-initiated full data export email.
func RenderDataExportEmail(name string, forms, submissions, leads int) (string, string, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		name = "there"
	}
	var buf bytes.Buffer
	if err := dataExportEmailTmpl.Execute(&buf, struct {
		Name        string
		Forms       int
		Submissions int
		Leads       int
		LogoCID     string
	}{Name: name, Forms: forms, Submissions: submissions, Leads: leads, LogoCID: LogoContentID}); err != nil {
		return "", "", err
	}
	text := fmt.Sprintf("Hi %s,\n\nAttached is a complete copy of the data Mailey holds for your account: your profile, %d form(s), %d submission(s), and %d lead(s).\n\nIf you did not expect this email, please contact the Mailey team.\n", name, forms, submissions, leads)
	return buf.String(), text, nil
}

// RenderPasswordResetEmail renders the account password reset email.
func RenderPasswordResetEmail(resetURL string) (string, string, error) {
	var buf bytes.Buffer
	if err := passwordResetEmailTmpl.Execute(&buf, struct {
		ResetURL string
		LogoCID  string
	}{ResetURL: resetURL, LogoCID: LogoContentID}); err != nil {
		return "", "", err
	}
	text := "Reset your Mailey password by opening this link (expires in 1 hour):\n\n" + resetURL + "\n\nIf you did not request a password reset, you can safely ignore this email. Your password will not change.\n"
	return buf.String(), text, nil
}

// RenderVerificationEmail renders the account verification email.
func RenderVerificationEmail(verifyURL string) (string, string, error) {
	var buf bytes.Buffer
	if err := verifyEmailTmpl.Execute(&buf, struct {
		VerifyURL string
		LogoCID   string
	}{VerifyURL: verifyURL, LogoCID: LogoContentID}); err != nil {
		return "", "", err
	}
	text := "Verify your Mailey email address by opening this link (expires in 24 hours):\n\n" + verifyURL + "\n\nIf you did not create a Mailey account, you can safely ignore this email.\n"
	return buf.String(), text, nil
}
