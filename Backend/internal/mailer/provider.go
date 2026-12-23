package mailer

import (
	"context"
	"log/slog"
)

// EmailMessage represents an outbound email payload.
type EmailMessage struct {
	From    string
	To      string
	ReplyTo string
	Subject string
	HTML    string
	Text    string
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
	logger.Info("dev mailer: email logged, not sent (RESEND_API_KEY is not configured)",
		"from", msg.From,
		"to", msg.To,
		"reply_to", msg.ReplyTo,
		"subject", msg.Subject,
		"body", msg.Text,
	)
	return nil
}
