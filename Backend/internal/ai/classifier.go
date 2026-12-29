package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const DefaultTimeout = 1500 * time.Millisecond

// Field represents a submitted form field passed to the AI classifier.
type Field struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

// Classification is the structured output of the AI spam & intent triage step.
type Classification struct {
	IsSpam     bool   `json:"is_spam"`
	IntentTag  string `json:"intent_tag"`
	ReplyDraft string `json:"reply_draft"`
}

// Classifier evaluates a form submission for spam, intent, and a suggested reply draft.
type Classifier interface {
	Classify(ctx context.Context, subject string, fields []Field) (Classification, error)
}

// NoopClassifier is used when AI enrichment is not configured.
type NoopClassifier struct{}

func (NoopClassifier) Classify(_ context.Context, _ string, _ []Field) (Classification, error) {
	return Classification{}, nil
}

// GeminiClassifier uses the Gemini REST API (e.g. gemini-2.0-flash) with a strict 1.5s timeout.
type GeminiClassifier struct {
	apiKey     string
	model      string
	timeout    time.Duration
	httpClient *http.Client
}

func NewGeminiClassifier(apiKey, model string) *GeminiClassifier {
	if strings.TrimSpace(model) == "" {
		model = "gemini-2.0-flash"
	}
	return &GeminiClassifier{
		apiKey:  apiKey,
		model:   model,
		timeout: DefaultTimeout,
		httpClient: &http.Client{
			Timeout: DefaultTimeout + 250*time.Millisecond,
		},
	}
}

type geminiRequest struct {
	Contents         []geminiContent        `json:"contents"`
	GenerationConfig geminiGenerationConfig `json:"generationConfig"`
}

type geminiContent struct {
	Parts []geminiPart `json:"parts"`
}

type geminiPart struct {
	Text string `json:"text"`
}

type geminiGenerationConfig struct {
	ResponseMimeType string  `json:"responseMimeType"`
	Temperature      float64 `json:"temperature"`
}

type geminiResponse struct {
	Candidates []struct {
		Content struct {
			Parts []struct {
				Text string `json:"text"`
			} `json:"parts"`
		} `json:"content"`
	} `json:"candidates"`
}

func (c *GeminiClassifier) Classify(ctx context.Context, subject string, fields []Field) (Classification, error) {
	if strings.TrimSpace(c.apiKey) == "" {
		return Classification{}, nil
	}

	tCtx, cancel := context.WithTimeout(ctx, c.timeout)
	defer cancel()

	fieldsJSON, err := json.Marshal(fields)
	if err != nil {
		return Classification{}, err
	}

	prompt := fmt.Sprintf(
		`You are a form submission triage assistant. Analyze the website form submission below and return ONLY valid JSON with keys:
- "is_spam": boolean (true only if clearly spam, phishing, gibberish, or unsolicited bulk SEO/crypto pitch)
- "intent_tag": short tag with emoji like "🔥 Lead", "💬 Support", "🤝 Partnership", or "📩 General" (empty string if spam)
- "reply_draft": a polite 2-3 sentence reply draft to the sender (empty string if spam)

Subject: %s
Fields: %s`,
		subject,
		string(fieldsJSON),
	)

	reqBody, err := json.Marshal(geminiRequest{
		Contents: []geminiContent{
			{Parts: []geminiPart{{Text: prompt}}},
		},
		GenerationConfig: geminiGenerationConfig{
			ResponseMimeType: "application/json",
			Temperature:      0.1,
		},
	})
	if err != nil {
		return Classification{}, err
	}

	endpoint := fmt.Sprintf("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent", c.model)
	req, err := http.NewRequestWithContext(tCtx, http.MethodPost, endpoint, bytes.NewReader(reqBody))
	if err != nil {
		return Classification{}, errors.New("create gemini request failed")
	}
	req.Header.Set("Content-Type", "application/json")
	// API key in a header, never the URL, so transport errors cannot leak it.
	req.Header.Set("x-goog-api-key", c.apiKey)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return Classification{}, errors.New("gemini request failed")
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return Classification{}, fmt.Errorf("gemini api status %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var parsed geminiResponse
	if err := json.NewDecoder(io.LimitReader(resp.Body, 64*1024)).Decode(&parsed); err != nil {
		return Classification{}, err
	}
	if len(parsed.Candidates) == 0 || len(parsed.Candidates[0].Content.Parts) == 0 {
		return Classification{}, fmt.Errorf("gemini returned empty candidates")
	}

	raw := strings.TrimSpace(parsed.Candidates[0].Content.Parts[0].Text)
	var result Classification
	if err := json.Unmarshal([]byte(raw), &result); err != nil {
		return Classification{}, fmt.Errorf("parse classification json: %w", err)
	}
	result.IntentTag = strings.TrimSpace(result.IntentTag)
	result.ReplyDraft = strings.TrimSpace(result.ReplyDraft)

	return result, nil
}
