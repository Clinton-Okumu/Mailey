package store

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Lead struct {
	ID           string            `json:"id"`
	UserID       string            `json:"user_id"`
	AccessKeyID  string            `json:"access_key_id"`
	FormLabel    string            `json:"form_label"`
	SubmissionID *string           `json:"submission_id,omitempty"`
	Name         string            `json:"name"`
	Email        string            `json:"email"`
	Subject      string            `json:"subject"`
	Message      string            `json:"message"`
	Fields       map[string]string `json:"fields,omitempty"`
	SourceHost   string            `json:"source_host,omitempty"`
	AIIntentTag  string            `json:"ai_intent_tag,omitempty"`
	AIReplyDraft string            `json:"ai_reply_draft,omitempty"`
	Stage        string            `json:"stage"`
	Notes        string            `json:"notes"`
	NextFollowUp *time.Time        `json:"next_follow_up,omitempty"`
	// SubmissionCreatedAt is when the original form submission arrived
	// (may precede CreatedAt, which is when the lead was tracked).
	SubmissionCreatedAt *time.Time `json:"submission_created_at,omitempty"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}

type LeadCounts struct {
	All            int `json:"all"`
	NeedsAttention int `json:"needs_attention"`
	New            int `json:"new"`
	Contacted      int `json:"contacted"`
	Qualified      int `json:"qualified"`
	Won            int `json:"won"`
	Lost           int `json:"lost"`
}

type LeadUpdate struct {
	Stage             *string
	Notes             *string
	NextFollowUp      *time.Time
	ClearNextFollowUp bool
}

type LeadStore interface {
	CreateLead(ctx context.Context, lead *Lead) error
	CreateLeadFromSubmission(ctx context.Context, userID, submissionID string) (*Lead, error)
	ListLeads(ctx context.Context, userID, stage, filter, emailQuery string) ([]*Lead, error)
	CountLeads(ctx context.Context, userID string) (LeadCounts, error)
	ListUntrackedSubmissions(ctx context.Context, userID, accessKeyID string, limit, offset int) ([]*Submission, int, error)
	UpdateLead(ctx context.Context, userID, id string, update LeadUpdate) (*Lead, error)
	DeleteLead(ctx context.Context, userID, id string) error
}

type PostgresLeadStore struct {
	db *pgxpool.Pool
}

func NewPostgresLeadStore(db *pgxpool.Pool) *PostgresLeadStore {
	return &PostgresLeadStore{db: db}
}

func (s *PostgresLeadStore) CreateLead(ctx context.Context, lead *Lead) error {
	if lead.Stage == "" {
		lead.Stage = "new"
	}
	query := `
		INSERT INTO leads (
			user_id, access_key_id, submission_id, name, email, subject, message, stage, notes, next_follow_up
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		ON CONFLICT (submission_id) DO NOTHING
		RETURNING id, created_at, updated_at
	`
	err := s.db.QueryRow(
		ctx,
		query,
		lead.UserID,
		lead.AccessKeyID,
		lead.SubmissionID,
		lead.Name,
		lead.Email,
		lead.Subject,
		lead.Message,
		lead.Stage,
		lead.Notes,
		lead.NextFollowUp,
	).Scan(&lead.ID, &lead.CreatedAt, &lead.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	return err
}

func (s *PostgresLeadStore) CreateLeadFromSubmission(ctx context.Context, userID, submissionID string) (*Lead, error) {
	// Fetch the submission owned by userID first
	var sub Submission
	var rawFields []byte
	err := s.db.QueryRow(ctx, `
		SELECT s.id, s.access_key_id, ak.label, s.user_id, s.subject, s.sender_email, s.fields,
		       s.source_host, s.ai_intent_tag, s.ai_reply_draft, s.created_at
		FROM submissions s
		JOIN access_keys ak ON ak.id = s.access_key_id
		WHERE s.id = $1 AND s.user_id = $2
	`, submissionID, userID).Scan(
		&sub.ID,
		&sub.AccessKeyID,
		&sub.FormLabel,
		&sub.UserID,
		&sub.Subject,
		&sub.SenderEmail,
		&rawFields,
		&sub.SourceHost,
		&sub.AIIntentTag,
		&sub.AIReplyDraft,
		&sub.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	fields := map[string]string{}
	if len(rawFields) > 0 {
		_ = json.Unmarshal(rawFields, &fields)
	}

	subID := sub.ID
	lead := &Lead{
		UserID:       userID,
		AccessKeyID:  sub.AccessKeyID,
		FormLabel:    sub.FormLabel,
		SubmissionID: &subID,
		Name:         firstFieldValue(fields, "name", "full_name", "fullName", "first_name"),
		Email:        sub.SenderEmail,
		Subject:      sub.Subject,
		Message:      firstFieldValue(fields, "message", "comments", "details"),
		Fields:       fields,
		SourceHost:   sub.SourceHost,
		AIIntentTag:  sub.AIIntentTag,
		AIReplyDraft: sub.AIReplyDraft,
		Stage:        "new",
	}
	if !sub.CreatedAt.IsZero() {
		subCreated := sub.CreatedAt
		lead.SubmissionCreatedAt = &subCreated
	}
	if lead.Email == "" {
		lead.Email = firstFieldValue(fields, "email", "replyTo")
	}

	query := `
		INSERT INTO leads (
			user_id, access_key_id, submission_id, name, email, subject, message, stage
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (submission_id) DO UPDATE SET updated_at = leads.updated_at
		RETURNING id, stage, notes, next_follow_up, created_at, updated_at
	`
	err = s.db.QueryRow(
		ctx,
		query,
		lead.UserID,
		lead.AccessKeyID,
		lead.SubmissionID,
		lead.Name,
		lead.Email,
		lead.Subject,
		lead.Message,
		lead.Stage,
	).Scan(
		&lead.ID,
		&lead.Stage,
		&lead.Notes,
		&lead.NextFollowUp,
		&lead.CreatedAt,
		&lead.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return lead, nil
}

func (s *PostgresLeadStore) ListLeads(ctx context.Context, userID, stage, filter, emailQuery string) ([]*Lead, error) {
	query := `
		SELECT l.id, l.user_id, l.access_key_id, ak.label, l.submission_id,
		       l.name, l.email, l.subject, l.message, l.stage, l.notes,
		       l.next_follow_up, l.created_at, l.updated_at,
		       COALESCE(s.fields, '{}'::jsonb), COALESCE(s.source_host, ''),
		       COALESCE(s.ai_intent_tag, ''), COALESCE(s.ai_reply_draft, ''), s.created_at
		FROM leads l
		JOIN access_keys ak ON ak.id = l.access_key_id
		LEFT JOIN submissions s ON s.id = l.submission_id
		WHERE l.user_id = $1
		  AND ($2 = '' OR $2 = 'all' OR l.stage = $2)
		  AND (
		      $3 <> 'needs_attention'
		      OR l.stage = 'new'
		      OR (l.next_follow_up IS NOT NULL AND l.next_follow_up <= now() AND l.stage NOT IN ('won', 'lost'))
		  )
		  AND ($4 = '' OR LOWER(l.email) LIKE '%' || LOWER($4) || '%' ESCAPE '\' OR LOWER(l.name) LIKE '%' || LOWER($4) || '%' ESCAPE '\')
		ORDER BY l.created_at DESC
		LIMIT 200
	`
	rows, err := s.db.Query(ctx, query, userID, stage, filter, escapeLikePattern(emailQuery))
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	leads := make([]*Lead, 0)
	for rows.Next() {
		var l Lead
		var rawFields []byte
		var subCreatedAt *time.Time
		if err := rows.Scan(
			&l.ID,
			&l.UserID,
			&l.AccessKeyID,
			&l.FormLabel,
			&l.SubmissionID,
			&l.Name,
			&l.Email,
			&l.Subject,
			&l.Message,
			&l.Stage,
			&l.Notes,
			&l.NextFollowUp,
			&l.CreatedAt,
			&l.UpdatedAt,
			&rawFields,
			&l.SourceHost,
			&l.AIIntentTag,
			&l.AIReplyDraft,
			&subCreatedAt,
		); err != nil {
			return nil, err
		}
		l.SubmissionCreatedAt = subCreatedAt
		l.Fields = map[string]string{}
		if len(rawFields) > 0 {
			_ = json.Unmarshal(rawFields, &l.Fields)
		}
		leads = append(leads, &l)
	}
	return leads, rows.Err()
}

func (s *PostgresLeadStore) CountLeads(ctx context.Context, userID string) (LeadCounts, error) {
	query := `
		SELECT
			COUNT(*) AS all_count,
			COUNT(*) FILTER (
				WHERE stage = 'new'
				   OR (next_follow_up IS NOT NULL AND next_follow_up <= now() AND stage NOT IN ('won', 'lost'))
			) AS needs_attention,
			COUNT(*) FILTER (WHERE stage = 'new') AS new_count,
			COUNT(*) FILTER (WHERE stage = 'contacted') AS contacted_count,
			COUNT(*) FILTER (WHERE stage = 'qualified') AS qualified_count,
			COUNT(*) FILTER (WHERE stage = 'won') AS won_count,
			COUNT(*) FILTER (WHERE stage = 'lost') AS lost_count
		FROM leads
		WHERE user_id = $1
	`
	var c LeadCounts
	err := s.db.QueryRow(ctx, query, userID).Scan(
		&c.All,
		&c.NeedsAttention,
		&c.New,
		&c.Contacted,
		&c.Qualified,
		&c.Won,
		&c.Lost,
	)
	return c, err
}

func (s *PostgresLeadStore) ListUntrackedSubmissions(ctx context.Context, userID, accessKeyID string, limit, offset int) ([]*Submission, int, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}

	var total int
	if err := s.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM submissions s
		LEFT JOIN leads l ON l.submission_id = s.id
		WHERE s.user_id = $1
		  AND s.is_spam = false
		  AND l.id IS NULL
		  AND ($2 = '' OR s.access_key_id::text = $2)
	`, userID, accessKeyID).Scan(&total); err != nil {
		return nil, 0, err
	}

	query := `
		SELECT s.id, s.access_key_id, ak.label, s.user_id, s.subject, s.sender_email,
		       s.fields, s.is_spam, s.is_read, s.ai_intent_tag, s.ai_reply_draft,
		       s.source_host, s.created_at
		FROM submissions s
		JOIN access_keys ak ON ak.id = s.access_key_id
		LEFT JOIN leads l ON l.submission_id = s.id
		WHERE s.user_id = $1
		  AND s.is_spam = false
		  AND l.id IS NULL
		  AND ($2 = '' OR s.access_key_id::text = $2)
		ORDER BY s.created_at DESC
		LIMIT $3 OFFSET $4
	`
	rows, err := s.db.Query(ctx, query, userID, accessKeyID, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	list := make([]*Submission, 0)
	for rows.Next() {
		var sub Submission
		var rawFields []byte
		if err := rows.Scan(
			&sub.ID,
			&sub.AccessKeyID,
			&sub.FormLabel,
			&sub.UserID,
			&sub.Subject,
			&sub.SenderEmail,
			&rawFields,
			&sub.IsSpam,
			&sub.IsRead,
			&sub.AIIntentTag,
			&sub.AIReplyDraft,
			&sub.SourceHost,
			&sub.CreatedAt,
		); err != nil {
			return nil, 0, err
		}
		sub.Fields = map[string]string{}
		if len(rawFields) > 0 {
			_ = json.Unmarshal(rawFields, &sub.Fields)
		}
		list = append(list, &sub)
	}
	return list, total, rows.Err()
}

func firstFieldValue(fields map[string]string, names ...string) string {
	for _, name := range names {
		for k, v := range fields {
			if strings.EqualFold(strings.TrimSpace(k), name) {
				if trimmed := strings.TrimSpace(v); trimmed != "" {
					return trimmed
				}
			}
		}
	}
	return ""
}

func (s *PostgresLeadStore) UpdateLead(ctx context.Context, userID, id string, update LeadUpdate) (*Lead, error) {
	var existing Lead
	var rawFields []byte
	var subCreatedAt *time.Time
	err := s.db.QueryRow(ctx, `
		SELECT l.id, l.user_id, l.access_key_id, ak.label, l.submission_id,
		       l.name, l.email, l.subject, l.message, l.stage, l.notes,
		       l.next_follow_up, l.created_at, l.updated_at,
		       COALESCE(s.fields, '{}'::jsonb), COALESCE(s.source_host, ''),
		       COALESCE(s.ai_intent_tag, ''), COALESCE(s.ai_reply_draft, ''), s.created_at
		FROM leads l
		JOIN access_keys ak ON ak.id = l.access_key_id
		LEFT JOIN submissions s ON s.id = l.submission_id
		WHERE l.id = $1 AND l.user_id = $2
	`, id, userID).Scan(
		&existing.ID,
		&existing.UserID,
		&existing.AccessKeyID,
		&existing.FormLabel,
		&existing.SubmissionID,
		&existing.Name,
		&existing.Email,
		&existing.Subject,
		&existing.Message,
		&existing.Stage,
		&existing.Notes,
		&existing.NextFollowUp,
		&existing.CreatedAt,
		&existing.UpdatedAt,
		&rawFields,
		&existing.SourceHost,
		&existing.AIIntentTag,
		&existing.AIReplyDraft,
		&subCreatedAt,
	)
	existing.SubmissionCreatedAt = subCreatedAt
	existing.Fields = map[string]string{}
	if len(rawFields) > 0 {
		_ = json.Unmarshal(rawFields, &existing.Fields)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}

	if update.Stage != nil {
		existing.Stage = *update.Stage
	}
	if update.Notes != nil {
		existing.Notes = *update.Notes
	}
	if update.ClearNextFollowUp {
		existing.NextFollowUp = nil
	} else if update.NextFollowUp != nil {
		existing.NextFollowUp = update.NextFollowUp
	}

	err = s.db.QueryRow(ctx, `
		UPDATE leads
		SET stage = $3, notes = $4, next_follow_up = $5, updated_at = now()
		WHERE id = $1 AND user_id = $2
		RETURNING updated_at
	`, id, userID, existing.Stage, existing.Notes, existing.NextFollowUp).Scan(&existing.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &existing, nil
}

func (s *PostgresLeadStore) DeleteLead(ctx context.Context, userID, id string) error {
	tag, err := s.db.Exec(ctx, `DELETE FROM leads WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
