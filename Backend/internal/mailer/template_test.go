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
