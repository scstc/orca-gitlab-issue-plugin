import { MAC_GLAB_MISSING, RELEASES_URL, isNewerRelease, releaseVersion, labelColors, localDay, schedule, safeIssueUrl } from './model.mjs'
import { makeActions, icon } from './actions.mjs'

const $ = id => document.getElementById(id)
const els = Object.fromEntries(['refresh','new-issue','new-editor','action-note','project-picker','project-toggle','project-search','project-popup','project-results','project','project-note','project-more','filter-toggle','filter-options','filter-count','active-filters','mine','unassigned','due','view','sort','issue-search-form','search','label','label-warning','count','status','issues','more','open-note'].map(id => [id, $(id)]))
const collapsed = new Set()
const periods = new Map([...Array.from(els.due.options).slice(1).map(o => [o.value, o.text]), ['closed', 'Closed']])
const state = { projects: [], selectedProject: null, get projectId() { return this.selectedProject?.id ?? null }, projectPage: null, projectSearch: '', labels: new Map(), projectLabels: new Set(), issues: [], next: null, issueState: 'opened', search: '', label: '', linkStatus: '', projectLoading: false, issueLoading: false, issueError: '', labelWarning: '' }
let projectRun = 0, issueRun = 0, labelRun = 0
let projectAbort, issueAbort, labelAbort
let workspaceId, workspacePending = false
const request = (name, input, signal) => orca.plugin.request(name, input, { signal, timeoutMs: 65000 })
const message = error => {
  const text = String(error?.message || '')
  if (text.includes(MAC_GLAB_MISSING)) return MAC_GLAB_MISSING
  const conflict = 'Labels changed in GitLab. Reopen the label editor before saving.'
  if (text.includes(conflict)) return conflict
  // Worker only emits sanitized errors, but host errors may carry details; allow known messages only.
  const match = text.match(/(?:GitLab (?:login or project permission is missing|request timed out or the network is unavailable|request failed\. Check your existing glab login and network|returned an unexpected response|did not confirm the requested state)|Project is unavailable or you do not have permission|glab was not found in a local installation or PATH|Invalid filter or project selection|Issue is not in the loaded project\. Refresh first|Issue changed since it was listed\. Cancel and refresh before confirming|Select only loaded project (?:members|labels)|Enter a nonblank comment without slash commands|Enter a valid title and description; slash commands are not allowed|Confirm an open issue before closing it|Confirm a closed issue before reopening it|An operation is already in progress for this issue|Labels containing commas(?: or unsupported text)? must be edited in GitLab|Too many current (?:labels|assignees); edit in GitLab|Existing title or description exceeds editor limits; edit in GitLab)\./i)
  return match?.[0] || 'Request failed. Check glab login, network and plugin permissions, then refresh.'
}
const actions = makeActions({ request, rerender: renderIssues, project: () => state.selectedProject, projectLabels: () => state.projectLabels, notify: (text, error) => { els['action-note'].textContent = text; els['action-note'].hidden = !text; els['action-note'].toggleAttribute('data-error', Boolean(error)) }, refresh: () => loadIssues(), errorMessage: message })
function node(tag, className, value) { const el = document.createElement(tag); if (className) el.className = className; if (value != null) el.textContent = value; return el }
function option(value, title) { const el = node('option', '', title); el.value = String(value); return el }
function disclosure(button, content, open) { button.setAttribute('aria-expanded', String(open)); content.hidden = !open }
function setupUpdates() {
  const toggle = $('version-toggle'), panel = $('version-panel'), check = $('check-updates')
  const status = $('update-status'), view = $('view-release'), link = $('release-url'), note = $('release-note')
  const install = $('install-update'), installNote = $('install-note')
  let nextCheck = 0, releaseUrl = RELEASES_URL, targetTag = null
  async function checkUpdates(manual) {
    if (check.disabled || (!manual && Date.now() < nextCheck)) return
    check.disabled = true; install.disabled = true; note.hidden = true
    status.textContent = 'Checking GitHub…'
    nextCheck = Date.now() + 5 * 60_000
    try {
      const result = await orca.plugin.request('updates.check', { manual }, { timeoutMs: 10000 })
      const current = releaseVersion(result.current)
      if (!current) throw new Error()
      $('installed-version').textContent = 'v' + current
      if (!toggle.hasAttribute('data-update')) $('version-label').textContent = 'v' + current
      const latest = releaseVersion(result.tag)
      if (!latest) throw new Error()
      nextCheck = Date.now() + 6 * 60 * 60_000
      const newer = isNewerRelease(result.tag, current)
      toggle.toggleAttribute('data-update', newer)
      toggle.title = newer ? `Plugin update available · ${latest}` : 'Plugin updates'
      $('version-label').textContent = newer ? 'Update available' : 'v' + current
      status.textContent = newer ? `Version ${latest} is available.` : 'No newer release on GitHub.'
      $('update-guide').hidden = !newer
      targetTag = newer && result.canInstall ? result.tag : null
      $('update-install').hidden = !targetTag
      install.textContent = 'Update to ' + latest
      installNote.hidden = !newer || Boolean(targetTag)
      if (!installNote.hidden) installNote.textContent = 'Local install. Use the release link to install the GitHub version.'
      releaseUrl = newer ? `${RELEASES_URL}/tag/${result.tag}` : RELEASES_URL
      link.value = newer ? releaseUrl : ''
      view.textContent = newer ? 'View release' : 'View releases'
    } catch {
      status.textContent = 'Could not check GitHub. Try again later.'
    } finally { check.disabled = false; install.disabled = false }
  }
  install.addEventListener('click', async e => {
    if (!e.isTrusted || !targetTag || check.disabled || install.disabled) return
    installNote.hidden = false
    if (actions.active) {
      installNote.textContent = 'Finish the current issue action before updating.'
      return
    }
    const tag = targetTag
    const sections = document.querySelectorAll('.header-actions, .controls, .results')
    sections.forEach(section => { section.inert = true })
    install.disabled = check.disabled = toggle.disabled = true
    installNote.textContent = 'Verifying the release and updating with Orca CLI…'
    let outcome
    try {
      const reply = await orca.plugin.request('updates.install', { tag, confirmed: true }, { timeoutMs: 65000 })
      outcome = reply.status
    } catch {
      // A successful replacement may stop this worker before it can send its reply.
      outcome = 'unknown'
    } finally {
      sections.forEach(section => { section.inert = false })
      install.disabled = check.disabled = toggle.disabled = false
    }
    const messages = {
      installed: 'Installed ' + releaseVersion(tag) + '. Reopen this panel if it has not reloaded.',
      cli: 'Cannot reach Orca CLI. Use the manual install link below.',
      source: 'The active GitHub installation could not be verified. Check Settings → Plugins.',
      approval: 'Orca needs your approval. Use the manual install link below and review permissions.',
      recheck: 'Could not verify this release. Check for updates again.',
      failed: 'Orca could not install the release. Try the manual install link below.',
      busy: 'An update is already running.',
      cancelled: 'Update cancelled before installation.',
      unknown: 'Update not confirmed. Check the installed version in Settings → Plugins before retrying.'
    }
    installNote.textContent = messages[outcome] || messages.unknown
    if (outcome === 'installed' || outcome === 'unknown') {
      $('update-install').hidden = true
      targetTag = null
    }
  })
  toggle.addEventListener('click', () => disclosure(toggle, panel, panel.hidden))
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !toggle.disabled) { disclosure(toggle, panel, false); toggle.focus() }
  })
  check.addEventListener('click', () => void checkUpdates(true))
  link.addEventListener('focus', () => link.select())
  link.addEventListener('click', () => link.select())
  view.addEventListener('click', async () => {
    note.hidden = true
    try {
      const result = await orca.shell.openExternal(releaseUrl)
      if (result.opened) return
      note.textContent = 'Opening was cancelled.'
    } catch { note.textContent = 'Unable to open GitHub in your browser.' }
    note.hidden = false
  })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void checkUpdates(false) })
  void checkUpdates(false)
}
const projectSearch = els['project-search'], projectPopup = els['project-popup']
let projectTimer, activeProject = -1
function projectNote(text, kind = 'normal') {
  els['project-results'].textContent = text
  const note = els['project-note']
  note.textContent = text; note.dataset.kind = kind
  note.hidden = !projectPopup.hidden || !text || kind === 'normal'
}
function highlightProject(index) {
  els.project.children[activeProject]?.removeAttribute('data-active')
  activeProject = index
  const row = els.project.children[index]
  if (!row) { projectSearch.removeAttribute('aria-activedescendant'); return }
  row.toggleAttribute('data-active', true)
  projectSearch.setAttribute('aria-activedescendant', row.id)
  row.scrollIntoView({ block: 'nearest' })
}
function renderProjects() {
  if (projectPopup.hidden) projectSearch.value = state.selectedProject?.name || ''
  projectSearch.title = state.selectedProject?.name || 'Search projects'
  highlightProject(-1)
  els.project.replaceChildren(...state.projects.map(p => {
    const row = node('div', '', p.name)
    row.id = 'project-' + p.id
    row.setAttribute('role', 'option')
    row.setAttribute('aria-selected', String(p.id === state.projectId))
    row.addEventListener('click', () => selectProject(p.id))
    return row
  }))
  els.project.setAttribute('aria-busy', String(state.projectLoading))
  $('project-clear').hidden = !state.projectId || Boolean(state.projectSearch) || state.projectLoading
  els['project-more'].hidden = !state.projectPage
  els['project-more'].disabled = state.projectLoading
}
function renderActiveFilters() {
  const holder = els['active-filters']; holder.replaceChildren()
  const values = []
  if (els.mine.checked) values.push({ label: 'Assigned to me', clear: () => { els.mine.checked = false; void loadIssues() } })
  if (els.unassigned.checked) values.push({ label: 'Unassigned', clear: () => { els.unassigned.checked = false; void loadIssues() } })
  if (els.due.value) values.push({ label: periods.get(els.due.value), clear: () => { els.due.value = ''; void loadIssues() } })
  if (state.label) values.push({ label: state.label, clear: () => { state.label = ''; renderLabels(); void loadIssues() } })
  for (const { label, clear } of values) {
    const chip = node('button', 'active-chip'); chip.type = 'button'; chip.title = `Remove filter: ${label}`; chip.setAttribute('aria-label', `Remove filter: ${label}`); chip.disabled = Boolean(actions.active)
    const text = node('span', '', label); const close = node('span', 'close', '×'); close.setAttribute('aria-hidden', 'true'); chip.append(text, close)
    chip.addEventListener('click', clear); holder.append(chip)
  }
  holder.hidden = !values.length
  if (values.length > 1) {
    const reset = node('button', 'clear-filters', 'Clear filters')
    reset.disabled = Boolean(actions.active)
    reset.addEventListener('click', () => {
      els.mine.checked = els.unassigned.checked = false
      els.due.value = state.label = ''
      renderLabels(); void loadIssues()
    })
    holder.append(reset)
  }
  els['filter-count'].hidden = !values.length; els['filter-count'].textContent = String(values.length)
  els['filter-toggle'].setAttribute('aria-label', values.length ? `Filters (${values.length} active)` : 'Filters')
}
function renderLabelWarning() {
  // If both requests failed for the same reason, show one error with both effects.
  const sharedError = state.issueError && state.labelWarning === `Label colors unavailable. ${state.issueError}`
  els['label-warning'].hidden = !state.labelWarning || Boolean(sharedError)
  els['label-warning'].textContent = state.labelWarning
  return sharedError
}
function renderLabels() {
  els.label.replaceChildren(option('', 'All labels'), ...Array.from(state.labels.keys()).sort((a,b) => a.localeCompare(b)).map(name => option(name, name)))
  els.label.value = state.label
  renderLabelWarning()
  renderActiveFilters()
}
function showStatus(text) { els.status.textContent = text; els.status.hidden = !text; els.status.toggleAttribute('data-error', Boolean(state.issueError)) }
function planning(issue, period) {
  const row = node('div', 'planning muted')
  if (issue.dueDate) {
    const due = node('span', 'deadline')
    const deadline = new Date(issue.dueDate)
    const date = deadline.toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC',
      ...(deadline.getUTCFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })
    const text = period === 'today' ? 'Due today' : period === 'overdue' ? `Overdue · ${date}` : date
    due.append(icon('calendar'), node('span', '', text))
    due.dataset.period = period; due.title = `Due ${issue.dueDate}`
    row.append(due)
  }
  if (issue.tasks) {
    const { done, count } = issue.tasks
    const tasks = node('span', 'tasks')
    const progress = node('progress')
    progress.max = count; progress.value = done
    tasks.title = `${done} of ${count} tasks complete`
    progress.setAttribute('aria-label', tasks.title)
    tasks.append(progress, node('span', '', `${done}/${count}`))
    row.append(tasks)
  }
  if (issue.milestone?.title && els.view.value !== 'milestone') {
    const milestone = node('span', 'milestone')
    milestone.title = issue.milestone.title
    milestone.append(icon('milestone'), node('span', '', milestone.title))
    row.append(milestone)
  }
  return row
}
function issueCard(issue, period) {
  const card = node('article', 'issue')
  const meta = node('div', 'issue-meta')
  meta.append(node('span', 'iid', `#${issue.iid}`), node('span', `state ${issue.state === 'closed' ? 'closed' : ''}`, issue.state === 'closed' ? 'Closed' : 'Open'),
    actions.quick(issue, 'detail'), actions.quick(issue, 'comment'), actions.meta(issue))
  card.append(meta)
  const url = safeIssueUrl(issue.url, issue.iid)
  const title = node(url ? 'button' : 'div', 'issue-title', issue.title || '(Untitled issue)')
  if (url) { title.type = 'button'; title.title = `${issue.title || '(Untitled issue)'} — Open in GitLab`; title.addEventListener('click', async () => {
    try { const r = await orca.shell.openExternal(url); els['open-note'].textContent = r.opened ? '' : 'Opening was cancelled.' } catch { els['open-note'].textContent = 'Unable to open the issue in your browser.' }
  }) } else { title.title = `${issue.title || '(Untitled issue)'} — No valid GitLab issue URL` }
  card.append(title)
  const labels = node('div', 'labels')
  if (!issue.labels.length) labels.append(node('span', 'no-label', 'No labels'))
  for (const name of issue.labels) {
    const chip = node('button', 'label'); chip.type = 'button'; chip.title = name; chip.setAttribute('aria-label', `Filter by ${name}`); chip.setAttribute('aria-pressed', String(state.label === name)); chip.append(node('span', 'label-text', name))
    const colors = labelColors(state.labels.get(name)); if (colors) { chip.dataset.colored = ''; chip.style.setProperty('--label-bg', colors.background) }
    chip.disabled = Boolean(actions.active); chip.addEventListener('click', () => { state.label = name; renderLabels(); void loadIssues() }); labels.append(chip)
  }
  card.append(labels)
  const plan = planning(issue, period)
  if (plan.childElementCount) card.append(plan)
  const bottom = node('div', 'issue-bottom muted'); const date = new Date(issue.updatedAt)
  const updated = node('span'); updated.append(icon('clock'),node('span','',Number.isNaN(date.valueOf()) ? 'Updated time unavailable' : `${date.toLocaleDateString([], { month: 'short', day: 'numeric', ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })} · ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`));
  if (!Number.isNaN(date.valueOf())) updated.title = date.toLocaleString(); bottom.append(updated)
  if (issue.assignees.length) { const assignee = node('span', 'assignee'); assignee.append(icon('assign'),node('span','assignee-text',issue.assignees.join(', '))); assignee.title = issue.assignees.join(', '); bottom.append(assignee) }
  else bottom.append(node('span', '', 'Unassigned'))
  card.append(bottom); const rowAction = actions.row(issue); if (rowAction) card.append(rowAction); return card
}
function issueRows() {
  const today = localDay()
  const view = els.view.value
  const cards = state.issues.map(issue => ({ issue, period: schedule(issue, today) }))
  if (view === 'list') return cards.map(({ issue, period }) => issueCard(issue, period))
  const groups = new Map()
  for (const item of cards) {
    const key = view === 'schedule' ? item.period : item.issue.milestone?.id ?? null
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  const keys = view === 'schedule' ? [...periods.keys()].filter(key => groups.has(key)) : [...groups.keys()]
  return keys.map(key => {
    const items = groups.get(key)
    const label = view === 'schedule' ? periods.get(key) : items[0].issue.milestone?.title || 'No milestone'
    const group = node('section', 'issue-group')
    const toggle = node('button', 'group-toggle')
    toggle.type = 'button'; toggle.disabled = Boolean(actions.active)
    toggle.append(node('span', 'group-name', label), node('span', 'group-count', items.length))
    toggle.title = `${label} · ${items.length} loaded`
    if (view === 'schedule') toggle.dataset.period = key
    const rows = node('div')
    rows.append(...items.map(({ issue, period }) => issueCard(issue, period)))
    function expand(open) {
      disclosure(toggle, rows, open)
      if (open) collapsed.delete(key); else collapsed.add(key)
    }
    expand(!collapsed.has(key) || items.some(({ issue }) => actions.active?.issue?.iid === issue.iid))
    toggle.addEventListener('click', () => expand(rows.hidden))
    group.append(toggle, rows)
    return group
  })
}
function renderIssues() {
  els.count.textContent = state.issueLoading && !state.issues.length ? 'Loading…' : `${state.issues.length} loaded`
  renderActiveFilters()
  els.issues.replaceChildren(...issueRows())
  const newEditor = actions.newEditor(); els['new-editor'].replaceChildren(...(newEditor ? [newEditor] : [])); els['new-editor'].hidden = !newEditor
  els.more.hidden = !state.next
  els.more.disabled = state.issueLoading || Boolean(actions.active)
  els.more.textContent = state.issueLoading ? 'Loading…' : state.next && !state.issues.length ? 'Continue searching' : 'Load more'
  const sharedError = renderLabelWarning()
  showStatus(state.issueError ? `${state.issueError}${sharedError ? ' Label colors unavailable.' : ''}` : (state.issueLoading ? 'Loading issues…' : !state.projectId ? 'Choose a GitLab project to view issues.' : !state.issues.length ? state.next ? 'No matching issues in the pages scanned so far. Continue searching.' : 'No issues match these filters.' : ''))
  updateControls()
}
function updateControls() {
  const locked = Boolean(actions.active)
  if (workspacePending && !locked) {
    workspacePending = false
    queueMicrotask(followWorkspace)
  }
  els.refresh.disabled = state.projectLoading || state.issueLoading || locked
  els['new-issue'].disabled = !state.projectId || state.projectLoading || state.issueLoading || locked
  for (const control of document.querySelectorAll('.controls button,.controls input,.controls select')) control.disabled = locked
  els.sort.disabled = els.view.disabled = locked
  els.due.disabled = locked || state.issueState === 'closed'
  els['project-more'].disabled = state.projectLoading || locked
}
async function loadProjects(search, page = 1, hint = '') {
  const run = ++projectRun; projectAbort?.abort(); projectAbort = new AbortController()
  if (page === 1) { state.projects = []; state.projectPage = null }
  state.projectLoading = true; projectNote('Loading projects…', 'loading'); renderProjects(); renderIssues()
  try {
    const result = await request('projects.list', { search, page }, projectAbort.signal); if (run !== projectRun) return
    state.projectSearch = search; state.projectPage = result.nextPage
    state.projects = [...new Map([...state.projects, ...result.items].map(p => [p.id, p])).values()]
    state.selectedProject = state.projects.find(p => p.id === state.projectId) || state.selectedProject
    const exact = hint && result.items.filter(p => p.name.toLowerCase() === hint.toLowerCase() || p.name.split('/').at(-1).toLowerCase() === hint.toLowerCase())
    if (!state.projectId && exact?.length === 1 && !result.nextPage) { projectNote('Workspace match · verify project', 'match'); void chooseProject(exact[0].id) }
    else { projectNote(state.projects.length ? `${state.projects.length} project${state.projects.length === 1 ? '' : 's'} found` : 'No matching projects.', state.projects.length ? 'normal' : 'empty') }
    if (hint && !state.projectId && !result.items.length) return await loadProjects('')
  } catch (e) { if (run === projectRun) projectNote(message(e), 'error') }
  finally { if (run === projectRun) { state.projectLoading = false; renderProjects(); renderIssues() } }
}
async function loadLabels() {
  const run = ++labelRun; labelAbort?.abort(); labelAbort = new AbortController()
  state.labelWarning = ''; state.projectLabels.clear(); state.labels = new Map(state.issues.flatMap(i => i.labels.map(l => [l, null]))); if (state.label) state.labels.set(state.label, null); renderLabels()
  if (!state.projectId) return
  try { const r = await request('labels.list', { projectId: state.projectId }, labelAbort.signal); if (run !== labelRun) return
    for (const label of r.items) { state.labels.set(label.name, label.color); state.projectLabels.add(label.name) }
    if (r.truncated) state.labelWarning = 'Label list limit reached; remaining labels use default color.'
  } catch (e) { if (run === labelRun) state.labelWarning = `Label colors unavailable. ${message(e)}` }
  finally { if (run === labelRun) { renderLabels(); renderIssues() } }
}
async function chooseProject(id) {
  if (id !== state.projectId) { state.selectedProject = state.projects.find(p => p.id === id) || null; state.labels.clear(); state.projectLabels.clear(); state.label = ''; state.issues = []; state.next = null; els['action-note'].hidden = true }
  renderProjects(); renderLabels(); await Promise.all([loadLabels(), loadIssues()])
}
async function loadIssues(append = false) {
  const page = append ? state.next : 1; if (!page) return
  const run = ++issueRun; issueAbort?.abort(); issueAbort = new AbortController()
  state.issueError = ''; if (!append) { state.issues = []; state.next = null; actions.clearMenu(); collapsed.clear() }
  state.issueLoading = Boolean(state.projectId); renderIssues()
  if (!state.projectId) return
  try {
    const result = await request('issues.list', { projectId: state.projectId, state: state.issueState, mine: els.mine.checked,
      unassigned: els.unassigned.checked, due: els.due.value, sort: els.sort.value, search: state.search, label: state.label, page }, issueAbort.signal)
    if (run !== issueRun) return
    state.issues = [...new Map([...state.issues, ...result.items].map(i => [i.iid, i])).values()]; state.next = result.nextPage
    for (const i of result.items) for (const l of i.labels) if (!state.labels.has(l)) state.labels.set(l, null)
    renderLabels()
  } catch (e) { if (run === issueRun) state.issueError = message(e) }
  finally { if (run === issueRun) { state.issueLoading = false; renderIssues() } }
}
function openProjects(typing = false) {
  if (!projectPopup.hidden || actions.active) return
  disclosure(projectSearch, projectPopup, true)
  els['project-note'].hidden = true
  projectPopup.scrollTop = 0
  if (typing) return
  projectSearch.value = ''
  projectSearch.focus()
  if (state.projectSearch || !state.projects.length) void loadProjects('')
  else projectNote(`${state.projects.length} project${state.projects.length === 1 ? '' : 's'} found`)
}
function closeProjects() {
  if (projectPopup.hidden) return
  clearTimeout(projectTimer)
  ++projectRun; projectAbort?.abort()
  state.projectLoading = false
  disclosure(projectSearch, projectPopup, false)
  projectNote('')
  renderProjects()
  updateControls()
}
function selectProject(id) {
  if (state.projectLoading || actions.active) return
  closeProjects()
  void chooseProject(id)
  projectSearch.focus()
  projectSearch.select()
}
function searchProjects() {
  clearTimeout(projectTimer)
  void loadProjects(projectSearch.value.trim())
}
function scheduleProjectSearch(e) {
  openProjects(true)
  clearTimeout(projectTimer)
  ++projectRun; projectAbort?.abort()
  state.projectLoading = true
  state.projects = []; state.projectPage = null
  projectNote('Searching projects…', 'loading')
  renderProjects()
  if (e.isComposing) return
  if (projectSearch.value.trim()) projectTimer = setTimeout(searchProjects, 300)
  else searchProjects()
}
projectSearch.addEventListener('focus', () => projectSearch.select())
projectSearch.addEventListener('click', () => openProjects())
projectSearch.addEventListener('input', scheduleProjectSearch)
projectSearch.addEventListener('compositionend', scheduleProjectSearch)
projectSearch.addEventListener('keydown', e => {
  if (e.isComposing) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); openProjects()
    const n = state.projects.length
    if (n) highlightProject(e.key === 'ArrowDown' ? (activeProject + 1) % n : activeProject <= 0 ? n - 1 : activeProject - 1)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    if (projectPopup.hidden) openProjects()
    else if (activeProject >= 0) selectProject(state.projects[activeProject].id)
    else searchProjects()
  }
})
$('project-clear').addEventListener('click', () => selectProject(null))
els['project-picker'].addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.isComposing) return
  e.preventDefault()
  projectSearch.focus()
  closeProjects()
  projectSearch.select()
})
els['project-toggle'].addEventListener('click', () => projectPopup.hidden ? openProjects() : closeProjects())
els['project-picker'].addEventListener('focusout', e => {
  if (!els['project-picker'].contains(e.relatedTarget)) closeProjects()
})
projectPopup.addEventListener('mousedown', e => e.preventDefault())
document.addEventListener('pointerdown', e => {
  if (!els['project-picker'].contains(e.target)) closeProjects()
})
els['filter-toggle'].addEventListener('click', () => disclosure(els['filter-toggle'], els['filter-options'], els['filter-options'].hidden))
els['filter-options'].addEventListener('keydown', e => { if (e.key === 'Escape') { disclosure(els['filter-toggle'], els['filter-options'], false); els['filter-toggle'].focus() } })
els['project-more'].addEventListener('click', () => {
  projectSearch.focus()
  void loadProjects(state.projectSearch, state.projectPage)
})
els.refresh.addEventListener('click', async () => { await loadProjects(''); await chooseProject(state.projectId) })
els['new-issue'].addEventListener('click', () => actions.beginNew())
document.querySelectorAll('[data-state]').forEach(btn => btn.addEventListener('click', () => {
  state.issueState = btn.dataset.state
  if (state.issueState === 'closed') els.due.value = ''
  document.querySelectorAll('[data-state]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)))
  void loadIssues()
}))
els.mine.addEventListener('change', () => { if (els.mine.checked) els.unassigned.checked = false; void loadIssues() })
els.unassigned.addEventListener('change', () => { if (els.unassigned.checked) els.mine.checked = false; void loadIssues() })
els.due.addEventListener('change', () => void loadIssues())
els.sort.addEventListener('change', () => void loadIssues())
els.view.addEventListener('change', () => { collapsed.clear(); actions.clearMenu(); renderIssues() })
els['issue-search-form'].addEventListener('submit', e => { e.preventDefault(); state.search = els.search.value.trim(); void loadIssues() })
els.search.addEventListener('search', () => { if (!els.search.value) { state.search = ''; void loadIssues() } })
els.label.addEventListener('change', () => { state.label = els.label.value; void loadIssues() })
els.more.addEventListener('click', () => void loadIssues(true))
setupUpdates()
renderIssues()
async function followWorkspace() {
  if (actions.active) {
    workspacePending = true
    projectNote('Workspace changed · finish the current action to switch projects.')
    return
  }
  closeProjects()
  const run = ++projectRun
  projectAbort?.abort()
  projectAbort = new AbortController()
  state.projects = []; state.projectSearch = ''; state.projectPage = null
  state.projectLoading = true
  projectNote('Matching workspace…', 'loading')
  void chooseProject(null)
  const hint = await request('workspace.hint', undefined, projectAbort.signal).catch(() => null)
  // Typing in the picker or moving to another workspace supersedes this lookup.
  if (run !== projectRun) return
  if (!hint?.project) return loadProjects(hint?.name || '', 1, hint?.name)
  state.projectLoading = false
  state.projects = [hint.project]
  state.projectSearch = hint.project.name.split('/').at(-1)
  projectNote('Matched GitLab remote', 'match')
  await chooseProject(hint.project.id)
}

// Orca replays the current context on subscription, including terminal-only changes.
orca.on?.('workspace.changed', ({ context }) => {
  const id = context?.workspaceId ?? null
  const initial = workspaceId === undefined
  if (id === workspaceId) return
  workspaceId = id
  if (!initial) void followWorkspace()
})
void followWorkspace()
