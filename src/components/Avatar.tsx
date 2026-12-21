import type { Profile } from '../lib/social'

export function Avatar({ p, size = 40 }: { p: Pick<Profile, 'avatar_url' | 'username' | 'display_name'> | null | undefined; size?: number }) {
  const letter = (p?.username || p?.display_name || '?').slice(0, 1).toUpperCase()
  return p?.avatar_url ? (
    <img src={p.avatar_url} alt="" className="avatar" style={{ width: size, height: size }} referrerPolicy="no-referrer" />
  ) : (
    <span className="avatar avatar-letter" style={{ width: size, height: size, fontSize: size * 0.45 }}>
      {letter}
    </span>
  )
}
