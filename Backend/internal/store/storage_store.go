package store

import (
	"context"
	"strings"
)

// StorageUserRow is a single row in the admin Storage table.
type StorageUserRow struct {
	ID               string `json:"id"`
	Email            string `json:"email"`
	FullName         string `json:"full_name"`
	AccountType      string `json:"account_type"`
	Plan             string `json:"plan"`
	IsSuspended      bool   `json:"is_suspended"`
	FormsCount       int64  `json:"forms_count"`
	SubmissionsCount int64  `json:"submissions_count"`
	LeadsCount       int64  `json:"leads_count"`
	StorageBytes     int64  `json:"storage_bytes"`
	QuotaUsed        int64  `json:"quota_used"`
	QuotaLimit       int64  `json:"quota_limit"`
}

type StorageUserPage struct {
	Users []StorageUserRow
	Total int64
}

// ListUserStorage returns per-user storage consumption (approximate tuple
// bytes for their rows) ordered by largest storage first.
func (s *AdminStore) ListUserStorage(ctx context.Context, query string, limit, offset int) (StorageUserPage, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	q := strings.TrimSpace(query)
	pattern := "%" + escapeLikePattern(q) + "%"

	var page StorageUserPage
	if err := s.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM users
		WHERE ($1 = '' OR email ILIKE $2 ESCAPE '\' OR full_name ILIKE $2 ESCAPE '\' )
	`, q, pattern).Scan(&page.Total); err != nil {
		return page, err
	}

	rows, err := s.db.Query(ctx, `
		SELECT
			u.id, u.email, u.full_name, u.account_type, u.plan, u.is_suspended,
			(SELECT COUNT(*) FROM access_keys ak WHERE ak.user_id = u.id),
			(SELECT COUNT(*) FROM submissions s WHERE s.user_id = u.id),
			(SELECT COUNT(*) FROM leads l WHERE l.user_id = u.id),
			pg_column_size(u)
			  + COALESCE((SELECT SUM(pg_column_size(s)) FROM submissions s WHERE s.user_id = u.id), 0)
			  + COALESCE((SELECT SUM(pg_column_size(l)) FROM leads l WHERE l.user_id = u.id), 0)
			  + COALESCE((SELECT SUM(pg_column_size(ak)) FROM access_keys ak WHERE ak.user_id = u.id), 0)
			  + COALESCE((SELECT SUM(pg_column_size(at)) FROM api_tokens at WHERE at.user_id = u.id), 0),
			u.monthly_count,
			u.monthly_limit
		FROM users u
		WHERE ($1 = '' OR u.email ILIKE $2 ESCAPE '\' OR u.full_name ILIKE $2 ESCAPE '\')
		ORDER BY
			pg_column_size(u)
			  + COALESCE((SELECT SUM(pg_column_size(s)) FROM submissions s WHERE s.user_id = u.id), 0)
			  + COALESCE((SELECT SUM(pg_column_size(l)) FROM leads l WHERE l.user_id = u.id), 0)
			  + COALESCE((SELECT SUM(pg_column_size(ak)) FROM access_keys ak WHERE ak.user_id = u.id), 0)
			  + COALESCE((SELECT SUM(pg_column_size(at)) FROM api_tokens at WHERE at.user_id = u.id), 0) DESC,
			u.id
		LIMIT $3 OFFSET $4
	`, q, pattern, limit, offset)
	if err != nil {
		return page, err
	}
	defer rows.Close()

	page.Users = make([]StorageUserRow, 0)
	for rows.Next() {
		var u StorageUserRow
		if err := rows.Scan(
			&u.ID, &u.Email, &u.FullName, &u.AccountType, &u.Plan, &u.IsSuspended,
			&u.FormsCount, &u.SubmissionsCount, &u.LeadsCount,
			&u.StorageBytes, &u.QuotaUsed, &u.QuotaLimit,
		); err != nil {
			return page, err
		}
		page.Users = append(page.Users, u)
	}
	return page, rows.Err()
}

// StorageTotals returns the full database size and the total size of user
// tables (including indexes and TOAST) for the Storage summary cards.
func (s *AdminStore) StorageTotals(ctx context.Context) (databaseBytes, appBytes int64, err error) {
	err = s.db.QueryRow(ctx, `
		SELECT
			pg_database_size(current_database()),
			(SELECT COALESCE(SUM(pg_total_relation_size(relid)), 0)
			 FROM pg_catalog.pg_statio_user_tables)
	`).Scan(&databaseBytes, &appBytes)
	return databaseBytes, appBytes, err
}

// FreeUserSpace deletes all stored usage data owned by the user — every
// submission and lead (all-time) — and resets their account-wide monthly
// quota counter (plus per-form display counters), freeing database rows and
// monthly quota allowance. Profile, forms, and API tokens are kept.
func (s *AdminStore) FreeUserSpace(ctx context.Context, userID string) (deletedSubmissions, deletedLeads, resetForms int64, err error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return 0, 0, 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE id = $1)`, userID).Scan(&exists); err != nil {
		return 0, 0, 0, err
	}
	if !exists {
		return 0, 0, 0, ErrNotFound
	}

	tag, err := tx.Exec(ctx, `DELETE FROM submissions WHERE user_id = $1`, userID)
	if err != nil {
		return 0, 0, 0, err
	}
	deletedSubmissions = tag.RowsAffected()

	tag, err = tx.Exec(ctx, `DELETE FROM leads WHERE user_id = $1`, userID)
	if err != nil {
		return 0, 0, 0, err
	}
	deletedLeads = tag.RowsAffected()

	if _, err := tx.Exec(ctx, `
		UPDATE users SET monthly_count = 0, quota_reset_at = now() WHERE id = $1
	`, userID); err != nil {
		return 0, 0, 0, err
	}
	tag, err = tx.Exec(ctx, `
		UPDATE access_keys
		SET monthly_count = 0, last_reset_at = now()
		WHERE user_id = $1
	`, userID)
	if err != nil {
		return 0, 0, 0, err
	}
	resetForms = tag.RowsAffected()

	if err := tx.Commit(ctx); err != nil {
		return 0, 0, 0, err
	}
	return deletedSubmissions, deletedLeads, resetForms, nil
}

// VacuumAfterFreeSpace reclaims freed row pages for reuse in submissions and
// leads after deletions. Best-effort: callers log failures without failing
// the request.
func (s *AdminStore) VacuumAfterFreeSpace(ctx context.Context) error {
	for _, stmt := range []string{
		`VACUUM (ANALYZE) submissions`,
		`VACUUM (ANALYZE) leads`,
	} {
		if _, err := s.db.Exec(ctx, stmt); err != nil {
			return err
		}
	}
	return nil
}
