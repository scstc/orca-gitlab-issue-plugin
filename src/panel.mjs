import { labelColors, safeIssueUrl } from './model.mjs'
import { makeActions, icon } from './actions.mjs'

const $ = id => document.getElementById(id)
const els = Object.fromEntries(['refresh','new-issue','new-editor','action-note','project-toggle','project-find','project-form','project-search','project','project-note','project-more','filter-toggle','filter-options','filter-count','active-filters','mine','issue-search-form','search','label','label-warning','count','status','issues','more','open-note'].map(id => [id, $(id)]))
const state = { projects: [], projectId: null, projectPage: null, projectSearch: '', labels: new Map(), projectLabels: new Set(), issues: [], next: null, issueState: 'opened', search: '', label: '', linkStatus: '', projectLoading: false, issueLoading: false, issueError: '', labelWarning: '' }
let projectRun = 0, issueRun = 0, labelRun = 0
let projectAbort, issueAbort, labelAbort
const request = (name, input, signal) => orca.plugin.request(name, input, { signal, timeoutMs: 65000 })
const message = error => {
  const text = String(error?.message || '')
  // Worker only emits sanitized errors, but host errors may carry details; allow known messages only.
  const match = text.match(/(?:GitLab (?:login or project permission is missing|request timed out or the network is unavailable|request failed\. Check your existing glab login and network|returned an unexpected response|did not confirm the requested state)|Project is unavailable or you do not have permission|glab was not found in a local installation or PATH|Invalid filter or project selection|Issue is not in the loaded project\. Refresh first|Issue changed since it was listed\. Cancel and refresh before confirming|Select only loaded project (?:members|labels)|Enter a nonblank comment without slash commands|Enter a valid title and description; slash commands are not allowed|Confirm an open issue before closing it|Confirm a closed issue before reopening it|An operation is already in progress for this issue|Labels containing commas(?: or unsupported text)? must be edited in GitLab|Too many current (?:labels|assignees); edit in GitLab|Existing title or description exceeds editor limits; edit in GitLab)\./i)
  return match?.[0] || 'Request failed. Check glab login, network and plugin permissions, then refresh.'
}
const actions = makeActions({ request, rerender: renderIssues, project: () => state.projects.find(p => p.id === state.projectId), projectLabels: () => state.projectLabels, notify: (text, error) => { els['action-note'].textContent = text; els['action-note'].hidden = !text; els['action-note'].toggleAttribute('data-error', Boolean(error)) }, refresh: () => loadIssues(), errorMessage: message })
function node(tag, className, value) { const el = document.createElement(tag); if (className) el.className = className; if (value != null) el.textContent = value; return el }
function option(value, title) { const el = node('option', '', title); el.value = String(value); return el }
function disclosure(button, content, open) { button.setAttribute('aria-expanded', String(open)); content.hidden = !open }
function renderProjectNote() {
  const note = els['project-note']; note.hidden = !note.textContent || (note.dataset.kind === 'normal' && els['project-find'].hidden)
}
function projectNote(text, kind = 'normal') {
  const note = els['project-note']; note.textContent = text; note.dataset.kind = kind; renderProjectNote()
}
function renderProjects() {
  const selected = state.projectId
  els.project.replaceChildren(option('', 'Choose a project'), ...state.projects.map(p => option(p.id, p.name)))
  els.project.value = selected == null ? '' : String(selected)
  els.project.disabled = state.projectLoading || Boolean(actions.active)
  els.project.title = state.projects.find(p => p.id === selected)?.name || 'Choose a project'
  els['project-more'].hidden = !state.projectPage
  els['project-more'].disabled = state.projectLoading
}
function renderActiveFilters() {
  const holder = els['active-filters']; holder.replaceChildren()
  const values = []
  if (els.mine.checked) values.push({ label: 'Assigned to me', clear: () => { els.mine.checked = false; void loadIssues() } })
  if (state.label) values.push({ label: state.label, clear: () => { state.label = ''; renderLabels(); void loadIssues() } })
  for (const { label, clear } of values) {
    const chip = node('button', 'active-chip'); chip.type = 'button'; chip.title = `Remove filter: ${label}`; chip.setAttribute('aria-label', `Remove filter: ${label}`); chip.disabled = Boolean(actions.active)
    const text = node('span', '', label); const close = node('span', 'close', '×'); close.setAttribute('aria-hidden', 'true'); chip.append(text, close)
    chip.addEventListener('click', clear); holder.append(chip)
  }
  holder.hidden = !values.length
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
function issueCard(issue) {
  const card = node('article', 'issue')
  const meta = node('div', 'issue-meta'); meta.append(node('span', 'iid', `#${issue.iid}`), node('span', `state ${issue.state === 'closed' ? 'closed' : ''}`, issue.state === 'closed' ? 'Closed' : 'Open'), actions.meta(issue)); card.append(meta)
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
  const bottom = node('div', 'issue-bottom muted'); const date = new Date(issue.updatedAt)
  const updated = node('span'); updated.append(icon('clock'),node('span','',Number.isNaN(date.valueOf()) ? 'Updated time unavailable' : `${date.toLocaleDateString([], { month: 'short', day: 'numeric', ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })} · ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`));
  if (!Number.isNaN(date.valueOf())) updated.title = date.toLocaleString(); bottom.append(updated)
  if (issue.assignees.length) { const assignee = node('span', 'assignee'); assignee.append(icon('assign'),node('span','assignee-text',issue.assignees.join(', '))); assignee.title = issue.assignees.join(', '); bottom.append(assignee) }
  card.append(bottom); const rowAction = actions.row(issue); if (rowAction) card.append(rowAction); return card
}
function renderIssues() {
  els.count.textContent = state.issueLoading && !state.issues.length ? 'Loading…' : `${state.issues.length} shown`
  renderActiveFilters()
  els.issues.replaceChildren(...state.issues.map(issueCard))
  const newEditor = actions.newEditor(); els['new-editor'].replaceChildren(...(newEditor ? [newEditor] : [])); els['new-editor'].hidden = !newEditor
  els.more.hidden = !state.next
  els.more.disabled = state.issueLoading || Boolean(actions.active)
  els.more.textContent = state.issueLoading ? 'Loading…' : state.next && !state.issues.length ? 'Continue searching' : 'Load more'
  const sharedError = renderLabelWarning()
  showStatus(state.issueError ? `${state.issueError}${sharedError ? ' Label colors unavailable.' : ''}` : (state.issueLoading ? 'Loading issues…' : !state.projectId ? 'Choose a GitLab project to view issues.' : !state.issues.length ? state.next ? 'No matching issues in the pages scanned so far. Continue searching.' : 'No issues match these filters.' : ''))
  const locked = Boolean(actions.active)
  els.refresh.disabled = state.projectLoading || state.issueLoading || locked
  els['new-issue'].disabled = !state.projectId || state.projectLoading || state.issueLoading || locked
  els.project.disabled = state.projectLoading || locked
  for (const control of document.querySelectorAll('.controls button,.controls input,.controls select')) if (control !== els.project && control !== els['project-more']) control.disabled = locked
  els['project-more'].disabled = state.projectLoading || locked
}
async function loadProjects(search, page = 1, hint = '') {
  const run = ++projectRun; projectAbort?.abort(); projectAbort = new AbortController()
  state.projectLoading = true; projectNote('Loading projects…', 'loading'); renderProjects(); renderIssues()
  try {
    const result = await request('projects.list', { search, page }, projectAbort.signal); if (run !== projectRun) return
    state.projectSearch = search; state.projectPage = result.nextPage
    const old = page === 1 ? state.projects.filter(p => p.id === state.projectId) : state.projects
    state.projects = [...new Map([...old, ...result.items].map(p => [p.id, p])).values()]
    const exact = hint && result.items.filter(p => p.name.toLowerCase() === hint.toLowerCase() || p.name.split('/').at(-1).toLowerCase() === hint.toLowerCase())
    if (!state.projectId && exact?.length === 1 && !result.nextPage) { projectNote('Workspace match · verify project', 'match'); void chooseProject(exact[0].id) }
    else { projectNote(result.items.length ? `${state.projects.length} project${state.projects.length === 1 ? '' : 's'} found` : 'No matching projects.', result.items.length ? 'normal' : 'empty') }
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
  if (id !== state.projectId) { state.projectId = id; state.labels.clear(); state.projectLabels.clear(); state.label = ''; state.issues = []; state.next = null; els['action-note'].hidden = true }
  renderProjects(); renderLabels(); await Promise.all([loadLabels(), loadIssues()])
}
async function loadIssues(append = false) {
  const page = append ? state.next : 1; if (!page) return
  const run = ++issueRun; issueAbort?.abort(); issueAbort = new AbortController()
  state.issueError = ''; if (!append) { state.issues = []; state.next = null; actions.clearMenu() }
  state.issueLoading = Boolean(state.projectId); renderIssues()
  if (!state.projectId) return
  try {
    const result = await request('issues.list', { projectId: state.projectId, state: state.issueState, mine: els.mine.checked, search: state.search, label: state.label, page }, issueAbort.signal)
    if (run !== issueRun) return
    state.issues = [...new Map([...state.issues, ...result.items].map(i => [i.iid, i])).values()]; state.next = result.nextPage
    for (const i of result.items) for (const l of i.labels) if (!state.labels.has(l)) state.labels.set(l, null)
    renderLabels()
  } catch (e) { if (run === issueRun) state.issueError = message(e) }
  finally { if (run === issueRun) { state.issueLoading = false; renderIssues() } }
}
els['project-form'].addEventListener('submit', e => { e.preventDefault(); void loadProjects(els['project-search'].value.trim()) })
els['project-toggle'].addEventListener('click', () => { const open = els['project-find'].hidden; disclosure(els['project-toggle'], els['project-find'], open); renderProjectNote(); if (open) els['project-search'].focus() })
els['project-find'].addEventListener('keydown', e => { if (e.key === 'Escape') { disclosure(els['project-toggle'], els['project-find'], false); renderProjectNote(); els['project-toggle'].focus() } })
els['filter-toggle'].addEventListener('click', () => disclosure(els['filter-toggle'], els['filter-options'], els['filter-options'].hidden))
els['filter-options'].addEventListener('keydown', e => { if (e.key === 'Escape') { disclosure(els['filter-toggle'], els['filter-options'], false); els['filter-toggle'].focus() } })
els['project-more'].addEventListener('click', () => void loadProjects(state.projectSearch, state.projectPage))
els.project.addEventListener('change', () => { disclosure(els['project-toggle'], els['project-find'], false); if (els['project-note'].dataset.kind === 'match') projectNote('', 'normal'); renderProjectNote(); void chooseProject(Number(els.project.value) || null) })
els.refresh.addEventListener('click', async () => { const selected = state.projects.find(p => p.id === state.projectId); await loadProjects(selected?.name.split('/').at(-1) || state.projectSearch); await chooseProject(state.projectId) })
els['new-issue'].addEventListener('click', () => actions.beginNew())
document.querySelectorAll('[data-state]').forEach(btn => btn.addEventListener('click', () => { state.issueState = btn.dataset.state; document.querySelectorAll('[data-state]').forEach(b => b.setAttribute('aria-pressed', String(b === btn))); void loadIssues() }))
els.mine.addEventListener('change', () => void loadIssues())
els['issue-search-form'].addEventListener('submit', e => { e.preventDefault(); state.search = els.search.value.trim(); void loadIssues() })
els.search.addEventListener('search', () => { if (!els.search.value) { state.search = ''; void loadIssues() } })
els.label.addEventListener('change', () => { state.label = els.label.value; void loadIssues() })
els.more.addEventListener('click', () => void loadIssues(true))
renderIssues()
try { const hint = await request('workspace.hint', undefined); await loadProjects(hint.name || '', 1, hint.name) } catch { await loadProjects('') }
