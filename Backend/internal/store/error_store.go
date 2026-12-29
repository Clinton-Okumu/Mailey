package store

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// ErrorReport is a tracked bug shown in the admin Error tracking page.
type ErrorReport struct {
	ID          string    `json:"id"`
	Title       string    `json:"title"`
	Description string    `json:"description"`
	Priority    string    `json:"priority"` // low | medium | high
	Status      string    `json:"status"`   // open | closed
	CreatedBy   *string   `json:"created_by,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

const errorReportCols = `id, title, description, priority, status, created_by, created_at, updated_at`

func scanErrorReport(row pgx.Row) (*ErrorReport, error) {
	var e ErrorReport
	err := row.Scan(
		&e.ID, &e.Title, &e.Description, &e.Priority, &e.Status,
		&e.CreatedBy, &e.CreatedAt, &e.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &e, nil
}

// ListErrorReports returns paginated bug reports, optionally filtered by a
// search query, status, and/or priority.
func (s *AdminStore) ListErrorReports(ctx context.Context, query, status, priority string, limit, offset int) ([]ErrorReport, int64, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	q := strings.TrimSpace(query)
	pattern := "%" + escapeLikePattern(q) + "%"
	statusFilter := strings.ToLower(strings.TrimSpace(status))
	priorityFilter := strings.ToLower(strings.TrimSpace(priority))

	where := `
		WHERE ($1 = '' OR title ILIKE $2 ESCAPE '\' OR description ILIKE $2 ESCAPE '\')
		  AND ($3 = '' OR status = $3)
		  AND ($4 = '' OR priority = $4)
	`
	var total int64
	if err := s.db.QueryRow(ctx, `SELECT COUNT(*) FROM error_reports`+where,
		q, pattern, statusFilter, priorityFilter).Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := s.db.Query(ctx, `
		SELECT `+errorReportCols+`
		FROM error_reports
	`+where+`
		ORDER BY
			CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
			created_at DESC,
			id DESC
		LIMIT $5 OFFSET $6
	`, q, pattern, statusFilter, priorityFilter, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	list := make([]ErrorReport, 0)
	for rows.Next() {
		var e ErrorReport
		if err := rows.Scan(
			&e.ID, &e.Title, &e.Description, &e.Priority, &e.Status,
			&e.CreatedBy, &e.CreatedAt, &e.UpdatedAt,
		); err != nil {
			return nil, 0, err
		}
		list = append(list, e)
	}
	return list, total, rows.Err()
}

// GetErrorReportByID returns a single tracked bug or ErrNotFound.
func (s *AdminStore) GetErrorReportByID(ctx context.Context, id string) (*ErrorReport, error) {
	e, err := scanErrorReport(s.db.QueryRow(ctx, `
		SELECT `+errorReportCols+` FROM error_reports WHERE id = $1
	`, id))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return e, nil
}

// CreateErrorReport inserts a new tracked bug.
func (s *AdminStore) CreateErrorReport(ctx context.Context, title, description, priority, status, createdBy string) (*ErrorReport, error) {
	var createdByArg *string
	if strings.TrimSpace(createdBy) != "" {
		createdByArg = &createdBy
	}
	return scanErrorReport(s.db.QueryRow(ctx, `
		INSERT INTO error_reports (title, description, priority, status, created_by)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING `+errorReportCols,
		title, description, priority, status, createdByArg,
	))
}

// ErrorReportUpdate carries the merged editable fields for a bug report.
type ErrorReportUpdate struct {
	Title       string
	Description string
	Priority    string
	Status      string
}

// UpdateErrorReport updates all editable fields and bumps updated_at.
func (s *AdminStore) UpdateErrorReport(ctx context.Context, id string, update ErrorReportUpdate) (*ErrorReport, error) {
	e, err := scanErrorReport(s.db.QueryRow(ctx, `
		UPDATE error_reports
		SET title = $2, description = $3, priority = $4, status = $5, updated_at = now()
		WHERE id = $1
		RETURNING `+errorReportCols,
		id, update.Title, update.Description, update.Priority, update.Status,
	))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return e, nil
}

// DeleteErrorReport removes a tracked bug.
func (s *AdminStore) DeleteErrorReport(ctx context.Context, id string) error {
	tag, err := s.db.Exec(ctx, `DELETE FROM error_reports WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ExportErrorReports returns every tracked bug (or just the given ids) in the
// same priority/recency order as the list, without pagination.
func (s *AdminStore) ExportErrorReports(ctx context.Context, ids []string) ([]ErrorReport, error) {
	order := `
		ORDER BY
			CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
			created_at DESC,
			id DESC
	`
	var (
		rows pgx.Rows
		err  error
	)
	if len(ids) == 0 {
		rows, err = s.db.Query(ctx, `SELECT `+errorReportCols+` FROM error_reports`+order)
	} else {
		rows, err = s.db.Query(ctx, `SELECT `+errorReportCols+` FROM error_reports WHERE id::text = ANY($1)`+order, ids)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]ErrorReport, 0)
	for rows.Next() {
		var e ErrorReport
		if err := rows.Scan(
			&e.ID, &e.Title, &e.Description, &e.Priority, &e.Status,
			&e.CreatedBy, &e.CreatedAt, &e.UpdatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, e)
	}
	return list, rows.Err()
}
