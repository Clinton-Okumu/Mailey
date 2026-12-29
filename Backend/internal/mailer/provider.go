package mailer

import (
	"context"
	"log/slog"
)

// InlineImage is an image embedded in the email body via a cid: reference.
type InlineImage struct {
	Filename    string
	ContentID   string
	ContentType string
	Content     []byte
}

// Attachment is a downloadable file attached to an email.
type Attachment struct {
	Filename    string
	ContentType string
	Content     []byte
}

// EmailMessage represents an outbound email payload.
type EmailMessage struct {
	From         string
	To           string
	ReplyTo      string
	Subject      string
	HTML         string
	Text         string
	InlineImages []InlineImage
	Attachments  []Attachment
}

// MailProvider abstracts the email delivery transport (Resend, Brevo, SES, etc.).
type MailProvider interface {
	Send(ctx context.Context, msg EmailMessage) error
}

// LogProvider is a local-development fallback that logs emails instead of calling an external API.
type LogProvider struct {
	Logger *slog.Logger
}

func (p *LogProvider) Send(_ context.Context, msg EmailMessage) error {
	logger := p.Logger
	if logger == nil {
		logger = slog.Default()
	}
	// Never log bodies: verification/reset emails contain live token URLs and
	// submission emails contain form PII.
	logger.Info("dev mailer: email logged, not sent (RESEND_API_KEY is not configured)",
		"from", msg.From,
		"to", msg.To,
		"reply_to", msg.ReplyTo,
		"subject", msg.Subject,
		"attachments", len(msg.Attachments),
		"inline_images", len(msg.InlineImages),
		"body_len", len(msg.Text),
	)
	return nil
}
