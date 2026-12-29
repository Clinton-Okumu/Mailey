package store

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// AdminTotals holds workspace-wide counts shown on the admin overview.
type AdminTotals struct {
	Users                int64 `json:"users"`
	Forms                int64 `json:"forms"`
	ActiveForms          int64 `json:"active_forms"`
	Submissions          int64 `json:"submissions"`
	SpamSubmissions      int64 `json:"spam_submissions"`
	SubmissionsThisMonth int64 `json:"submissions_this_month"`
	Leads                int64 `json:"leads"`
	StorageBytes         int64 `json:"storage_bytes"`
	AppStorageBytes      int64 `json:"app_storage_bytes"`
	VerifiedUsers        int64 `json:"verified_users"`
	UnverifiedUsers      int64 `json:"unverified_users"`
	NewUsers7d           int64 `json:"new_users_7d"`
	NewUsers30d          int64 `json:"new_users_30d"`
	FreeUsers            int64 `json:"free_users"`
	PaidUsers            int64 `json:"paid_users"`
	PersonalAccounts     int64 `json:"personal_accounts"`
	OrganizationAccounts int64 `json:"organization_accounts"`
}

// AdminStore provides cross-tenant aggregate queries for the staff console.
type AdminStore struct {
	db *pgxpool.Pool
}

func NewAdminStore(db *pgxpool.Pool) *AdminStore {
	return &AdminStore{db: db}
}

// Ping verifies database connectivity for the admin health cards.
func (s *AdminStore) Ping(ctx context.Context) error {
	return s.db.Ping(ctx)
}

// Totals returns total users, forms (access keys), and submissions.
func (s *AdminStore) Totals(ctx context.Context) (AdminTotals, error) {
	var t AdminTotals
	err := s.db.QueryRow(ctx, `
		SELECT
			(SELECT COUNT(*) FROM users),
			(SELECT COUNT(*) FROM access_keys),
			(SELECT COUNT(*) FROM access_keys WHERE is_active = true),
			(SELECT COUNT(*) FROM submissions),
			(SELECT COUNT(*) FROM submissions WHERE is_spam = true),
			(SELECT COUNT(*) FROM submissions WHERE created_at >= date_trunc('month', now())),
			(SELECT COUNT(*) FROM leads),
			(SELECT pg_database_size(current_database())),
			(SELECT COALESCE(SUM(pg_total_relation_size(relid)), 0) FROM pg_catalog.pg_statio_user_tables),
			(SELECT COUNT(*) FROM users WHERE email_verified = true),
			(SELECT COUNT(*) FROM users WHERE email_verified = false),
			(SELECT COUNT(*) FROM users WHERE created_at >= now() - interval '7 days'),
			(SELECT COUNT(*) FROM users WHERE created_at >= now() - interval '30 days'),
			(SELECT COUNT(*) FROM users WHERE plan = 'free'),
			(SELECT COUNT(*) FROM users WHERE plan <> 'free'),
			(SELECT COUNT(*) FROM users WHERE account_type = 'organization'),
			(SELECT COUNT(*) FROM users WHERE account_type <> 'organization')
	`).Scan(
		&t.Users,
		&t.Forms,
		&t.ActiveForms,
		&t.Submissions,
		&t.SpamSubmissions,
		&t.SubmissionsThisMonth,
		&t.Leads,
		&t.StorageBytes,
		&t.AppStorageBytes,
		&t.VerifiedUsers,
		&t.UnverifiedUsers,
		&t.NewUsers7d,
		&t.NewUsers30d,
		&t.FreeUsers,
		&t.PaidUsers,
		&t.OrganizationAccounts,
		&t.PersonalAccounts,
	)
	return t, err
}

// AdminUserRow is a single row in the admin Users table.
type AdminUserRow struct {
	ID               string    `json:"id"`
	Email            string    `json:"email"`
	FullName         string    `json:"full_name"`
	AccountType      string    `json:"account_type"`
	Plan             string    `json:"plan"`
	EmailVerified    bool      `json:"email_verified"`
	IsAdmin          bool      `json:"is_admin"`
	IsSuspended      bool      `json:"is_suspended"`
	CreatedAt        time.Time `json:"created_at"`
	FormsCount       int64     `json:"forms_count"`
	SubmissionsCount int64     `json:"submissions_count"`
	LeadsCount       int64     `json:"leads_count"`
}

type AdminUsersPage struct {
	Users []AdminUserRow `json:"users"`
	Total int64          `json:"total"`
}

// ListUsers returns paginated users with per-user form, submission, and lead
// counts. An optional query filters by email or full name.
func (s *AdminStore) ListUsers(ctx context.Context, query string, limit, offset int) (AdminUsersPage, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	q := strings.TrimSpace(query)
	pattern := "%" + escapeLikePattern(q) + "%"

	var page AdminUsersPage
	if err := s.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM users
		WHERE ($1 = '' OR email ILIKE $2 ESCAPE '\' OR full_name ILIKE $2 ESCAPE '\' )
	`, q, pattern).Scan(&page.Total); err != nil {
		return page, err
	}

	rows, err := s.db.Query(ctx, `
		SELECT
			u.id, u.email, u.full_name, u.account_type, u.plan,
			u.email_verified, u.is_admin, u.is_suspended, u.created_at,
			(SELECT COUNT(*) FROM access_keys ak WHERE ak.user_id = u.id),
			(SELECT COUNT(*) FROM submissions s WHERE s.user_id = u.id),
			(SELECT COUNT(*) FROM leads l WHERE l.user_id = u.id)
		FROM users u
		WHERE ($1 = '' OR u.email ILIKE $2 ESCAPE '\' OR u.full_name ILIKE $2 ESCAPE '\')
		ORDER BY u.created_at DESC, u.id DESC
		LIMIT $3 OFFSET $4
	`, q, pattern, limit, offset)
	if err != nil {
		return page, err
	}
	defer rows.Close()

	page.Users = make([]AdminUserRow, 0)
	for rows.Next() {
		var u AdminUserRow
		if err := rows.Scan(
			&u.ID,
			&u.Email,
			&u.FullName,
			&u.AccountType,
			&u.Plan,
			&u.EmailVerified,
			&u.IsAdmin,
			&u.IsSuspended,
			&u.CreatedAt,
			&u.FormsCount,
			&u.SubmissionsCount,
			&u.LeadsCount,
		); err != nil {
			return page, err
		}
		page.Users = append(page.Users, u)
	}
	return page, rows.Err()
}

// SetUserSuspended stops or restores a user's access. Every change bumps
// token_version (invalidating sessions); suspending also revokes active API
// tokens. Returns ErrNotFound when the user does not exist.
func (s *AdminStore) SetUserSuspended(ctx context.Context, userID string, suspended bool) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	tag, err := tx.Exec(
		ctx,
		`UPDATE users SET is_suspended = $2, token_version = token_version + 1, password_reset_token_hash = NULL, password_reset_token_expires_at = NULL, password_reset_sent_at = NULL WHERE id = $1`,
		userID, suspended,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	if suspended {
		if _, err := tx.Exec(
			ctx,
			`UPDATE api_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
			userID,
		); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// AdminUsageRow is a single row in the admin Usage table.
type AdminUsageRow struct {
	ID                   string `json:"id"`
	Email                string `json:"email"`
	FullName             string `json:"full_name"`
	AccountType          string `json:"account_type"`
	Plan                 string `json:"plan"`
	IsSuspended          bool   `json:"is_suspended"`
	FormsCount           int64  `json:"forms_count"`
	QuotaUsed            int64  `json:"quota_used"`
	QuotaLimit           int64  `json:"quota_limit"`
	SubmissionsTotal     int64  `json:"submissions_total"`
	SubmissionsThisMonth int64  `json:"submissions_this_month"`
}

type AdminUsagePage struct {
	Users []AdminUsageRow `json:"users"`
	Total int64           `json:"total"`
}

// ListUsage returns paginated per-user usage totals for the admin Usage page.
func (s *AdminStore) ListUsage(ctx context.Context, query string, limit, offset int) (AdminUsagePage, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	q := strings.TrimSpace(query)
	pattern := "%" + escapeLikePattern(q) + "%"

	var page AdminUsagePage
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
			(SELECT COALESCE(SUM(ak.monthly_count), 0) FROM access_keys ak WHERE ak.user_id = u.id),
			(SELECT COALESCE(SUM(ak.monthly_limit), 0) FROM access_keys ak WHERE ak.user_id = u.id),
			(SELECT COUNT(*) FROM submissions s WHERE s.user_id = u.id),
			(SELECT COUNT(*) FROM submissions s WHERE s.user_id = u.id AND s.created_at >= date_trunc('month', now()))
		FROM users u
		WHERE ($1 = '' OR u.email ILIKE $2 ESCAPE '\' OR u.full_name ILIKE $2 ESCAPE '\')
		ORDER BY
			(SELECT COUNT(*) FROM submissions s WHERE s.user_id = u.id) DESC,
			u.created_at DESC, u.id DESC
		LIMIT $3 OFFSET $4
	`, q, pattern, limit, offset)
	if err != nil {
		return page, err
	}
	defer rows.Close()

	page.Users = make([]AdminUsageRow, 0)
	for rows.Next() {
		var u AdminUsageRow
		if err := rows.Scan(
			&u.ID,
			&u.Email,
			&u.FullName,
			&u.AccountType,
			&u.Plan,
			&u.IsSuspended,
			&u.FormsCount,
			&u.QuotaUsed,
			&u.QuotaLimit,
			&u.SubmissionsTotal,
			&u.SubmissionsThisMonth,
		); err != nil {
			return page, err
		}
		page.Users = append(page.Users, u)
	}
	return page, rows.Err()
}

// UsageDay is one day bucket in a user's monthly usage series.
type UsageDay struct {
	Date  string `json:"date"`
	Count int64  `json:"count"`
	Spam  int64  `json:"spam"`
}

// UsageHour is one hour bucket for a user's selected day.
type UsageHour struct {
	Hour  int   `json:"hour"`
	Count int64 `json:"count"`
	Spam  int64 `json:"spam"`
}

// UserUsageDetail is the modal dataset for one user's usage.
type UserUsageDetail struct {
	Years        []int       `json:"years"`
	Daily        []UsageDay  `json:"daily"`
	Hourly       []UsageHour `json:"hourly,omitempty"`
	MonthlyTotal int64       `json:"monthly_total"`
}

// UserUsage returns daily submission counts for the requested UTC month and,
// when day is set, hourly counts for that day. All timestamps bucket in UTC.
func (s *AdminStore) UserUsage(ctx context.Context, userID string, year, month int, day *int) (UserUsageDetail, error) {
	start := time.Date(year, time.Month(month), 1, 0, 0, 0, 0, time.UTC)
	end := start.AddDate(0, 1, 0)
	lastDay := end.AddDate(0, 0, -1).Day()

	detail := UserUsageDetail{
		Years: make([]int, 0),
		Daily: make([]UsageDay, lastDay),
	}
	for i := 0; i < lastDay; i++ {
		detail.Daily[i] = UsageDay{Date: start.AddDate(0, 0, i).Format("2006-01-02")}
	}

	yearRows, err := s.db.Query(ctx, `
		SELECT DISTINCT EXTRACT(YEAR FROM created_at AT TIME ZONE 'UTC')::int AS y
		FROM submissions
		WHERE user_id = $1
		ORDER BY y DESC
	`, userID)
	if err != nil {
		return detail, err
	}
	for yearRows.Next() {
		var y int
		if err := yearRows.Scan(&y); err != nil {
			yearRows.Close()
			return detail, err
		}
		detail.Years = append(detail.Years, y)
	}
	if err := yearRows.Err(); err != nil {
		yearRows.Close()
		return detail, err
	}
	yearRows.Close()

	rows, err := s.db.Query(ctx, `
		SELECT
			EXTRACT(DAY FROM created_at AT TIME ZONE 'UTC')::int AS d,
			COUNT(*),
			COUNT(*) FILTER (WHERE is_spam)
		FROM submissions
		WHERE user_id = $1 AND created_at >= $2 AND created_at < $3
		GROUP BY d
	`, userID, start, end)
	if err != nil {
		return detail, err
	}
	for rows.Next() {
		var d int
		var count, spam int64
		if err := rows.Scan(&d, &count, &spam); err != nil {
			rows.Close()
			return detail, err
		}
		if d >= 1 && d <= lastDay {
			detail.Daily[d-1].Count = count
			detail.Daily[d-1].Spam = spam
			detail.MonthlyTotal += count
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return detail, err
	}
	rows.Close()

	if day != nil && *day >= 1 && *day <= lastDay {
		dayStart := start.AddDate(0, 0, *day-1)
		dayEnd := dayStart.AddDate(0, 0, 1)
		detail.Hourly = make([]UsageHour, 24)
		for h := 0; h < 24; h++ {
			detail.Hourly[h] = UsageHour{Hour: h}
		}
		hourRows, err := s.db.Query(ctx, `
			SELECT
				EXTRACT(HOUR FROM created_at AT TIME ZONE 'UTC')::int AS h,
				COUNT(*),
				COUNT(*) FILTER (WHERE is_spam)
			FROM submissions
			WHERE user_id = $1 AND created_at >= $2 AND created_at < $3
			GROUP BY h
		`, userID, dayStart, dayEnd)
		if err != nil {
			return detail, err
		}
		for hourRows.Next() {
			var h int
			var count, spam int64
			if err := hourRows.Scan(&h, &count, &spam); err != nil {
				hourRows.Close()
				return detail, err
			}
			if h >= 0 && h < 24 {
				detail.Hourly[h].Count = count
				detail.Hourly[h].Spam = spam
			}
		}
		if err := hourRows.Err(); err != nil {
			hourRows.Close()
			return detail, err
		}
		hourRows.Close()
	}

	return detail, nil
}

// AdminAccountRow is a staff account shown on the Admin users page.
type AdminAccountRow struct {
	ID            string    `json:"id"`
	Email         string    `json:"email"`
	FullName      string    `json:"full_name"`
	EmailVerified bool      `json:"email_verified"`
	IsSuspended   bool      `json:"is_suspended"`
	CreatedAt     time.Time `json:"created_at"`
}

const adminAccountCols = `id, email, full_name, email_verified, is_suspended, created_at`

func scanAdminAccount(row pgx.Row) (*AdminAccountRow, error) {
	var a AdminAccountRow
	err := row.Scan(&a.ID, &a.Email, &a.FullName, &a.EmailVerified, &a.IsSuspended, &a.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &a, nil
}

// ListAdmins returns paginated staff accounts (users with is_admin = true).
func (s *AdminStore) ListAdmins(ctx context.Context, query string, limit, offset int) ([]AdminAccountRow, int64, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	q := strings.TrimSpace(query)
	pattern := "%" + escapeLikePattern(q) + "%"

	var total int64
	if err := s.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM users
		WHERE is_admin = true AND ($1 = '' OR email ILIKE $2 ESCAPE '\' OR full_name ILIKE $2 ESCAPE '\' )
	`, q, pattern).Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := s.db.Query(ctx, `
		SELECT `+adminAccountCols+`
		FROM users
		WHERE is_admin = true AND ($1 = '' OR email ILIKE $2 ESCAPE '\' OR full_name ILIKE $2 ESCAPE '\' )
		ORDER BY created_at DESC, id DESC
		LIMIT $3 OFFSET $4
	`, q, pattern, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	list := make([]AdminAccountRow, 0)
	for rows.Next() {
		var a AdminAccountRow
		if err := rows.Scan(&a.ID, &a.Email, &a.FullName, &a.EmailVerified, &a.IsSuspended, &a.CreatedAt); err != nil {
			return nil, 0, err
		}
		list = append(list, a)
	}
	return list, total, rows.Err()
}

// CreateAdmin creates a verified, password-enabled staff account.
func (s *AdminStore) CreateAdmin(ctx context.Context, email, fullName, passwordHash string) (*AdminAccountRow, error) {
	row := s.db.QueryRow(ctx, `
		INSERT INTO users (email, password_hash, email_verified, is_admin, full_name)
		VALUES ($1, $2, true, true, $3)
		RETURNING `+adminAccountCols,
		email, passwordHash, fullName,
	)
	a, err := scanAdminAccount(row)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrDuplicateEmail
		}
		return nil, err
	}
	return a, nil
}

// AdminAccountUpdate carries the editable fields for an admin account.
type AdminAccountUpdate struct {
	Email            string
	FullName         string
	PasswordHash     *string // nil keeps the existing password
	BumpTokenVersion bool
}

// UpdateAdmin updates an existing staff account. Returns ErrNotFound when the
// id is not an admin user.
func (s *AdminStore) UpdateAdmin(ctx context.Context, id string, update AdminAccountUpdate) (*AdminAccountRow, error) {
	row := s.db.QueryRow(ctx, `
		UPDATE users
		SET email = $2,
		    full_name = $3,
		    password_hash = COALESCE($4, password_hash),
		    token_version = token_version + CASE WHEN $5 THEN 1 ELSE 0 END
		WHERE id = $1 AND is_admin = true
		RETURNING `+adminAccountCols,
		id, update.Email, update.FullName, update.PasswordHash, update.BumpTokenVersion,
	)
	a, err := scanAdminAccount(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrDuplicateEmail
		}
		return nil, err
	}
	return a, nil
}

// DeleteAdmin removes an admin account (and its owned data via FK cascades).
func (s *AdminStore) DeleteAdmin(ctx context.Context, id string) error {
	tag, err := s.db.Exec(ctx, `DELETE FROM users WHERE id = $1 AND is_admin = true`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// GetAdminByID returns one staff account or ErrNotFound.
func (s *AdminStore) GetAdminByID(ctx context.Context, id string) (*AdminAccountRow, error) {
	row := s.db.QueryRow(ctx, `
		SELECT `+adminAccountCols+`
		FROM users
		WHERE id = $1 AND is_admin = true
	`, id)
	a, err := scanAdminAccount(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return a, nil
}

// SecurityMonthlyPoint is one month in the security overview series.
type SecurityMonthlyPoint struct {
	Month string `json:"month"` // YYYY-MM (UTC)
	Count int64  `json:"count"`
	Spam  int64  `json:"spam"`
}

// SecurityOverview powers the admin Security page: quota usage, spam blocking
// totals, and a 12-month submission series for spotting spikes.
type SecurityOverview struct {
	QuotaUsed            int64                  `json:"quota_used"`
	QuotaLimit           int64                  `json:"quota_limit"`
	SubmissionsThisMonth int64                  `json:"submissions_this_month"`
	SubmissionsTotal     int64                  `json:"submissions_total"`
	SpamBlockedTotal     int64                  `json:"spam_blocked_total"`
	SpamBlockedThisMonth int64                  `json:"spam_blocked_this_month"`
	Monthly              []SecurityMonthlyPoint `json:"monthly"`
}

// SecurityOverview aggregates security-relevant usage metrics.
func (s *AdminStore) SecurityOverview(ctx context.Context) (SecurityOverview, error) {
	var out SecurityOverview
	err := s.db.QueryRow(ctx, `
		SELECT
			(SELECT COALESCE(SUM(monthly_count), 0) FROM access_keys),
			(SELECT COALESCE(SUM(monthly_limit), 0) FROM access_keys),
			(SELECT COUNT(*) FROM submissions WHERE created_at >= date_trunc('month', now())),
			(SELECT COUNT(*) FROM submissions),
			(SELECT COUNT(*) FROM submissions WHERE is_spam = true),
			(SELECT COUNT(*) FROM submissions WHERE is_spam = true AND created_at >= date_trunc('month', now()))
	`).Scan(
		&out.QuotaUsed,
		&out.QuotaLimit,
		&out.SubmissionsThisMonth,
		&out.SubmissionsTotal,
		&out.SpamBlockedTotal,
		&out.SpamBlockedThisMonth,
	)
	if err != nil {
		return out, err
	}

	now := time.Now().UTC()
	startMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC).AddDate(0, -11, 0)
	counts := make(map[string]SecurityMonthlyPoint)

	rows, err := s.db.Query(ctx, `
		SELECT
			to_char(date_trunc('month', created_at AT TIME ZONE 'UTC'), 'YYYY-MM') AS m,
			COUNT(*),
			COUNT(*) FILTER (WHERE is_spam)
		FROM submissions
		WHERE created_at >= $1
		GROUP BY m
		ORDER BY m
	`, startMonth)
	if err != nil {
		return out, err
	}
	for rows.Next() {
		var p SecurityMonthlyPoint
		if err := rows.Scan(&p.Month, &p.Count, &p.Spam); err != nil {
			rows.Close()
			return out, err
		}
		counts[p.Month] = p
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return out, err
	}
	rows.Close()

	out.Monthly = make([]SecurityMonthlyPoint, 0, 12)
	for i := 0; i < 12; i++ {
		key := startMonth.AddDate(0, i, 0).Format("2006-01")
		if p, ok := counts[key]; ok {
			out.Monthly = append(out.Monthly, p)
		} else {
			out.Monthly = append(out.Monthly, SecurityMonthlyPoint{Month: key})
		}
	}
	return out, nil
}

// SecurityBucket is one bar in the security submission history chart.
type SecurityBucket struct {
	Key   string `json:"key"`
	Count int64  `json:"count"`
	Spam  int64  `json:"spam"`
}

// SecuritySeries is the all-time drill-down series: years when no year is
// selected, months for a selected year, or days for a selected year+month.
type SecuritySeries struct {
	Granularity string           `json:"granularity"` // year | month | day
	Years       []int            `json:"years"`
	Series      []SecurityBucket `json:"series"`
	Total       int64            `json:"total"`
	SpamTotal   int64            `json:"spam_total"`
}

// SecuritySubmissionSeries returns global submission buckets for the Security
// page. Timestamps are bucketed in UTC. All years are zero-filled from the
// first to last year with data; months (12) and days (1..lastDay) are always
// zero-filled.
func (s *AdminStore) SecuritySubmissionSeries(ctx context.Context, year, month *int) (SecuritySeries, error) {
	out := SecuritySeries{
		Years:  make([]int, 0),
		Series: make([]SecurityBucket, 0),
	}

	yearRows, err := s.db.Query(ctx, `
		SELECT DISTINCT EXTRACT(YEAR FROM created_at AT TIME ZONE 'UTC')::int AS y
		FROM submissions
		ORDER BY y
	`)
	if err != nil {
		return out, err
	}
	for yearRows.Next() {
		var y int
		if err := yearRows.Scan(&y); err != nil {
			yearRows.Close()
			return out, err
		}
		out.Years = append(out.Years, y)
	}
	if err := yearRows.Err(); err != nil {
		yearRows.Close()
		return out, err
	}
	yearRows.Close()

	currentYear := time.Now().UTC().Year()
	hasCurrent := false
	for _, y := range out.Years {
		if y == currentYear {
			hasCurrent = true
			break
		}
	}
	if !hasCurrent {
		out.Years = append(out.Years, currentYear)
	}
	sort.Sort(sort.Reverse(sort.IntSlice(out.Years)))

	totals := func() {
		for _, b := range out.Series {
			out.Total += b.Count
			out.SpamTotal += b.Spam
		}
	}

	switch {
	case year == nil:
		out.Granularity = "year"
		rows, err := s.db.Query(ctx, `
			SELECT
				EXTRACT(YEAR FROM created_at AT TIME ZONE 'UTC')::int AS y,
				COUNT(*),
				COUNT(*) FILTER (WHERE is_spam)
			FROM submissions
			GROUP BY y
			ORDER BY y
		`)
		if err != nil {
			return out, err
		}
		counts := make(map[int]SecurityBucket)
		minYear, maxYear := 0, 0
		for rows.Next() {
			var y int
			var count, spam int64
			if err := rows.Scan(&y, &count, &spam); err != nil {
				rows.Close()
				return out, err
			}
			counts[y] = SecurityBucket{Key: strconv.Itoa(y), Count: count, Spam: spam}
			if minYear == 0 || y < minYear {
				minYear = y
			}
			if y > maxYear {
				maxYear = y
			}
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			return out, err
		}
		rows.Close()
		for y := minYear; y > 0 && y <= maxYear; y++ {
			if b, ok := counts[y]; ok {
				out.Series = append(out.Series, b)
			} else {
				out.Series = append(out.Series, SecurityBucket{Key: strconv.Itoa(y)})
			}
		}

	case month == nil:
		out.Granularity = "month"
		y := *year
		start := time.Date(y, 1, 1, 0, 0, 0, 0, time.UTC)
		end := start.AddDate(1, 0, 0)
		rows, err := s.db.Query(ctx, `
			SELECT
				EXTRACT(MONTH FROM created_at AT TIME ZONE 'UTC')::int AS m,
				COUNT(*),
				COUNT(*) FILTER (WHERE is_spam)
			FROM submissions
			WHERE created_at >= $1 AND created_at < $2
			GROUP BY m
		`, start, end)
		if err != nil {
			return out, err
		}
		counts := make(map[int]SecurityBucket)
		for rows.Next() {
			var m int
			var count, spam int64
			if err := rows.Scan(&m, &count, &spam); err != nil {
				rows.Close()
				return out, err
			}
			counts[m] = SecurityBucket{Count: count, Spam: spam}
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			return out, err
		}
		rows.Close()
		for m := 1; m <= 12; m++ {
			b := counts[m]
			b.Key = fmt.Sprintf("%04d-%02d", y, m)
			out.Series = append(out.Series, b)
		}

	default:
		out.Granularity = "day"
		y, m := *year, *month
		start := time.Date(y, time.Month(m), 1, 0, 0, 0, 0, time.UTC)
		end := start.AddDate(0, 1, 0)
		lastDay := end.AddDate(0, 0, -1).Day()
		rows, err := s.db.Query(ctx, `
			SELECT
				EXTRACT(DAY FROM created_at AT TIME ZONE 'UTC')::int AS d,
				COUNT(*),
				COUNT(*) FILTER (WHERE is_spam)
			FROM submissions
			WHERE created_at >= $1 AND created_at < $2
			GROUP BY d
		`, start, end)
		if err != nil {
			return out, err
		}
		counts := make(map[int]SecurityBucket)
		for rows.Next() {
			var d int
			var count, spam int64
			if err := rows.Scan(&d, &count, &spam); err != nil {
				rows.Close()
				return out, err
			}
			counts[d] = SecurityBucket{Count: count, Spam: spam}
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			return out, err
		}
		rows.Close()
		for d := 1; d <= lastDay; d++ {
			b := counts[d]
			b.Key = fmt.Sprintf("%04d-%02d-%02d", y, m, d)
			out.Series = append(out.Series, b)
		}
	}

	totals()
	return out, nil
}
