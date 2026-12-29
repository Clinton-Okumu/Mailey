package mailer

import (
	"strings"
	"testing"
)

func TestEmailsEmbedLogoInline(t *testing.T) {
	img := LogoInlineImage()
	if img.ContentID != LogoContentID || img.ContentType != "image/png" || len(img.Content) == 0 {
		t.Fatalf("invalid logo inline image: %+v", img)
	}

	verifyHTML, _, err := RenderVerificationEmail("https://example.com/verify?token=abc")
	if err != nil {
		t.Fatalf("render verification email: %v", err)
	}
	if !strings.Contains(verifyHTML, "cid:"+LogoContentID) {
		t.Fatalf("verification email missing logo cid reference")
	}

	resetHTML, resetText, err := RenderPasswordResetEmail("https://app.example.com/?reset_token=abc")
	if err != nil {
		t.Fatalf("render password reset email: %v", err)
	}
	if !strings.Contains(resetHTML, "cid:"+LogoContentID) || !strings.Contains(resetHTML, "https://app.example.com/?reset_token=abc") || !strings.Contains(resetText, "expires in 1 hour") {
		t.Fatalf("password reset email missing logo cid or reset URL")
	}

	submissionHTML, _, err := RenderSubmissionEmail(SubmissionTemplateData{Subject: "New enquiry"})
	if err != nil {
		t.Fatalf("render submission email: %v", err)
	}
	if !strings.Contains(submissionHTML, "cid:"+LogoContentID) {
		t.Fatalf("submission email missing logo cid reference")
	}

	testHTML, _, err := RenderSubmissionEmail(SubmissionTemplateData{
		Subject: "Test",
		Fields:  []FormField{{Name: "full_name", Label: "Full Name", Value: "Alice"}},
		IsTest:  true,
	})
	if err != nil {
		t.Fatalf("render test email: %v", err)
	}
	if !strings.Contains(testHTML, "Test Form Submission") || strings.Contains(testHTML, ">New Form Submission<") {
		t.Fatalf("expected test heading for test submission email")
	}
	if !strings.Contains(testHTML, "not saved to Inbox or Leads") {
		t.Fatalf("expected test-only footer note")
	}
}

func TestRenderDataExportEmailIncludesLogo(t *testing.T) {
	html, text, err := RenderDataExportEmail("Ada Lovelace", 2, 5, 1)
	if err != nil {
		t.Fatalf("render data export email: %v", err)
	}
	if !strings.Contains(html, "cid:"+LogoContentID) {
		t.Fatalf("data export email missing logo cid reference")
	}
	if !strings.Contains(html, "Ada Lovelace") || !strings.Contains(text, "5 submission") {
		t.Fatalf("data export email missing expected content")
	}
}
