package mailer

import (
	"bytes"
	"fmt"
	"html/template"
	"net/url"
	"strings"
)

// FormField is a single sanitized key-value pair from a form submission.
type FormField struct {
	Name  string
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
}

var submissionEmailTmpl = template.Must(template.New("submission").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{.Subject}}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px;background:#0f172a;color:#ffffff;">
        <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#94a3b8;margin-bottom:6px;">New Form Submission{{if .FormLabel}} · {{.FormLabel}}{{end}}</div>
        <div style="font-size:20px;font-weight:600;line-height:1.3;">{{.Subject}}</div>
        {{if .IntentBadge}}
        <div style="display:inline-block;margin-top:10px;padding:4px 10px;border-radius:999px;background:#1e293b;color:#f8fafc;font-size:12px;font-weight:500;">{{.IntentBadge}}</div>
        {{end}}
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;">
          {{range .Fields}}
          <tr>
            <td style="padding:10px 12px 10px 0;border-bottom:1px solid #f1f5f9;vertical-align:top;width:32%;font-size:13px;font-weight:600;color:#475569;word-break:break-word;">{{.Name}}</td>
            <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;vertical-align:top;font-size:14px;color:#0f172a;white-space:pre-wrap;word-break:break-word;">{{.Value}}</td>
          </tr>
          {{end}}
        </table>
        {{if .MailtoHref}}
        <div style="margin-top:24px;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
          <div style="font-size:12px;font-weight:600;color:#475569;margin-bottom:8px;">Suggested Quick Reply</div>
          <div style="font-size:13px;color:#334155;white-space:pre-wrap;margin-bottom:14px;">{{.ReplyDraft}}</div>
          <a href="{{.MailtoHref}}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:13px;font-weight:600;">Open Draft Reply</a>
        </div>
        {{end}}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        Delivered by Mailey{{if .SourceHost}} · Source: {{.SourceHost}}{{end}}{{if .ReplyTo}} · Reply directly to {{.ReplyTo}}{{end}}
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

	var buf bytes.Buffer
	if err := submissionEmailTmpl.Execute(&buf, data); err != nil {
		return "", "", fmt.Errorf("render submission template: %w", err)
	}

	var textBuf strings.Builder
	textBuf.WriteString(data.Subject + "\n")
	textBuf.WriteString(strings.Repeat("-", len(data.Subject)) + "\n\n")
	for _, f := range data.Fields {
		textBuf.WriteString(fmt.Sprintf("%s: %s\n", f.Name, f.Value))
	}
	if data.ReplyDraft != "" {
		textBuf.WriteString("\nSuggested Reply:\n" + data.ReplyDraft + "\n")
	}

	return buf.String(), textBuf.String(), nil
}

var verifyEmailTmpl = template.Must(template.New("verify").Parse(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Verify your Mailey email</title></head>
<body style="margin:0;padding:24px 12px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:20px;">Verify your email address</h1>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#475569;">
          Confirm your email address to activate your Mailey account and start receiving form submissions.
        </p>
        <a href="{{.VerifyURL}}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:14px;font-weight:600;">Verify Email</a>
        <p style="margin:24px 0 0;font-size:12px;color:#64748b;word-break:break-all;">
          Or paste this link in your browser: {{.VerifyURL}}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`))

// RenderVerificationEmail renders the account verification email.
func RenderVerificationEmail(verifyURL string) (string, string, error) {
	var buf bytes.Buffer
	if err := verifyEmailTmpl.Execute(&buf, struct{ VerifyURL string }{VerifyURL: verifyURL}); err != nil {
		return "", "", err
	}
	text := "Verify your Mailey account by opening this link:\n\n" + verifyURL + "\n"
	return buf.String(), text, nil
}
