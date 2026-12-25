import { execFile } from 'node:child_process'
import { accessSync, constants, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isNewerRelease, releaseVersion, RELEASES_URL } from './model.mjs'

const latestURL = 'https://api.github.com/repos/scstc/orca-gitlab-issue-plugin/releases/latest'
const pluginKey = 'scstc.simple-gitlab-issues'
const installedFolder = fileURLToPath(new URL('../', import.meta.url))

export function findOrcaCli() {
  const env = process.env
  const windows = process.platform === 'win32'
  const name = windows ? 'orca.exe' : process.platform === 'linux' ? 'orca-ide' : 'orca'
  const absolute = windows ? /^[a-z]:[\\/]/i : /^\/(?!\/)/
  const candidates = [
    env.ORCA_CLI_COMMAND,
    process.resourcesPath && join(process.resourcesPath, 'bin', name),
    ...(windows ? [
      env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs', 'orca', 'resources', 'bin', name),
      env.ProgramFiles && join(env.ProgramFiles, 'orca', 'resources', 'bin', name)
    ] : process.platform === 'darwin' ? ['/Applications/Orca.app/Contents/Resources/bin/orca'] : []),
    ...(env.PATH || '').split(windows ? ';' : ':').filter(dir => absolute.test(dir)).map(dir => join(dir, name))
  ]
  for (const file of candidates) {
    if (!file || !absolute.test(file) || basename(file).toLowerCase() !== name) continue
    try {
      accessSync(file, constants.X_OK)
      if (statSync(file).isFile()) return file
    } catch { /* Try the next installed location. */ }
  }
  return null
}

// Keep the CLI on this machine and out of the user's project directory.
export function runOrca(args, signal) {
  const cli = findOrcaCli()
  if (!cli) throw new Error('Orca CLI unavailable.')
  const env = {}
  for (const key of ['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','HOME','TEMP','TMP','TMPDIR','XDG_CONFIG_HOME','XDG_RUNTIME_DIR','LANG','PATH']) {
    if (process.env[key]) env[key] = process.env[key]
  }
  return new Promise((resolve, reject) => {
    execFile(cli, ['plugin', ...args, '--environment', 'local', '--json'], {
      cwd: dirname(cli), shell: false, windowsHide: true, env, signal,
      timeout: args[0] === 'list' ? 8000 : 45000, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8'
    }, (error, stdout) => {
      try {
        const reply = JSON.parse(stdout)
        if (error && reply.ok !== false) throw new Error()
        resolve(reply)
      } catch { reject(new Error('Orca CLI did not confirm the operation.')) }
    })
  })
}

export function makeInstaller(check, run = runOrca, folder = installedFolder) {
  let installing = false
  return async (input, ctx) => {
    if (input?.confirmed !== true || !releaseVersion(input.tag) || Object.keys(input).length !== 2) {
      throw new Error('Invalid update request.')
    }
    if (installing) return { status: 'busy' }
    if (basename(dirname(folder)) !== pluginKey) return { status: 'source' }
    installing = true
    let started = false
    try {
      const { tag, current } = await check({ manual: true }, ctx)
      if (!tag || tag !== input.tag || !isNewerRelease(tag, current)) return { status: 'recheck' }
      const list = await run(['list'], ctx.signal)
      if (!list.ok) return { status: 'cli' }
      const plugin = list.result.plugins.find(p => p.pluginKey === pluginKey)
      if (plugin?.source?.kind !== 'git' || plugin.source.url + '/releases' !== RELEASES_URL ||
          plugin.source.contentHash !== basename(folder) || releaseVersion(plugin.version) !== current) {
        return { status: 'source' }
      }
      if (ctx.signal.aborted) return { status: 'cancelled' }
      // The ordinary update command may keep a pinned four-part tag. Never pass --approve.
      started = true
      const reply = await run(['install', RELEASES_URL + '/tag/' + tag], ctx.signal)
      if (['approval_required', 'approval_stale'].includes(reply.error?.code)) return { status: 'approval' }
      if (reply.ok && reply.result?.pluginKey === pluginKey && releaseVersion(reply.result.version) === releaseVersion(tag)) {
        return { status: 'installed' }
      }
      return { status: reply.ok ? 'unknown' : 'failed' }
    } catch { return { status: started ? 'unknown' : 'cli' } }
    finally { installing = false }
  }
}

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
      const result = { current, tag, canInstall: basename(dirname(installedFolder)) === pluginKey }
      if (!signal.aborted) {
        cached = result
        expires = Date.now() + (tag ? 6 * 60 : 5) * 60_000
      }
      return result
    }).finally(() => { pending = null })
    return pending
  }
}
