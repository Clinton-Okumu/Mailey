package store

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Submission struct {
	ID           string            `json:"id"`
	AccessKeyID  string            `json:"access_key_id"`
	FormLabel    string            `json:"form_label"`
	UserID       string            `json:"user_id"`
	Subject      string            `json:"subject"`
	SenderEmail  string            `json:"sender_email"`
	Fields       map[string]string `json:"fields"`
	IsSpam       bool              `json:"is_spam"`
	IsRead       bool              `json:"is_read"`
	AIIntentTag  string            `json:"ai_intent_tag"`
	AIReplyDraft string            `json:"ai_reply_draft"`
	SourceHost   string            `json:"source_host"`
	CreatedAt    time.Time         `json:"created_at"`
}

type SubmissionCounts struct {
	Inbox int `json:"inbox"`
	Spam  int `json:"spam"`
	All   int `json:"all"`
}

type SubmissionUpdate struct {
	IsRead *bool
	IsSpam *bool
}

type SubmissionStore interface {
	CreateSubmission(ctx context.Context, sub *Submission) error
	ListSubmissions(ctx context.Context, userID, status, accessKeyID string, limit, offset int) ([]*Submission, error)
	CountSubmissions(ctx context.Context, userID, accessKeyID string) (SubmissionCounts, error)
	UpdateSubmission(ctx context.Context, userID, id string, update SubmissionUpdate) (*Submission, error)
	DeleteSubmission(ctx context.Context, userID, id string) error
}

type PostgresSubmissionStore struct {
	db *pgxpool.Pool
}

func NewPostgresSubmissionStore(db *pgxpool.Pool) *PostgresSubmissionStore {
	return &PostgresSubmissionStore{db: db}
}

func (s *PostgresSubmissionStore) CreateSubmission(ctx context.Context, sub *Submission) error {
	if sub.Fields == nil {
		sub.Fields = map[string]string{}
	}
	fieldsJSON, err := json.Marshal(sub.Fields)
	if err != nil {
		return err
	}

	query := `
		INSERT INTO submissions (
			access_key_id, user_id, subject, sender_email, fields,
			is_spam, is_read, ai_intent_tag, ai_reply_draft, source_host
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id, created_at
	`
	return s.db.QueryRow(
		ctx,
		query,
		sub.AccessKeyID,
		sub.UserID,
		sub.Subject,
		sub.SenderEmail,
		fieldsJSON,
		sub.IsSpam,
		sub.IsRead,
		sub.AIIntentTag,
		sub.AIReplyDraft,
		sub.SourceHost,
	).Scan(&sub.ID, &sub.CreatedAt)
}

func (s *PostgresSubmissionStore) ListSubmissions(
	ctx context.Context,
	userID, status, accessKeyID string,
	limit, offset int,
) ([]*Submission, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	if offset < 0 {
		offset = 0
	}

	query := `
		SELECT s.id, s.access_key_id, ak.label, s.user_id, s.subject, s.sender_email,
		       s.fields, s.is_spam, s.is_read, s.ai_intent_tag, s.ai_reply_draft,
		       s.source_host, s.created_at
		FROM submissions s
		JOIN access_keys ak ON ak.id = s.access_key_id
		WHERE s.user_id = $1
		  AND ($2 = '' OR s.access_key_id::text = $2)
		  AND (
		      ($3 = 'inbox' AND s.is_spam = false) OR
		      ($3 = 'spam'  AND s.is_spam = true)  OR
		      ($3 = 'all')
		  )
		ORDER BY s.created_at DESC, s.id DESC
		LIMIT $4 OFFSET $5
	`

	rows, err := s.db.Query(ctx, query, userID, accessKeyID, status, limit, offset)
	if err != nil {
		return nil, err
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
			return nil, err
		}
		sub.Fields = map[string]string{}
		if len(rawFields) > 0 {
			_ = json.Unmarshal(rawFields, &sub.Fields)
		}
		list = append(list, &sub)
	}
	return list, rows.Err()
}

func (s *PostgresSubmissionStore) CountSubmissions(
	ctx context.Context,
	userID, accessKeyID string,
) (SubmissionCounts, error) {
	query := `
		SELECT
			COUNT(*) FILTER (WHERE is_spam = false) AS inbox_count,
			COUNT(*) FILTER (WHERE is_spam = true)  AS spam_count,
			COUNT(*) AS all_count
		FROM submissions
		WHERE user_id = $1
		  AND ($2 = '' OR access_key_id::text = $2)
	`
	var counts SubmissionCounts
	err := s.db.QueryRow(ctx, query, userID, accessKeyID).Scan(
		&counts.Inbox,
		&counts.Spam,
		&counts.All,
	)
	return counts, err
}

func (s *PostgresSubmissionStore) UpdateSubmission(
	ctx context.Context,
	userID, id string,
	update SubmissionUpdate,
) (*Submission, error) {
	query := `
		UPDATE submissions s
		SET is_read = COALESCE($3, s.is_read),
		    is_spam = COALESCE($4, s.is_spam)
		FROM access_keys ak
		WHERE s.id = $1 AND s.user_id = $2 AND ak.id = s.access_key_id
		RETURNING s.id, s.access_key_id, ak.label, s.user_id, s.subject, s.sender_email,
		          s.fields, s.is_spam, s.is_read, s.ai_intent_tag, s.ai_reply_draft,
		          s.source_host, s.created_at
	`
	var sub Submission
	var rawFields []byte
	err := s.db.QueryRow(ctx, query, id, userID, update.IsRead, update.IsSpam).Scan(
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
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	sub.Fields = map[string]string{}
	if len(rawFields) > 0 {
		_ = json.Unmarshal(rawFields, &sub.Fields)
	}
	return &sub, nil
}

func (s *PostgresSubmissionStore) DeleteSubmission(ctx context.Context, userID, id string) error {
	tag, err := s.db.Exec(ctx, `DELETE FROM submissions WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
