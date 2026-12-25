// Explicit local executable; never evaluate text as a command.
import { execFile } from 'node:child_process'
import { accessSync, constants, realpathSync, statSync } from 'node:fs'
import { dirname, posix, win32 } from 'node:path'
import { GITLAB_ORIGIN, MAC_GLAB_MISSING, PAGE_SIZE, TEXT_LIMIT, dueDay, localDay, issueMatches, safeIssueUrl, safeWriteText } from './model.mjs'

const MAX_PAGE = 10000
const missingGlab = process.platform === 'darwin' ? MAC_GLAB_MISSING : 'glab was not found in a local installation or PATH.'
const LABEL_PAGE_SIZE = 100
const short = (value, max = 512) => typeof value === 'string' ? value.slice(0, max) : ''
const positiveInt = value => Number.isSafeInteger(value) && value > 0
const validText = (value, max) => typeof value === 'string' && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value)
const strictRecord = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => keys.includes(key))
const fail = () => { throw new Error('Invalid filter or project selection.') }

export function projectQuery(input) {
  if (!strictRecord(input, ['search', 'page']) || !validText(input.search, 100) || !positiveInt(input.page) || input.page > MAX_PAGE) fail()
  return { search: input.search.trim(), page: input.page }
}

export function issueQuery(input) {
  if (!strictRecord(input, ['projectId', 'state', 'mine', 'search', 'label', 'page', 'due', 'unassigned', 'sort']) || !positiveInt(input.projectId) ||
      !['opened', 'closed', 'all'].includes(input.state) || typeof input.mine !== 'boolean' ||
      !validText(input.search, 200) || !validText(input.label, 255) || !positiveInt(input.page) || input.page > MAX_PAGE) fail()
  const { due = '', unassigned = false, sort = 'updated' } = input
  if (!['', 'overdue', 'today', 'week', 'later', 'none'].includes(due) || (due && input.state === 'closed') ||
      typeof unassigned !== 'boolean' || (unassigned && input.mine) || !['updated', 'newest', 'oldest', 'stale'].includes(sort)) fail()
  return { projectId: input.projectId, state: input.state, mine: input.mine, search: input.search.trim(), label: input.label, page: input.page, due, unassigned, sort }
}

function params(values) { return new URLSearchParams(Object.entries(values).map(([k, v]) => [k, String(v)])).toString() }

function executableFile(candidate) {
  try {
    const real = realpathSync(candidate)
    if (!statSync(real).isFile()) return null
    accessSync(real, constants.X_OK)
    return real
  } catch { return null }
}

// A GUI launch may omit Homebrew and user installation directories from PATH.
export function findGlab(env = process.env, resolveFile = executableFile, platform = process.platform) {
  return findTool('glab', env, resolveFile, platform)
}

export function findGit(env = process.env, resolveFile = executableFile, platform = process.platform) {
  return findTool('git', env, resolveFile, platform)
}

function findTool(tool, env, resolveFile, platform) {
  const windows = platform === 'win32'
  const path = windows ? win32 : posix
  const executable = windows ? tool + '.exe' : tool
  const install = tool === 'git' ? ['Git', 'cmd'] : ['glab']
  const directories = windows ? [
    env.ProgramFiles && win32.join(env.ProgramFiles, ...install),
    env['ProgramFiles(x86)'] && win32.join(env['ProgramFiles(x86)'], ...install),
    env.LOCALAPPDATA && win32.join(env.LOCALAPPDATA, 'Programs', ...install),
    ...(env.Path || env.PATH || '').split(';')
  ] : [
    ...(platform === 'darwin' ? ['/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin'] : ['/usr/local/bin']),
    '/usr/bin', '/bin',
    ...(platform === 'linux' ? ['/home/linuxbrew/.linuxbrew/bin'] : []),
    env.HOME && posix.join(env.HOME, '.local', 'bin'),
    env.HOME && posix.join(env.HOME, 'bin'),
    ...(env.PATH || '').split(':')
  ]
  const absolute = windows ? /^[a-z]:[\\/]/i : /^\/(?!\/)/
  for (let dir of directories) {
    if (!dir) continue
    if (windows) dir = dir.trim().replace(/^"|"$/g, '')
    if (!absolute.test(dir) || /[\u0000-\u001f]/.test(dir)) continue
    const real = resolveFile(path.join(dir, executable))
    if (!real || !absolute.test(real) || /[\u0000-\u001f]/.test(real)) continue
    const name = path.basename(real)
    if ((windows ? name.toLowerCase() : name) === executable) return real
  }
  return null
}
// No endpoint, method, binary or env input from the panel: all calls below are constructed by independent schemas.
export function glabInvocation(method, endpoint, body) {
  return { args: ['api', '--method', method, endpoint, ...(body === undefined ? [] : ['--input', '-'])], stdin: body === undefined ? undefined : JSON.stringify(body) }
}
export function glabEnvironment(source = process.env, platform = process.platform) {
  const env = { GITLAB_HOST: new URL(GITLAB_ORIGIN).host, NO_COLOR: '1', GLAB_PROMPT_DISABLED: '1' }
  // Keep OS login/keyring access without copying token, debug or proxy overrides.
  const keys = platform === 'win32'
    ? ['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'HOME', 'HOMEDRIVE', 'HOMEPATH', 'TEMP', 'TMP', 'ProgramData']
    : ['HOME', 'USER', 'LOGNAME', 'TMPDIR', 'LANG', 'LC_ALL', 'LC_CTYPE', 'XDG_CONFIG_HOME']
  if (platform === 'linux') keys.push('XDG_RUNTIME_DIR', 'DBUS_SESSION_BUS_ADDRESS')
  if (platform !== 'win32') env.PATH = '/usr/bin:/bin:/usr/sbin:/sbin'
  for (const key of keys) if (source[key]) env[key] = source[key]
  return env
}
function runJson(method, endpoint, body, signal) {
  const glab = findGlab()
  if (!glab) return Promise.reject(new Error(missingGlab))
  return new Promise((resolve, reject) => {
    const { args, stdin } = glabInvocation(method, endpoint, body)
    const child = execFile(glab, args, {
      shell: false, windowsHide: true, timeout: 12000, maxBuffer: 8 * 1024 * 1024,
      encoding: 'utf8', signal, env: glabEnvironment(), cwd: dirname(glab)
    }, (error, stdout, stderr) => {
      if (error) {
        // Do not expose CLI output, command lines, headers or server data in diagnostics.
        const message = String(stderr || '')
        const reason = error.code === 'ENOENT' ? missingGlab :
          /401|403|unauthorized|forbidden|not logged in|authentication/i.test(message) ? 'GitLab login or project permission is missing.' :
          /404|not found/i.test(message) ? 'Project is unavailable or you do not have permission.' :
          error.killed || /timeout|connect|dial|network|TLS/i.test(message) ? 'GitLab request timed out or the network is unavailable.' :
          'GitLab request failed. Check your existing glab login and network.'
        reject(new Error(reason)); return
      }
      try {
        const value = JSON.parse(stdout)
        if (!value || typeof value !== 'object') throw new Error()
        resolve(value)
      } catch { reject(new Error('GitLab returned an unexpected response.')) }
    })
    // Do not put the comment, description or other payload in the process argv or logs.
    child.stdin?.on('error', () => {})
    child.stdin?.end(stdin, 'utf8')
  })
}
const readJson = (endpoint, signal) => runJson('GET', endpoint, undefined, signal)
function writeJson(method, endpoint, body, signal) {
  const keys = Object.keys(body).sort().join(',')
  const allowed = method === 'POST' && /^projects\/\d+\/issues\/\d+\/notes$/.test(endpoint) && keys === 'body' ||
    method === 'POST' && /^projects\/\d+\/issues$/.test(endpoint) && ['description,title','description,labels,title','assignee_ids,description,title','assignee_ids,description,labels,title'].includes(keys) ||
    method === 'PUT' && /^projects\/\d+\/issues\/\d+$/.test(endpoint) && ['state_event','assignee_ids','description,title','add_labels','remove_labels','add_labels,remove_labels'].includes(keys)
  if (!allowed) fail()
  return runJson(method, endpoint, body, signal)
}
const arr = value => { if (!Array.isArray(value)) throw new Error('GitLab returned an unexpected response.'); return value }
const issuePeople = i => (Array.isArray(i.assignees) ? i.assignees : i.assignee ? [i.assignee] : [])
const person = p => ({ id: p.id, name: short(p.name || p.username, 100), username: short(p.username, 100) })
const people = i => issuePeople(i).filter(p => positiveInt(p?.id)).map(person)
const sameIds = (a, b) => a.length === b.length && a.every(x => b.includes(x))
const inputError = text => { throw new Error(text) }
const issueResult = (r, projectId, iid) => {
  if (!r || r.project_id !== projectId || !positiveInt(r.iid) || (iid && r.iid !== iid)) inputError('GitLab returned an unexpected response.')
  return r
}
function taskProgress(status) {
  const { count, completed_count: done } = status || {}
  return positiveInt(count) && Number.isSafeInteger(done) && done >= 0 && done <= count ? { count, done } : null
}
const displayIssue = i => ({
  iid: i.iid, title: short(i.title, 4096), state: i.state, updatedAt: short(i.updated_at, 64),
  dueDate: dueDay(i.due_date) === null ? '' : i.due_date,
  milestone: positiveInt(i.milestone?.id) ? { id: i.milestone.id, title: short(i.milestone.title, 255) } : null,
  comments: Number.isSafeInteger(i.user_notes_count) && i.user_notes_count >= 0 ? i.user_notes_count : null,
  tasks: taskProgress(i.task_completion_status),
  labels: Array.isArray(i.labels) ? i.labels.filter(name => validText(name, 255)).slice(0, 100) : [],
  assignees: issuePeople(i).map(a => short(a?.name || a?.username, 100)).filter(Boolean).slice(0, 10),
  assigneeMembers: people(i).slice(0, 20), url: safeIssueUrl(i.web_url, i.iid)
})

export function makeClient(get = readJson, write = get === readJson ? writeJson : async () => { throw new Error('Mock transport does not allow writes.') }) {
  // Only projects returned by the authenticated membership listing can be queried.
  const projects = new Map()
  const knownIssues = new Map(), knownMembers = new Map(), knownLabels = new Map(), pending = new Set()
  const key = (projectId, iid) => `${projectId}:${iid}`
  const remember = (projectId, issue) => { if (issue.project_id === projectId && positiveInt(issue.iid)) knownIssues.set(key(projectId, issue.iid), { state: issue.state, labels: Array.isArray(issue.labels) ? issue.labels : [], assigneeIds: people(issue).map(p => p.id), editable: (issue.description == null || typeof issue.description === 'string' && issue.description.length <= TEXT_LIMIT) && typeof issue.title === 'string' && issue.title.length <= 255 }) }
  function requireProject(id) { if (!positiveInt(id) || !projects.has(id)) fail() }
  function target(input, keys) {
    if (!strictRecord(input, ['projectId', 'iid', ...keys]) || !positiveInt(input.iid)) fail()
    requireProject(input.projectId)
    const known = knownIssues.get(key(input.projectId, input.iid))
    if (!known) inputError('Issue is not in the loaded project. Refresh first.')
    return { path: `projects/${input.projectId}/issues/${input.iid}`, known }
  }
  function validateMembers(projectId, ids, retained = []) {
    if (!Array.isArray(ids) || ids.length > 20 || new Set(ids).size !== ids.length || !ids.every(id => positiveInt(id) && (knownMembers.get(projectId)?.has(id) || retained.includes(id)))) inputError('Select only loaded project members.')
  }
  function validateLabels(projectId, names, retained = []) {
    if (!Array.isArray(names) || names.length > 100 || new Set(names).size !== names.length || !names.every(n => validText(n, 255) && n && (knownLabels.get(projectId)?.has(n) || retained.includes(n)))) inputError('Select only loaded project labels.')
  }
  function validateContent(title, description) {
    if (!validText(title, 255) || !title.trim() || !safeWriteText(title, 255, true) || !safeWriteText(description)) inputError('Enter a valid title and description; slash commands are not allowed.')
  }
  async function mutate(id, iid, method, endpoint, body, signal) {
    const k = key(id, iid)
    if (pending.has(k)) inputError('An operation is already in progress for this issue.')
    pending.add(k)
    try { return await write(method, endpoint, body, signal) } finally { pending.delete(k) }
  }
  return {
    async projects(input, signal) {
      const q = projectQuery(input)
      const rows = arr(await get(`projects?${params({ membership: true, simple: true, order_by: 'path', sort: 'asc', per_page: PAGE_SIZE, page: q.page, search: q.search })}`, signal))
      const items = rows.filter(p => positiveInt(p.id) && typeof p.path_with_namespace === 'string').map(p => ({ id: p.id, name: short(p.path_with_namespace) }))
      items.forEach(p => projects.set(p.id, p.name))
      return { items, nextPage: rows.length === PAGE_SIZE && q.page < MAX_PAGE ? q.page + 1 : null }
    },
    async labels(input, signal) {
      if (!strictRecord(input, ['projectId'])) fail()
      const id = input.projectId
      requireProject(id)
      const labels = new Map()
      for (let page = 1; page <= 20; page++) {
        const rows = arr(await get(`projects/${id}/labels?${params({ include_ancestor_groups: true, per_page: LABEL_PAGE_SIZE, page })}`, signal))
        for (const item of rows) {
          if (validText(item.name, 255) && item.name && !labels.has(item.name)) labels.set(item.name, { name: item.name, color: /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : null })
        }
        if (rows.length < LABEL_PAGE_SIZE) { knownLabels.set(id, new Set(labels.keys())); return { items: [...labels.values()], truncated: false } }
      }
      knownLabels.set(id, new Set(labels.keys()))
      return { items: [...labels.values()], truncated: true }
    },
    async issues(input, signal) {
      const q = issueQuery(input)
      requireProject(q.projectId)
      const today = localDay()
      const orderBy = ['newest', 'oldest'].includes(q.sort) ? 'created_at' : 'updated_at'
      const direction = ['oldest', 'stale'].includes(q.sort) ? 'asc' : 'desc'
      // Match title, IID and labels across source pages, not just the currently visible rows.
      // Exact local label match also handles commas and reserved GitLab filter names safely.
      let page = q.page
      for (let scan = 0; scan < 5; scan++, page++) {
        const rows = arr(await get(`projects/${q.projectId}/issues?${params({ state: q.state, scope: q.mine ? 'assigned_to_me' : 'all', per_page: PAGE_SIZE, page, order_by: orderBy, sort: direction })}`, signal))
        const items = rows.filter(i => i.project_id === q.projectId && positiveInt(i.iid) && ['opened', 'closed'].includes(i.state))
          .map(i => ({ raw: i, item: displayIssue(i) }))
          .filter(i => issueMatches(i.item, q.search, q.label, q.due, q.unassigned, today))
        items.forEach(i => remember(q.projectId, i.raw))
        const nextPage = rows.length === PAGE_SIZE && page < MAX_PAGE ? page + 1 : null
        if (items.length || !nextPage || scan === 4) return { items: items.map(i => i.item), nextPage }
      }
      return { items: [], nextPage: null }
    },
    async members(input, signal) {
      if (!strictRecord(input, ['projectId', 'search', 'page']) || !validText(input.search, 100) || !positiveInt(input.page) || input.page > MAX_PAGE) fail()
      requireProject(input.projectId)
      const rows = arr(await get(`projects/${input.projectId}/members/all?${params({ query: input.search.trim(), page: input.page, per_page: PAGE_SIZE })}`, signal))
      const items = rows.filter(p => positiveInt(p.id) && p.state === 'active' && Number(p.access_level) >= 10).map(person)
      if (!knownMembers.has(input.projectId)) knownMembers.set(input.projectId, new Set())
      for (const item of items) knownMembers.get(input.projectId).add(item.id)
      return { items, nextPage: rows.length === PAGE_SIZE && input.page < MAX_PAGE ? input.page+1 : null }
    },
    async detail(input, signal) {
      if (!strictRecord(input, ['projectId', 'iid', 'projectName']) || !positiveInt(input.projectId) || !positiveInt(input.iid)) fail()
      // The HTML panel can outlive the worker. Restore membership and the exact IID
      // within this request, including when the user clicks Retry on an old row.
      if (input.projectName !== undefined &&
          (projects.get(input.projectId) !== input.projectName || !knownIssues.has(key(input.projectId, input.iid)))) {
        await this.prepareStateChange(input, signal)
      }
      const { path } = target(input, ['projectName'])
      const r = issueResult(await get(path, signal), input.projectId, input.iid); remember(input.projectId, r)
      const description = typeof r.description === 'string' ? r.description : ''
      return { ...displayIssue(r), description: short(description, TEXT_LIMIT), descriptionTruncated: description.length > TEXT_LIMIT, labelsTruncated: Array.isArray(r.labels) && r.labels.length > 100, assigneesTruncated: people(r).length > 20, createdAt: short(r.created_at, 64) }
    },
    async notes(input, signal) {
      const { path } = target(input, ['page']); if (!positiveInt(input.page) || input.page > MAX_PAGE) fail()
      const rows = arr(await get(`${path}/notes?${params({ page: input.page, per_page: 20, sort: 'desc', order_by: 'created_at' })}`, signal))
      return { items: rows.filter(n => positiveInt(n.id)).map(n => ({ id: n.id, body: short(n.body, 4096), truncated: typeof n.body === 'string' && n.body.length > 4096, author: short(n.author?.name || n.author?.username, 100), createdAt: short(n.created_at, 64), system: n.system === true })), nextPage: rows.length === 20 && input.page < MAX_PAGE ? input.page+1 : null }
    },
    async prepareStateChange(input, signal) {
      // A panel can outlive an idle-reaped worker. Rebuild the read authorization,
      // not the write, using the selected project's exact identity and issue IID.
      if (!strictRecord(input, ['projectId','projectName','iid']) || !positiveInt(input.projectId) || !positiveInt(input.iid) || !validText(input.projectName, 512)) fail()
      const search = input.projectName.split('/').at(-1)
      if (!search || !validText(search, 100)) fail()
      let page = 1, found = false
      for (let scan = 0; scan < 20 && page; scan++) {
        const result = await this.projects({ search, page }, signal)
        if (result.items.some(p => p.id === input.projectId && p.name === input.projectName)) { found = true; break }
        page = result.nextPage
      }
      if (!found) inputError('Project is unavailable or you do not have permission.')
      const rows = arr(await get(`projects/${input.projectId}/issues?${params({ 'iids[]': input.iid, state: 'all', scope: 'all', per_page: 1 })}`, signal))
      const issue = rows.find(i => i.project_id === input.projectId && i.iid === input.iid && ['opened','closed'].includes(i.state))
      if (!issue) inputError('Issue is not in the loaded project. Refresh first.')
      remember(input.projectId, issue)
      return { iid: issue.iid, title: short(issue.title, 4096), state: issue.state }
    },
    async comment(input, signal) {
      const { path } = target(input, ['body']); if (!safeWriteText(input.body, TEXT_LIMIT, true)) inputError('Enter a nonblank comment without slash commands.')
      const r = await mutate(input.projectId, input.iid, 'POST', `${path}/notes`, { body: input.body }, signal)
      if (!positiveInt(r?.id)) inputError('GitLab returned an unexpected response.')
      return { ok: true }
    },
    async close(input, signal) {
      const { path, known } = target(input, ['confirmed']); if (input.confirmed !== true || known.state !== 'opened') inputError('Confirm an open issue before closing it.')
      const r = issueResult(await mutate(input.projectId, input.iid, 'PUT', path, { state_event: 'close' }, signal), input.projectId, input.iid)
      if (r.state !== 'closed') inputError('GitLab did not confirm the requested state.'); remember(input.projectId, r); return { ok: true }
    },
    async reopen(input, signal) {
      const { path, known } = target(input, ['confirmed']); if (input.confirmed !== true || known.state !== 'closed') inputError('Confirm a closed issue before reopening it.')
      const r = issueResult(await mutate(input.projectId, input.iid, 'PUT', path, { state_event: 'reopen' }, signal), input.projectId, input.iid)
      if (r.state !== 'opened') inputError('GitLab did not confirm the requested state.'); remember(input.projectId, r); return { ok: true }
    },
    async assign(input, signal) {
      const { path, known } = target(input, ['assigneeIds']); validateMembers(input.projectId, input.assigneeIds, known.assigneeIds)
      if (known.assigneeIds.length > 20) inputError('Too many current assignees; edit in GitLab.')
      if (sameIds(input.assigneeIds, known.assigneeIds)) return { ok: true, changed: false, exact: true }
      const r = issueResult(await mutate(input.projectId, input.iid, 'PUT', path, { assignee_ids: input.assigneeIds }, signal), input.projectId, input.iid)
      remember(input.projectId, r); return { ok: true, changed: true, exact: sameIds(input.assigneeIds, people(r).map(p => p.id)) }
    },
    async edit(input, signal) {
      const { path, known } = target(input, ['title', 'description']); validateContent(input.title, input.description)
      if (!known.editable) inputError('Existing title or description exceeds editor limits; edit in GitLab.')
      const r = issueResult(await mutate(input.projectId, input.iid, 'PUT', path, { title: input.title.trim(), description: input.description }, signal), input.projectId, input.iid)
      remember(input.projectId, r); return { ok: true }
    },
    async setLabels(input, signal) {
      if (!strictRecord(input, ['projectId', 'iid', 'projectName', 'labels', 'initialLabels'])) fail()
      if (input.projectName !== undefined || input.initialLabels !== undefined) {
        const { projectId, projectName, iid, initialLabels, labels } = input
        if (!validText(projectName, 512) || !projectName ||
            ![initialLabels, labels].every(list => Array.isArray(list) && list.length <= 100 &&
              new Set(list).size === list.length && list.every(name => validText(name, 255) && name))) fail()
        // A fresh read must not turn a stale selection into removal of someone else's labels.
        await this.detail({ projectId, projectName, iid }, signal)
        if (!knownLabels.has(projectId) && labels.some(name => !initialLabels.includes(name))) {
          await this.labels({ projectId }, signal)
        }
      }
      const { path, known } = target(input, ['labels', 'projectName', 'initialLabels'])
      if (input.initialLabels && !sameIds(known.labels, input.initialLabels)) {
        inputError('Labels changed in GitLab. Reopen the label editor before saving.')
      }
      validateLabels(input.projectId, input.labels, known.labels)
      if (known.labels.length > 100) inputError('Too many current labels; edit in GitLab.')
      const add = input.labels.filter(l => !known.labels.includes(l)), remove = known.labels.filter(l => !input.labels.includes(l))
      if ([...add, ...remove].some(l => !validText(l, 255) || !l || l.includes(','))) inputError('Labels containing commas or unsupported text must be edited in GitLab.')
      if (!add.length && !remove.length) return { ok: true, changed: false }
      const body = { ...(add.length ? { add_labels: add.join(',') } : {}), ...(remove.length ? { remove_labels: remove.join(',') } : {}) }
      const r = issueResult(await mutate(input.projectId, input.iid, 'PUT', path, body, signal), input.projectId, input.iid)
      remember(input.projectId, r); return { ok: true, changed: true }
    },
    async create(input, signal) {
      if (!strictRecord(input, ['projectId','title','description','labels','assigneeIds'])) fail(); requireProject(input.projectId)
      validateContent(input.title, input.description); validateLabels(input.projectId, input.labels); validateMembers(input.projectId, input.assigneeIds)
      if (input.labels.some(l => l.includes(','))) inputError('Labels containing commas must be edited in GitLab.')
      const body = { title: input.title.trim(), description: input.description, ...(input.labels.length ? { labels: input.labels.join(',') } : {}), ...(input.assigneeIds.length ? { assignee_ids: input.assigneeIds } : {}) }
      const r = issueResult(await mutate(input.projectId, 'new', 'POST', `projects/${input.projectId}/issues`, body, signal), input.projectId)
      return { ok: true, iid: r.iid, exact: sameIds(input.assigneeIds, people(r).map(p => p.id)) }
    }
  }
}
