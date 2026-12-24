import { safeWriteText, TEXT_LIMIT } from './model.mjs'

const element = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el }
const button = (text, fn, cls = '') => { const el = element('button', cls, text); el.type = 'button'; el.addEventListener('click', fn); return el }
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x))
const time = value => { const d = new Date(value); return Number.isNaN(d.valueOf()) ? '—' : d.toLocaleString() }
const names = { detail: 'Issue details', comment: 'Comment', assign: 'Assign', edit: 'Edit title & description', labels: 'Edit labels', close: 'Close issue', reopen: 'Reopen issue', create: 'New issue' }
const submitNames = { comment: 'Send comment', assign: 'Save assignees', edit: 'Save changes', labels: 'Save labels', close: 'Confirm close', reopen: 'Confirm reopen', create: 'Create issue' }
const successNames = { comment: 'Comment sent', assign: 'Assignees saved', edit: 'Issue updated', labels: 'Labels saved', close: 'Issue closed', reopen: 'Issue reopened', create: 'Issue created' }
const paths = {
  calendar:'M4 6h16v15H4zM8 3v6m8-6v6M4 11h16',
  milestone:'M5 21V4h9l1 3h5v9h-6l-1-3H5',
  menu:'M5 12h.01M12 12h.01M19 12h.01', detail:'M7 4h7l4 4v12H7zM14 4v5h5M10 13h5m-5 3h5',
  comment:'M4 5h16v12H9l-5 4z', assign:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m-7 8v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2',
  edit:'m5 16 10-10 3 3-10 10H5zM13 8l3 3', labels:'M4 4h8l8 8-8 8-8-8zM8 8h.01', close:'M5 12a7 7 0 1 0 14 0 7 7 0 0 0-14 0m4 0 2 2 4-4',
  reopen:'M4 12a8 8 0 1 1 3 6M4 12V6m0 6h6', create:'M12 5v14M5 12h14', clock:'M12 6v6l3 2M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0'
}
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('fill','none'); svg.setAttribute('stroke','currentColor'); svg.setAttribute('stroke-width',name==='menu'?'3.2':'1.65'); svg.setAttribute('stroke-linecap','round'); svg.setAttribute('stroke-linejoin','round'); svg.setAttribute('aria-hidden','true');
  const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[name]);svg.append(p);return svg
}

export function makeActions({ request, rerender, project, projectLabels, notify, refresh, errorMessage }) {
  let active = null, menu = null
  const base = e => ({ projectId: e.projectId, iid: e.issue.iid })
  const still = e => active === e
  function cancel() {
    if (active?.busy) return
    const iid = active?.issue?.iid
    const selector = iid ? `[aria-label="${active.focus || 'Actions'} for #${iid}"]` : '#new-issue'
    active = null; menu = null; rerender()
    document.querySelector(selector)?.focus()
  }
  async function loadMembers(e, search, page = 1) {
    if (e.membersLoading) return
    e.membersLoading = true; e.memberError = ''; e.memberSearch = search; rerender()
    try {
      const result = await request('members.list', { projectId: e.projectId, search, page })
      if (!still(e)) return
      result.items.forEach(p => e.people.set(p.id, p))
      e.memberRows = page === 1 ? result.items : [...new Map([...e.memberRows, ...result.items].map(p => [p.id,p])).values()]
      e.memberPage = result.nextPage
    } catch (err) { if (still(e)) e.memberError = errorMessage(err) }
    finally { if (still(e)) { e.membersLoading = false; rerender() } }
  }
  async function loadNotes(e, page = 1) {
    if (e.notesLoading) return
    e.notesLoading = true; e.notesError = ''; rerender()
    try { const r = await request('issue.notes', { ...base(e), page }); if (!still(e)) return; e.notes = page === 1 ? r.items : [...new Map([...e.notes, ...r.items].map(n => [n.id, n])).values()]; e.notesPage = r.nextPage }
    catch (err) { if (still(e)) e.notesError = errorMessage(err) }
    finally { if (still(e)) { e.notesLoading = false; rerender() } }
  }
  async function loadDetail(e) {
    e.loading = true; e.error = ''; rerender()
    try {
      const d = await request('issue.detail', { ...base(e), projectName: e.projectName }); if (!still(e)) return
      e.detail = d; e.title = d.title; e.description = d.description; e.labelIds = new Set(d.labels); e.initialLabels = [...d.labels]; e.memberIds = new Set((d.assigneeMembers || []).map(p => p.id)); e.initialMembers = [...e.memberIds]
      for (const m of d.assigneeMembers || []) e.people.set(m.id, m)
      if (e.mode === 'assign') void loadMembers(e, '')
      if (e.mode === 'detail') void loadNotes(e)
    } catch (err) { if (still(e)) e.error = errorMessage(err) }
    finally { if (still(e)) { e.loading = false; rerender() } }
  }
  function begin(mode, issue, focus) {
    if (active || !project()?.id) return
    const p = project(); menu = null; notify('',false)
    const e = active = { mode, issue, projectId:p.id, projectName:p.name, busy:false, error:'', body:'', title:'', description:'', labelIds:new Set(), initialLabels:[], memberIds:new Set(), initialMembers:[], people:new Map(), memberRows:[], memberPage:null, memberSearch:'', memberError:'', notes:[], notesPage:null, notesError:'' }
    e.focus = focus
    rerender()
    if (['detail','edit','assign','labels'].includes(mode)) void loadDetail(e)
    else if (mode === 'create') { void loadMembers(e, ''); queueMicrotask(() => document.querySelector('.action-editor .input-field input')?.focus()) }
    else if (mode === 'comment') queueMicrotask(() => document.querySelector('.action-editor textarea')?.focus())
    else queueMicrotask(() => document.querySelector('.action-editor .editor-buttons button')?.focus())
  }
  function valid(e) {
    if (e.busy || e.loading) return false
    if (e.mode === 'comment') return safeWriteText(e.body, TEXT_LIMIT, true)
    if (e.mode === 'create' || e.mode === 'edit') return (e.mode === 'create' ? e.memberIds.size <= 20 && e.labelIds.size <= 100 : Boolean(e.detail) && !e.detail.descriptionTruncated && e.detail.title.length <= 255 && (e.title !== e.detail.title || e.description !== e.detail.description)) && safeWriteText(e.title, 255, true) && !/[\r\n\t]/.test(e.title) && safeWriteText(e.description)
    if (e.mode === 'assign') return Boolean(e.detail) && !e.detail.assigneesTruncated && e.memberIds.size <= 20 && !same([...e.memberIds], e.initialMembers)
    if (e.mode === 'labels') return Boolean(e.detail) && !e.detail.labelsTruncated && e.labelIds.size <= 100 && !same([...e.labelIds], e.initialLabels)
    return ['close','reopen'].includes(e.mode)
  }
  async function submit(e) {
    if (!still(e) || !valid(e)) return
    const target = e.mode === 'create' ? { projectId: e.projectId } : base(e)
    const name = `issue.${e.mode}`
    const payload = e.mode === 'comment' ? { ...target, body: e.body }
      : e.mode === 'close' || e.mode === 'reopen' ? { ...target, confirmed: true }
      : e.mode === 'assign' ? { ...target, assigneeIds: [...e.memberIds] }
      : e.mode === 'labels' ? { ...target, projectName: e.projectName, initialLabels: e.initialLabels, labels: [...e.labelIds] }
      : { ...target, title:e.title, description:e.description, ...(e.mode==='create'?{labels:[...e.labelIds], assigneeIds:[...e.memberIds]}:{}) }
    e.busy = true; e.error = ''; rerender()
    try {
      if (e.mode === 'close' || e.mode === 'reopen') {
        const current = await request('issue.prepareStateChange', { ...target, projectName: e.projectName })
        if (!still(e)) return
        if (current.iid !== e.issue.iid || current.title !== e.issue.title) throw new Error('Issue changed since it was listed. Cancel and refresh before confirming.')
        const desired = e.mode === 'close' ? 'closed' : 'opened'
        if (current.state === desired) { active = null; menu = null; notify(`Issue already ${desired === 'closed' ? 'closed' : 'open'} · #${current.iid}`, false); rerender(); await refresh(); return }
        if (current.state !== e.issue.state) throw new Error('Issue changed since it was listed. Cancel and refresh before confirming.')
      }
      const result = await request(name, payload); if (!still(e)) return
      if (!result?.ok) throw new Error('GitLab returned an unexpected response.')
      const iid = e.issue?.iid ?? result.iid; active = null; menu = null
      notify(`${successNames[e.mode]} · #${iid}${result.exact === false ? ' — GitLab accepted a different assignee selection; check the refreshed issue.' : ''}`, false)
      rerender(); await refresh()
    } catch (err) { if (still(e)) { e.error = `${errorMessage(err)} Check GitLab before retrying if the result is uncertain.`; e.busy = false; rerender() } }
  }
  function selectedList(e, ids, labelFor, changed, cls = '') {
    const list = element('div', `selected-list ${cls}`)
    if (!ids.size) list.append(element('span','muted','None selected'))
    for (const id of ids) { const b = button(`${labelFor(id)} ×`, () => { ids.delete(id); changed(); rerender() }, 'selection-chip'); b.title = `Remove ${labelFor(id)}`; b.setAttribute('aria-label', b.title); b.disabled = e.busy; list.append(b) }
    return list
  }
  function memberPicker(e, changed) {
    const box = element('div','picker'); box.append(element('div','field-title','Assignees'), element('p','muted','Select project members. GitLab Free may keep only one; server permissions apply.'))
    box.append(selectedList(e,e.memberIds,id=>e.people.get(id)?.name || `User #${id}`,changed))
    const search = element('form','picker-search'), field = element('input'); field.type='search'; field.placeholder='Name or username…'; field.setAttribute('aria-label','Search project members'); field.maxLength=100; field.value=e.memberSearch; field.disabled=e.busy || e.membersLoading
    const find = button('Find', () => {}, 'small-button'); find.type='submit'; find.disabled=e.busy || e.membersLoading; search.append(field,find); search.addEventListener('submit', evt=>{evt.preventDefault(); void loadMembers(e,field.value.trim())}); box.append(search)
    if (e.memberError) box.append(element('p','action-error',e.memberError))
    if(e.membersLoading) box.append(element('p','muted','Loading members…'))
    const list = element('div','picker-list'); for(const p of e.memberRows){ const lab=element('label','picker-option'), check=element('input'); check.type='checkbox'; check.checked=e.memberIds.has(p.id); check.disabled=e.busy; check.addEventListener('change',()=>{if(check.checked)e.memberIds.add(p.id);else e.memberIds.delete(p.id);changed();rerender()}); const text=element('span','picker-member'); text.append(element('span','',p.name),element('span','muted',`@${p.username}`)); lab.append(check,text); list.append(lab) }
    if(!e.memberRows.length&&!e.membersLoading&&!e.memberError) list.append(element('p','muted','No matching members.'))
    box.append(list); if(e.memberPage){const next=button('More members',()=>void loadMembers(e,e.memberSearch,e.memberPage),'small-button');next.disabled=e.busy||e.membersLoading;box.append(next)}
    return box
  }
  function labelPicker(e,changed) {
    const box=element('div','picker');box.append(element('div','field-title','Labels'),selectedList(e,e.labelIds,id=>id,changed)); const search=element('input');search.type='search';search.placeholder='Find a label…';search.setAttribute('aria-label','Search project labels');search.value=e.labelSearch||'';search.disabled=e.busy
    const list=element('div','picker-list'); const available=()=>[...new Set([...projectLabels(),...e.initialLabels])].sort((a,b)=>a.localeCompare(b))
    function fill(){list.replaceChildren(); const all=available().filter(n=>n.toLowerCase().includes((e.labelSearch||'').toLowerCase())); for(const name of all.slice(0,100)){const lab=element('label','picker-option');const check=element('input');check.type='checkbox';check.checked=e.labelIds.has(name);check.disabled=e.busy||name.includes(',');check.addEventListener('change',()=>{if(check.checked)e.labelIds.add(name);else e.labelIds.delete(name);changed();rerender()});const text=element('span','',name);text.title=name;lab.append(check,text);list.append(lab)} if(!all.length)list.append(element('p','muted','No matching project labels.'));if(all.length>100)list.append(element('p','muted','Showing first 100; narrow the search.'))}
    search.addEventListener('input',()=>{e.labelSearch=search.value;fill()});box.append(search,list);fill();return box
  }
  function inputField(e, key, label, multiline, max, changed) {
    const holder=element('label','input-field'); holder.append(element('span','field-title',label));const field=element(multiline?'textarea':'input');field.maxLength=max;field.value=e[key];field.disabled=e.busy;if(multiline){field.rows=4;field.placeholder=key==='body'?'Write a comment…':'Add a description…'} else field.placeholder='Issue title';field.addEventListener('input',()=>{e[key]=field.value;changed()});holder.append(field);return holder
  }
  function detailView(e) {
    const d=e.detail, box=element('div','detail-content');box.append(element('div','detail-title',d.title),element('div','muted',`${d.state==='closed'?'Closed':'Open'} · Created ${time(d.createdAt)} · Updated ${time(d.updatedAt)}`),element('div','field-title','Description'),element('div','plain-text',d.description||'No description.'))
    if(d.descriptionTruncated)box.append(element('p','muted','Description truncated; open GitLab for the full text.'))
    box.append(element('div','field-title','Labels'),element('div','plain-text',d.labels.join(' · ')||'None'),element('div','field-title','Assignees'),element('div','plain-text',d.assignees.join(', ')||'Unassigned'),element('div','field-title','Planning'),element('div','muted',`Due: ${d.dueDate||'None'} · Milestone: ${d.milestone?.title||'None'}`),element('div','field-title','Comment history'))
    if(e.notesError)box.append(element('p','action-error',e.notesError),button('Retry comments',()=>void loadNotes(e),'small-button'))
    for(const n of e.notes){const item=element('div','note-item');item.append(element('div','muted',`${n.author||'Unknown'} · ${time(n.createdAt)}${n.system?' · Activity':''}`),element('div','plain-text',n.body));if(n.truncated)item.append(element('div','muted','Comment truncated.'));box.append(item)}
    if(e.notesLoading)box.append(element('p','muted','Loading comments…'));else if(!e.notes.length&&!e.notesError)box.append(element('p','muted','No comments yet.'))
    if(e.notesPage){const more=button('More comments',()=>void loadNotes(e,e.notesPage),'small-button');more.disabled=e.notesLoading;box.append(more)}
    return box
  }
  function editor(e) {
    const box=element('section','action-editor');box.setAttribute('aria-label',names[e.mode]);const heading=element('div','action-heading'), headingText=element('strong');headingText.append(icon(e.mode),element('span','',names[e.mode]));heading.append(headingText,button('×',cancel,'editor-close'));heading.lastChild.title='Cancel';heading.lastChild.setAttribute('aria-label','Cancel action');heading.lastChild.disabled=e.busy;box.append(heading)
    box.append(element('div','action-target', e.issue?`${e.projectName} · #${e.issue.iid}${e.mode==='detail'?'':` · ${e.issue.title}`}`:e.projectName))
    if(e.loading){box.append(element('p','muted','Loading issue…'));return box}
    if(e.error)box.append(element('p','action-error',e.error))
    if(['detail','edit','assign','labels'].includes(e.mode)&&!e.detail){box.append(button('Retry',()=>void loadDetail(e),'small-button'));return box}
    if(e.mode==='detail'){box.append(detailView(e));return box}
    const commands=element('div','editor-buttons'), save=button(submitNames[e.mode],()=>void submit(e),e.mode==='close'?'danger-button':'primary-button'), cancelBtn=button('Cancel',cancel,'small-button');cancelBtn.disabled=e.busy;save.disabled=!valid(e);save.textContent=e.busy?'Submitting…':submitNames[e.mode]
    const hint=element('p','muted');function changed(){save.disabled=!valid(e);hint.textContent= (e.mode==='comment'&&e.body.trim()&&!safeWriteText(e.body,TEXT_LIMIT,true)||['edit','create'].includes(e.mode)&&(!safeWriteText(e.description)||e.title.trim()&&!safeWriteText(e.title,255,true)))?'Slash commands and invalid text are not allowed.':'';hint.hidden=!hint.textContent}
    if(e.mode==='close'||e.mode==='reopen')box.append(element('p','confirm-copy',`Confirm ${e.mode==='close'?'closing':'reopening'} issue #${e.issue.iid} in ${e.projectName}. This changes its GitLab status.`))
    if(e.mode==='comment')box.append(inputField(e,'body','Comment text',true,TEXT_LIMIT,changed))
    if(e.mode==='edit'||e.mode==='create'){box.append(inputField(e,'title','Title',false,255,changed),inputField(e,'description','Description',true,TEXT_LIMIT,changed));if(e.detail?.descriptionTruncated||e.detail?.title.length>255)box.append(element('p','action-error','Existing content exceeds the safe editing limit. Edit in GitLab to preserve it.'))}
    if(e.mode==='assign'||e.mode==='create')box.append(memberPicker(e,changed))
    if(e.mode==='labels'||e.mode==='create')box.append(labelPicker(e,changed))
    if(e.detail?.assigneesTruncated&&e.mode==='assign'||e.detail?.labelsTruncated&&e.mode==='labels')box.append(element('p','action-error','Too many current values; edit in GitLab to preserve them.'))
    box.append(hint);changed();commands.append(cancelBtn,save);box.append(commands);return box
  }
  return {
    get active(){return active},
    clearMenu(){menu=null},
    beginNew(){begin('create',null)},
    quick(issue, mode) {
      const label = mode === 'detail' ? 'Details' : 'Comment'
      const b = button('', () => begin(mode, issue, label), 'quick-action')
      b.append(icon(mode))
      if (mode === 'comment' && issue.comments != null) b.append(element('span', '', issue.comments))
      b.title = `${label} for #${issue.iid}`
      b.setAttribute('aria-label', b.title)
      b.disabled = Boolean(active)
      return b
    },
    meta(issue){const b=button('',()=>{menu=menu===issue.iid?null:issue.iid;rerender();(menu?document.querySelector('.row-menu button'):document.querySelector(`[aria-label="Actions for #${issue.iid}"]`))?.focus()},'row-menu-button');b.append(icon('menu'));b.title=`Actions for #${issue.iid}`;b.setAttribute('aria-label',b.title);b.setAttribute('aria-expanded',String(menu===issue.iid));b.disabled=Boolean(active);return b},
    row(issue){ if(active?.issue?.iid===issue.iid&&active.projectId===project()?.id)return editor(active);if(menu!==issue.iid||active)return null;const box=element('div','row-menu');for(const mode of ['detail','comment','assign','edit','labels',issue.state==='opened'?'close':'reopen']){const b=button('',()=>begin(mode,issue),mode==='close'?'menu-danger':'');b.append(icon(mode),element('span','',mode==='detail'?'Details':mode==='edit'?'Edit details':mode==='labels'?'Labels':names[mode]));b.setAttribute('aria-label',names[mode]);b.title=names[mode];box.append(b)}return box },
    newEditor(){return active?.mode==='create'?editor(active):null}
  }
}
