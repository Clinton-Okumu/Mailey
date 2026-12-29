export interface UserIdentityData {
  full_name: string
  email: string
  is_admin?: boolean
}

function initialsFor(user: UserIdentityData): string {
  const name = user.full_name?.trim() || user.email
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}

export function UserIdentity({ user }: { user: UserIdentityData }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
        {initialsFor(user)}
      </div>
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 truncate font-medium text-slate-900">
          {user.full_name || '—'}
          {user.is_admin && (
            <span className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              Admin
            </span>
          )}
        </p>
        <p className="truncate text-xs text-slate-500">{user.email}</p>
      </div>
    </div>
  )
}
