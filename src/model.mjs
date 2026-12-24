export const GITLAB_ORIGIN = 'http://223.112.233.194:8888'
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

export function issueMatches(issue, search, label) {
  if (label && !issue.labels.includes(label)) return false
  const q = search.trim().toLocaleLowerCase()
  if (!q) return true
  if (/^#\d+$/.test(q)) return `#${issue.iid}` === q
  return String(issue.iid).includes(q) || issue.title.toLocaleLowerCase().includes(q) ||
    issue.labels.some(name => name.toLocaleLowerCase().includes(q))
}

export function safeIssueUrl(value, iid) {
  try {
    const url = new URL(value)
    if (url.origin === GITLAB_ORIGIN && !url.username && !url.password && !url.search && !url.hash &&
      url.pathname.endsWith(`/-/issues/${iid}`)) return url.href
  } catch { /* Invalid or foreign URL: never open it. */ }
  return null
}
