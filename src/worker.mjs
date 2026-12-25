import { makeClient } from './gitlab.mjs'
import { makeUpdateChecker } from './updates.mjs'

export function activateWithClient(orca, client, updateChecker = makeUpdateChecker()) {
  orca.panels.handle('updates.check', updateChecker)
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
  orca.panels.handle('workspace.hint', async () => {
    // No Git remotes in the public SDK. Match only a unique exact name; never assume identity.
    try {
      const focused = await orca.host.call('workspace.readContext')
      if (!focused) return { name: '' }
      const { workspaces } = await orca.host.call('workspace.list')
      const row = workspaces.find(w => w.id === focused.workspaceId)
      return { name: String(row?.project || focused.displayName || '').slice(0, 100) }
    } catch { return { name: '' } }
  })
}

export default function activate(orca) { activateWithClient(orca, makeClient()) }
