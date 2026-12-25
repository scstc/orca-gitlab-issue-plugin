export const GITLAB_ORIGIN = 'http://223.112.233.194:8888'
export const RELEASES_URL = 'https://github.com/scstc/orca-gitlab-issue-plugin/releases'

// Our fourth number is a build, written as +N in Orca and .N in release tags.
export function releaseVersion(tag) {
  if (typeof tag !== 'string' || !/^v?\d{1,9}\.\d{1,9}\.\d{1,9}(?:[.+]\d{1,9})?$/.test(tag)) return null
  return tag.replace(/^v/, '').replace('+', '.')
}

export function isNewerRelease(tag, current) {
  const latest = releaseVersion(tag)?.split('.').map(Number)
  const installed = releaseVersion(current)?.split('.').map(Number)
  if (!latest || !installed) return false
  for (let i = 0; i < 4; i++) {
    const diff = (latest[i] || 0) - (installed[i] || 0)
    if (diff) return diff > 0
  }
  return false
}

export const MAC_GLAB_MISSING = 'GitLab CLI not found on macOS. Install it with brew install glab or check the executable path, then restart Orca.'
export const PAGE_SIZE = 30
export const TEXT_LIMIT = 10000
export function safeWriteText(value, limit = TEXT_LIMIT, required = false) {
  return typeof value === 'string' && value.length <= limit && (!required || Boolean(value.trim())) &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) && !/^\s*\//m.test(value)
}

export function labelColors(color) {
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return null
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
  const linear = rgb.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
  return { background: color, foreground: luminance > 0.17912878 ? '#000000' : '#ffffff' }
}

// GitLab deadlines are calendar dates. Compare local calendar days without DST offsets.
export function localDay(now = new Date()) {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
}

export function dueDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const day = Date.parse(value)
  return Number.isFinite(day) && new Date(day).toISOString().startsWith(value) ? day : null
}

export function schedule(issue, today = localDay()) {
  if (issue.state === 'closed') return 'closed'
  const day = dueDay(issue.dueDate)
  if (day === null) return 'none'
  const days = (day - today) / 86400000
  return days < 0 ? 'overdue' : days === 0 ? 'today' : days <= 7 ? 'week' : 'later'
}

export function issueMatches(issue, search, label, due = '', unassigned = false, today = localDay()) {
  if (label && !issue.labels.includes(label)) return false
  if (unassigned && issue.assignees.length) return false
  if (due && schedule(issue, today) !== due) return false
  const q = search.trim().toLocaleLowerCase()
  if (!q) return true
  if (/^#\d+$/.test(q)) return `#${issue.iid}` === q
  return String(issue.iid).includes(q) || issue.title.toLocaleLowerCase().includes(q) ||
    [...issue.labels, issue.milestone?.title, ...(issue.assignees || []),
      ...(issue.assigneeMembers || []).map(p => '@' + p.username)]
      .some(name => name?.toLocaleLowerCase().includes(q))
}

export function safeIssueUrl(value, iid) {
  try {
    const url = new URL(value)
    if (url.origin === GITLAB_ORIGIN && !url.username && !url.password && !url.search && !url.hash &&
      url.pathname.endsWith(`/-/issues/${iid}`)) return url.href
  } catch { /* Invalid or foreign URL: never open it. */ }
  return null
}
