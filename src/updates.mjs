import { readFileSync } from 'node:fs'
import { releaseVersion } from './model.mjs'

const latestURL = 'https://api.github.com/repos/scstc/orca-gitlab-issue-plugin/releases/latest'

async function latestTag(fetchRelease, signal) {
  const response = await fetchRelease(latestURL, {
    method: 'GET', redirect: 'error', credentials: 'omit',
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'orca-gitlab-issue-plugin' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(7000)])
  })
  if (!response.ok) return null
  const release = await response.json()
  if (release?.draft !== false || release.prerelease !== false || !releaseVersion(release.tag_name)) return null
  return release.tag_name
}

export function makeUpdateChecker(fetchRelease = fetch) {
  let cached, expires = 0, pending
  return async (input, { signal }) => {
    if (!input || typeof input.manual !== 'boolean' || Object.keys(input).length !== 1) {
      throw new Error('Invalid update check.')
    }
    if (pending) return pending
    if (!input.manual && Date.now() < expires) return cached
    const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8'))
    const current = releaseVersion(manifest.version)
    // GitHub outages must never hide the installed version or break issue requests.
    pending = latestTag(fetchRelease, signal).catch(() => null).then(tag => {
      const result = { current, tag }
      if (!signal.aborted) {
        cached = result
        expires = Date.now() + (tag ? 6 * 60 : 5) * 60_000
      }
      return result
    }).finally(() => { pending = null })
    return pending
  }
}
