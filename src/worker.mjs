import { execFile } from 'node:child_process'
import { findGit, glabEnvironment, makeClient } from './gitlab.mjs'
import { GITLAB_ORIGIN } from './model.mjs'
import { makeInstaller, makeUpdateChecker } from './updates.mjs'

export function gitlabPath(remote) {
  const { hostname, host } = new URL(GITLAB_ORIGIN)
  const prefixes = ['git@' + hostname + ':', 'ssh://git@' + hostname + ':8889/', 'ssh://git@' + hostname + '/', 'http://' + host + '/', 'https://' + host + '/']
  const prefix = prefixes.find(value => remote.startsWith(value))
  if (!prefix) return null
  const path = remote.slice(prefix.length).replace(/\/$/, '').replace(/\.git$/i, '')
  const parts = path.split('/')
  if (path.length > 512 || parts.length < 2 || parts.at(-1).length > 100 ||
      parts.some(part => !/^[a-z0-9_][a-z0-9_.-]*$/i.test(part))) return null
  return path
}

// Git itself resolves nested directories and linked worktrees. Never contact the remote.
export function readOrigin(cwd, signal) {
  const git = findGit()
  const local = process.platform === 'win32' ? /^[a-z]:[\\/]/i : /^\/(?!\/)/
  if (!git || !local.test(cwd)) return null
  return new Promise(resolve => {
    execFile(git, ['config', '--local', '--no-includes', '--get', 'remote.origin.url'], {
      cwd, shell: false, windowsHide: true, timeout: 3000, maxBuffer: 8192,
      env: glabEnvironment(), encoding: 'utf8', signal
    }, (error, stdout) => resolve(error ? null : stdout.trim()))
  })
}

export async function workspaceHint(host, client, signal, origin = readOrigin) {
  try {
    const focused = await host.call('workspace.readContext')
    if (!focused?.workspaceId) return { name: '' }
    const { workspaces } = await host.call('workspace.list')
    const row = workspaces.find(w => w.id === focused.workspaceId)
    if (!row || (row.hostId && row.hostId !== 'local')) return { name: '' }
    const remote = await origin(row.path, signal)
    if (!remote) return { name: String(row.project || focused.displayName || '').slice(0, 100) }
    const path = gitlabPath(remote)
    // A known non-company origin must never match a GitLab project by basename.
    if (!path) return { name: '' }
    const search = path.split('/').at(-1)
    let page = 1
    for (let scan = 0; scan < 5 && page && !signal.aborted; scan++) {
      const result = await client.projects({ search, page }, signal)
      const project = result.items.find(p => p.name.toLowerCase() === path.toLowerCase())
      if (project) return { project }
      page = result.nextPage
    }
  } catch { /* If discovery fails the manual project picker remains available. */ }
  return { name: '' }
}

export function activateWithClient(orca, client, updateChecker = makeUpdateChecker()) {
  orca.panels.handle('updates.check', updateChecker)
  orca.panels.handle('updates.install', makeInstaller(updateChecker))
  orca.panels.handle('projects.list', (input, ctx) => client.projects(input, ctx.signal))
  orca.panels.handle('labels.list', (input, ctx) => client.labels(input, ctx.signal))
  orca.panels.handle('issues.list', (input, ctx) => client.issues(input, ctx.signal))
  orca.panels.handle('members.list', (input, ctx) => client.members(input, ctx.signal))
  orca.panels.handle('issue.detail', (input, ctx) => client.detail(input, ctx.signal))
  orca.panels.handle('issue.notes', (input, ctx) => client.notes(input, ctx.signal))
  orca.panels.handle('issue.prepareStateChange', (input, ctx) => client.prepareStateChange(input, ctx.signal))
  orca.panels.handle('issue.comment', (input, ctx) => client.comment(input, ctx.signal))
  orca.panels.handle('issue.close', (input, ctx) => client.close(input, ctx.signal))
  orca.panels.handle('issue.reopen', (input, ctx) => client.reopen(input, ctx.signal))
  orca.panels.handle('issue.assign', (input, ctx) => client.assign(input, ctx.signal))
  orca.panels.handle('issue.edit', (input, ctx) => client.edit(input, ctx.signal))
  orca.panels.handle('issue.labels', (input, ctx) => client.setLabels(input, ctx.signal))
  orca.panels.handle('issue.create', (input, ctx) => client.create(input, ctx.signal))
  orca.panels.handle('workspace.hint', (_input, ctx) => workspaceHint(orca.host, client, ctx.signal))
}

export default function activate(orca) { activateWithClient(orca, makeClient()) }
