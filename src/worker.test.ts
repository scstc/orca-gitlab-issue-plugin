import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { findGit, findGlab, glabEnvironment, glabInvocation, makeClient, issueQuery, projectQuery } from './gitlab.mjs'
import { activateWithClient, gitlabPath, workspaceHint } from './worker.mjs'
import { issueMatches, labelColors, safeIssueUrl, localDay, schedule, isNewerRelease, releaseVersion } from './model.mjs'
import { makeInstaller, makeUpdateChecker } from './updates.mjs'

const origin = 'http://223.112.233.194:8888'
const params = { projectId: 7, state: 'opened', mine: false, search: '', label: '', page: 1 }
const raw = { project_id: 7, iid: 12, title: 'Fix import', state: 'opened', updated_at: '2026-01-01T00:00:00Z', labels: ['bug, critical'], web_url: `${origin}/demo/test/-/issues/12`, assignees: [{ id: 5, name: 'Fixture Person', username: 'fixture' }] }

test('release comparison includes numeric build numbers and ignores older or equal versions', () => {
  assert.equal(releaseVersion('26.4.3+4'), '26.4.3.4')
  assert.ok(isNewerRelease('v26.4.3.10', '26.4.3+9'))
  assert.ok(isNewerRelease('26.4.4', '26.4.3+999'))
  assert.equal(isNewerRelease('26.4.3.4', '26.4.3+4'), false)
  assert.equal(isNewerRelease('26.4.3.9', '26.4.3.10'), false)
  assert.equal(isNewerRelease('v26.4.3', '26.4.3+0'), false)
  for (const tag of ['nightly', '26.4.3.5-rc1', '26.4.3.5/..', '26.4.3.5?url=x', 'v1.2', null]) {
    assert.equal(releaseVersion(tag), null)
    assert.equal(isNewerRelease(tag, '1.0.0'), false)
  }
})

test('update requests are anonymous, fixed to this repository, cached and manually refreshable', async () => {
  const calls: {url: string, options: RequestInit}[] = []
  const checker = makeUpdateChecker(async (url: any, options: RequestInit = {}) => {
    calls.push({ url, options })
    return Response.json({ tag_name: '26.4.3.10', draft: false, prerelease: false, html_url: 'https://other.invalid/', body: 'untrusted' })
  })
  const worker = await mountWorker({ default: orca => activateWithClient(orca, makeClient(), checker) })
  await assert.rejects(worker.request('updates.check', { manual: false, url: 'https://other.invalid/' }))
  await assert.rejects(worker.request('updates.check', { manual: 'true' }))
  assert.equal(calls.length, 0)
  const result = await worker.request('updates.check', { manual: false }) as {current: string, tag: string}
  assert.ok(releaseVersion(result.current))
  assert.deepEqual(result, { current: result.current, tag: '26.4.3.10', canInstall: false })
  assert.deepEqual(await worker.request('updates.check', { manual: false }), result)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.github.com/repos/scstc/orca-gitlab-issue-plugin/releases/latest')
  assert.equal(calls[0].options.redirect, 'error')
  assert.equal(calls[0].options.credentials, 'omit')
  assert.equal(calls[0].options.method, 'GET')
  assert.equal(calls[0].options.body, undefined)
  assert.deepEqual(calls[0].options.headers, { Accept: 'application/vnd.github+json', 'User-Agent': 'orca-gitlab-issue-plugin' })
  await worker.request('updates.check', { manual: true })
  assert.equal(calls.length, 2)
  await worker.deactivate()
})

test('concurrent panels share one lookup and each receives the complete result', async () => {
  let calls = 0
  const checker = makeUpdateChecker(async () => {
    calls++
    return Response.json({ tag_name: '26.4.3.10', draft: false, prerelease: false })
  })
  const [first, second] = await Promise.all([false, true].map(manual =>
    checker({ manual }, { signal: new AbortController().signal })))
  assert.equal(calls, 1)
  assert.equal(first.tag, '26.4.3.10')
  assert.deepEqual(second, first)
})

test('failed, rate-limited, draft, prerelease and malformed checks never offer an update', async () => {
  const release = { tag_name: '26.4.3.10', draft: false, prerelease: false }
  for (const response of [null, new Response('denied', {status: 403}), new Response('invalid JSON'),
    Response.json({ ...release, draft: true }), Response.json({ ...release, prerelease: true }),
    Response.json({ ...release, tag_name: 'https://other.invalid/' })]) {
    const checker = makeUpdateChecker(async () => {
      if (!response) throw new Error('network error with private diagnostics')
      return response
    })
    const result = await checker({ manual: false }, { signal: new AbortController().signal })
    assert.ok(result.current)
    assert.deepEqual(result, { current: result.current, tag: null, canInstall: false })
  }
})

const installKey = 'scstc.simple-gitlab-issues'
const installRoot = '/plugins/' + installKey + '/fixture-hash'
const repo = 'https://github.com/scstc/orca-gitlab-issue-plugin'
const listed = { pluginKey: installKey, version: '26.4.3+9', source: { kind:'git', url:repo, contentHash:'fixture-hash' } }
const installRequest = { confirmed:true, tag:'26.4.3.10' }
const verified = async () => ({ current:'26.4.3.9', tag:installRequest.tag })

test('an explicit upgrade only installs the rechecked release and blocks concurrent clicks', async () => {
  const calls: string[][] = []
  let checked = false
  const install = makeInstaller(async (input: {manual:boolean})=>{
    checked = input.manual
    return verified()
  }, async (args:string[])=>{
    calls.push(args)
    return args[0]==='list' ? {ok:true,result:{plugins:[listed]}} :
      {ok:true,result:{pluginKey:installKey,version:'26.4.3+10'}}
  },installRoot)
  const ctx = { signal:new AbortController().signal }
  for (const input of [null, {tag:installRequest.tag}, {...installRequest,confirmed:false},
    {...installRequest,tag:'26.4.3.10 --approve'}, {...installRequest,url:'https://other.invalid'}]) {
    await assert.rejects(install(input,ctx))
  }
  assert.equal(checked,false)
  const first = install(installRequest,ctx)
  assert.deepEqual(await install(installRequest,ctx),{status:'busy'})
  assert.deepEqual(await first,{status:'installed'})
  assert.ok(checked)
  assert.deepEqual(calls,[['list'],['install',repo+'/releases/tag/26.4.3.10']])
})

test('changed releases, local copies, mismatched Git sources and downgrades never trigger installation', async () => {
  const calls:string[][]=[]
  const ctx={signal:new AbortController().signal}
  const run=async(args:string[])=>{calls.push(args);return {ok:true,result:{plugins:[listed]}}}
  for(const tag of [null,'26.4.3.11','26.4.3.9','26.4.3.7']){
    const install=makeInstaller(async()=>({tag,current:'26.4.3.9'}),run,installRoot)
    const requested=tag==='26.4.3.11'||!tag?installRequest.tag:tag
    assert.deepEqual(await install({tag:requested,confirmed:true},ctx),{status:'recheck'})
  }
  assert.deepEqual(await makeInstaller(verified,run,'/plugins/local.simple-gitlab-issues/hash')(installRequest,ctx),{status:'source'})
  assert.equal(calls.length,0)
  for (const source of [{kind:'local-path'},{url:'https://other.invalid'},{contentHash:'other'}]) {
    const install=makeInstaller(verified,async(args:string[])=>{
      calls.push(args)
      return {ok:true,result:{plugins:[{...listed,source:{...listed.source,...source}}]}}
    },installRoot)
    assert.deepEqual(await install(installRequest,ctx),{status:'source'})
  }
  assert.deepEqual(calls,[['list'],['list'],['list']])
})

test('CLI permission prompts and unconfirmed updates never auto-approve or retry', async () => {
  for(const status of ['approval','unknown','failed']){
    const calls:string[][]=[]
    const install=makeInstaller(verified,async(args:string[])=>{
      calls.push(args)
      if(args[0]==='list')return {ok:true,result:{plugins:[listed]}}
      if(status==='unknown')throw new Error('private CLI output')
      return {ok:false,error:{code:status==='approval'?'approval_required':'network',data:{command:'--approve'}}}
    },installRoot)
    assert.deepEqual(await install(installRequest,{signal:new AbortController().signal}),{status})
    assert.deepEqual(calls,[['list'],['install',repo+'/releases/tag/26.4.3.10']])
  }
})

test('uses actual label color and chooses WCAG-readable black or white text; missing or malformed colors fall back', () => {
  assert.deepEqual(labelColors('#ffffff'), { background: '#ffffff', foreground: '#000000' })
  assert.deepEqual(labelColors('#2452b8'), { background: '#2452b8', foreground: '#ffffff' })
  for (const color of [null, 'red', 'url(https://bad.invalid)', '#abc']) assert.equal(labelColors(color), null)
  // Every sampled RGB color chooses foreground with contrast >= 4.5:1.
  for (let r = 0; r < 256; r += 17) for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 17) {
    const hex = '#' + [r,g,b].map(c => c.toString(16).padStart(2, '0')).join('')
    const [R,G,B] = [r,g,b].map(c => { const s = c/255; return s <= .04045 ? s/12.92 : ((s+.055)/1.055)**2.4 })
    const L = R*.2126 + G*.7152 + B*.0722
    assert.ok((labelColors(hex)?.foreground === '#000000' ? (L+.05)/.05 : 1.05/(L+.05)) >= 4.5)
  }
})

test('search matches title, IID and labels, and combines an exact label filter', () => {
  const item = { iid: 12, title: 'Fix Import', labels: ['bug, critical'] }
  for (const q of ['#12', '12', 'IMPORT', 'critical']) assert.ok(issueMatches(item, q, ''))
  assert.equal(issueMatches(item, '#1', ''), false)
  assert.equal(issueMatches(item, 'import', 'bug'), false)
  assert.ok(issueMatches(item, 'import', 'bug, critical'))
})

test('deadlines use local calendar days, including year rollover, and never flag closed issues as overdue', () => {
  const today = localDay(new Date(2026, 11, 30, 23, 59))
  assert.equal(today, Date.UTC(2026, 11, 30))
  for (const [dueDate, group] of [['2026-12-29','overdue'], ['2026-12-30','today'], ['2026-12-31','week'],
    ['2027-01-06','week'], ['2027-01-07','later'], ['2026-02-29','none'], ['','none']]) {
    assert.equal(schedule({ dueDate, state: 'opened' }, today), group)
  }
  assert.equal(schedule({ dueDate: '2026-12-29', state: 'closed' }, today), 'closed')
})

test('triage filters scan later pages with the same sort and expose only safe planning fields', async () => {
  const paths: string[] = []
  const c = makeClient(async (path: string) => {
    if (path.startsWith('projects?')) return [{ id: 7, path_with_namespace: 'demo/test' }]
    paths.push(path)
    if (path.includes('page=1&')) return Array(30).fill(raw)
    return [{ ...raw, assignees: [], due_date: '2000-01-02', milestone: { id: 4, title: 'Sprint 8', description: 'private' },
      user_notes_count: 5, task_completion_status: { count: 5, completed_count: 2 } }]
  })
  await c.projects({ search: '', page: 1 })
  const result = await c.issues({ ...params, due: 'overdue', unassigned: true, sort: 'oldest', search: 'SPRINT' })
  assert.equal(paths.length, 2)
  assert.ok(paths.every(path => path.endsWith('order_by=created_at&sort=asc')))
  assert.equal(result.items.length, 1)
  const item = result.items[0]
  assert.deepEqual(item.milestone, { id: 4, title: 'Sprint 8' })
  assert.deepEqual(item.tasks, { count: 5, done: 2 })
  assert.equal(item.comments, 5)
  assert.equal(item.dueDate, '2000-01-02')
  assert.equal(issueMatches(item, '#4', ''), false)
  assert.ok(issueMatches({ ...item, assigneeMembers: [{ username: 'tester' }] }, '@TEST', ''))
  for (const change of [{ sort: 'created_at&scope=all' }, { due: 'wrong' }, { unassigned: '1' },
    { unassigned: true, mine: true }, { due: 'today', state: 'closed' }]) assert.throws(() => issueQuery({ ...params, ...change }))
})

test('rejects arbitrary method, endpoint, host and malicious project/page inputs before any GET', async () => {
  for (const query of [{ ...params, projectId: '7/issues' }, { ...params, page: 0 }, { ...params, page: 10001 }, { ...params, state: 'all&scope=all' }, { ...params, method: 'POST' }, { ...params, label: 'bad\nlabel' }]) assert.throws(() => issueQuery(query))
  assert.throws(() => projectQuery({ search: 'test', page: 1, endpoint: 'https://bad.invalid' }))
  let calls = 0; const c = makeClient(async () => { calls++; return [] })
  await assert.rejects(c.issues(params)); await assert.rejects(c.labels({ projectId: 7 })); assert.equal(calls, 0)
  assert.equal(safeIssueUrl('https://bad.invalid/x/-/issues/12', 12), null)
  assert.equal(safeIssueUrl(`${origin}/demo/test/-/issues/13`, 12), null)
  assert.equal(safeIssueUrl(raw.web_url, 12), raw.web_url)
})

test('workspace discovery accepts company remotes only and preserves subgroup paths', () => {
  const hostname = new URL(origin).hostname
  for (const start of [origin+'/', 'git@'+hostname+':', 'ssh://git@'+hostname+':8889/']) {
    assert.equal(gitlabPath(start+'org/sub-group/repo.name.git/'), 'org/sub-group/repo.name')
    assert.equal(gitlabPath(start+'org/repo'), 'org/repo')
  }
  for (const url of ['https://github.com/org/repo.git', origin+'@other.invalid/org/repo', origin+'/repo',
    origin+'/org/../repo',origin+'/org/repo?x=1',origin+'/org/%2frepo',origin+'/org/repo\nextra']) {
    assert.equal(gitlabPath(url), null)
  }
  assert.equal(findGit({ProgramFiles:'C:\\Program Files'}, (p:string)=>p, 'win32'), 'C:\\Program Files\\Git\\cmd\\git.exe')
  assert.equal(findGit({}, (p:string)=>p==='/usr/bin/git'?p:null, 'darwin'), '/usr/bin/git')
})

test('the focused local origin selects the exact member project even on a later page', async () => {
  const host = { call: async (name: string) => name === 'workspace.readContext' ? {workspaceId:'current'} :
    {workspaces:[{id:'other',path:'/other'}, {id:'current',project:'custom-name',hostId:'local',path:'/nested/worktree'}]} }
  const paths: string[] = []
  const client = makeClient(async (endpoint: string) => {
    paths.push(endpoint)
    if (endpoint.includes('/labels?')) return []
    if (endpoint.includes('page=2&')) return [{id:82,path_with_namespace:'team/sub/demo'}]
    return Array.from({length:30},(_,i)=>({id:i+1,path_with_namespace:'other'+i+'/demo'}))
  })
  const signal = new AbortController().signal
  const directories: string[] = []
  const result = await workspaceHint(host,client,signal,async (path:string)=>{
    directories.push(path)
    return origin+'/team/sub/demo.git'
  })
  assert.deepEqual(directories,['/nested/worktree'])
  assert.deepEqual(result,{project:{id:82,name:'team/sub/demo'}})
  assert.equal(paths.length,2)
  assert.ok(paths.every(path=>path.startsWith('projects?membership=true') && path.includes('search=demo')))
  await client.labels({projectId:82},signal)
})

test('other hosts, non-company origins and inaccessible namespaces never select same-name projects', async () => {
  const row={id:'focused',project:'demo',path:'/local',hostId:'ssh:other'}
  const host={call:async(name:string)=>name==='workspace.readContext'?{workspaceId:'focused'}:{workspaces:[row]}}
  const signal=new AbortController().signal
  let reads=0, queries=0
  const client=makeClient(async()=>{queries++;return [{id:7,path_with_namespace:'other/demo'}]})
  const other=async()=>{reads++;return 'https://github.com/team/demo.git'}
  assert.deepEqual(await workspaceHint(host,client,signal,other),{name:''})
  assert.equal(reads,0)
  row.hostId='local'
  assert.deepEqual(await workspaceHint(host,client,signal,other),{name:''})
  assert.equal(queries,0)
  assert.deepEqual(await workspaceHint(host,client,signal,async()=>origin+'/team/demo.git'),{name:''})
  assert.equal(queries,1)
  assert.deepEqual(await workspaceHint(host,client,signal,async()=>null),{name:'demo'})
})

test('worker scans later pages for a label, forwards only display fields, and preserves GitLab state/scope', async () => {
  const paths: string[] = []
  const c = makeClient(async (endpoint: string) => {
    paths.push(endpoint)
    if (endpoint.startsWith('projects?')) return [{ id: 7, path_with_namespace: 'demo/test', secret: 'not forwarded' }]
    if (endpoint.includes('/labels?')) return [{ name: 'bug, critical', color: '#123456', description: 'not forwarded' }]
    if (endpoint.includes('page=1&')) return Array.from({ length: 30 }, (_, i) => ({ ...raw, iid: i + 100, labels: [] }))
    return [raw]
  })
  const host = mockHost({ capabilities: ['workspace:read'], results: { 'workspace.readContext': { workspaceId: 'ws', displayName: 'branch', branch: 'main', terminals: [] }, 'workspace.list': { workspaces: [{ id: 'ws', project: 'test', kind: 'worktree', name: 'branch', path: '/test', branch: 'main', hostId: 'local' }], truncated: false } } })
  const w = await mountWorker({ default: orca => activateWithClient(orca, c) }, { host })
  assert.deepEqual(await w.request('workspace.hint'), { name: 'test' })
  assert.deepEqual(await w.request('projects.list', { search: 'test', page: 1 }), { items: [{ id: 7, name: 'demo/test' }], nextPage: null })
  assert.deepEqual(await w.request('labels.list', { projectId: 7 }), { items: [{ name: 'bug, critical', color: '#123456' }], truncated: false })
  const result = await w.request('issues.list', { ...params, mine: true, search: 'critical', label: 'bug, critical' })
  assert.deepEqual(result, { items: [{ iid: 12, title: 'Fix import', state: 'opened', updatedAt: raw.updated_at, dueDate: '', milestone: null, tasks: null, comments: null, labels: raw.labels, assignees: ['Fixture Person'], assigneeMembers: [{ id: 5, name: 'Fixture Person', username: 'fixture' }], url: raw.web_url }], nextPage: null })
  assert.equal(paths.filter(p => p.includes('/issues?')).length, 2)
  assert.ok(paths.every(p => !p.includes('http:')))
  assert.ok(paths.at(-1)?.includes('scope=assigned_to_me'))
  assert.deepEqual(w.refusals, [])
  await w.deactivate()
})

test('failed GitLab read rejects instead of returning fabricated issues', async () => {
  const c = makeClient(async () => { throw new Error('GitLab login or project permission is missing.') })
  await assert.rejects(c.projects({ search: '', page: 1 }), /permission is missing/)
})

test('portable Windows resolver prioritizes conventional install locations and refuses relative or UNC paths', () => {
  const attempted: string[] = []
  const found = findGlab({ ProgramFiles: 'D:\\Apps', PATH: 'relative;\\\\server\\share;C:\\Tools' }, (path: string) => { attempted.push(path); return path === 'C:\\Tools\\glab.exe' ? path : null }, 'win32')
  assert.equal(found, 'C:\\Tools\\glab.exe'); assert.deepEqual(attempted, ['D:\\Apps\\glab\\glab.exe','C:\\Tools\\glab.exe'])
})

test('macOS GUI launches find Homebrew symlinks without the interactive shell PATH', () => {
  for (const prefix of ['/opt/homebrew', '/usr/local']) {
    const real = prefix + '/Cellar/glab/1.141.0/bin/glab'
    assert.equal(findGlab({ PATH: '/usr/bin:/bin' }, (file: string) =>
      file === prefix + '/bin/glab' ? real : null, 'darwin'), real)
  }
  assert.equal(findGlab({}, (file: string) => file === '/opt/local/bin/glab' ? file : null, 'darwin'), '/opt/local/bin/glab')
})

test('POSIX discovery supports spaces and user installs but refuses relative paths and unrelated symlink targets', () => {
  for (const platform of ['darwin', 'linux']) {
    const tried: string[] = []
    const env = { HOME: '/users/dev', PATH: '.:bin:://server/share:/bad\npath:/custom tools/bin' }
    const found = findGlab(env, (file: string) => {
      tried.push(file)
      return file === '/custom tools/bin/glab' ? file : '/usr/bin/other'
    }, platform)
    assert.equal(found, '/custom tools/bin/glab')
    assert.ok(tried.every(path => /^\/[^/]/.test(path) && !path.includes('\n') && path.endsWith('/glab')))
    assert.equal(findGlab(env, (file: string) => file === '/users/dev/.local/bin/glab' ? file : null, platform), '/users/dev/.local/bin/glab')
    assert.equal(findGlab(env, () => '../glab', platform), null)
  }
  assert.equal(findGlab({}, (file: string) => file === '/usr/bin/glab' ? file : null, 'linux'), '/usr/bin/glab')
})

test('glab receives the OS login context but no token, proxy, custom helper path or host override', () => {
  const source = { HOME: '/users/dev', USER: 'dev', TMPDIR: '/tmp', GITLAB_HOST: 'other.invalid',
    PATH: '/custom/bin', GITLAB_TOKEN: 'fixture', GLAB_TOKEN: 'fixture', HTTPS_PROXY: 'fixture',
    DEBUG: 'fixture', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/1000/bus', XDG_RUNTIME_DIR: '/run/user/1000' }
  const mac = glabEnvironment(source, 'darwin')
  assert.deepEqual(mac, { GITLAB_HOST: new URL(origin).host, GLAB_PROMPT_DISABLED: '1', NO_COLOR: '1',
    HOME: source.HOME, USER: source.USER, TMPDIR: source.TMPDIR, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' })
  assert.deepEqual(glabEnvironment(source, 'linux'), { ...mac,
    DBUS_SESSION_BUS_ADDRESS: source.DBUS_SESSION_BUS_ADDRESS, XDG_RUNTIME_DIR: source.XDG_RUNTIME_DIR })
})

test('glab JSON input is passed by stdin and never appears in process arguments', () => {
  const payload={body:'Chinese 中文\nQuoted "text"'}
  const call=glabInvocation('POST','projects/7/issues/12/notes',payload)
  assert.deepEqual(call.args,['api','--method','POST','projects/7/issues/12/notes','--input','-'])
  assert.equal(call.stdin,JSON.stringify(payload))
  assert.equal(glabInvocation('GET','projects',undefined).stdin,undefined)
})

test('authorized issue operations produce exactly their fixed endpoint, method and JSON body using only stub transport', async () => {
  let issue = { ...raw, labels: ['bug, critical','bug'], description: '<script>not executable</script>', created_at:'2026-01-01', due_date:null, milestone:null }
  const members = [{ id:6, name:'Fixture Member', username:'member', state:'active', access_level:30 },{ id:8,name:'Blocked',username:'blocked',state:'blocked',access_level:30 }]
  const writes: {method:string,path:string,body:Record<string,unknown>}[] = []
  const c = makeClient(async (path:string) => {
    if(path.startsWith('projects?')) return [{id:7,path_with_namespace:'demo/test'},{id:8,path_with_namespace:'demo/other'}]
    if(path.includes('/labels?')) return [{name:'bug',color:'#123456'},{name:'feature',color:'#654321'}]
    if(path.includes('/members/all?')) { assert.ok(path.includes('query=Fixture')); return members }
    if(path.includes('/notes?')) return [{id:3,body:'<script>not executable</script>',author:{name:'Fixture'},created_at:'2026-01-01'}]
    if(path.endsWith('/issues/12'))return issue
    if(path.includes('/issues?'))return [issue]
    throw new Error('Unexpected stub read')
  }, async (method:string,path:string,body:any) => {
    writes.push({method,path,body})
    if(path.endsWith('/notes'))return {id:17}
    if(method==='POST')return {...issue,iid:99,assignees:[members[0]]}
    if(body.state_event)issue={...issue,state:body.state_event==='close'?'closed':'opened'}
    if(body.assignee_ids)issue={...issue,assignees:body.assignee_ids.map((id:number)=>members.find(m=>m.id===id))}
    if(body.title)issue={...issue,title:body.title,description:body.description}
    if(body.add_labels||body.remove_labels)issue={...issue,labels:['bug, critical','feature']}
    return issue
  })
  const w=await mountWorker({default:orca=>activateWithClient(orca,c)})
  const target={projectId:7,iid:12}
  await w.request('projects.list',{search:'',page:1})
  await assert.rejects(w.request('issue.comment',{...target,body:'Hi'}))
  await w.request('issues.list',params); await w.request('labels.list',{projectId:7})
  const d=await w.request('issue.detail',target) as {description:string}; assert.equal(d.description,'<script>not executable</script>')
  const notes=await w.request('issue.notes',{...target,page:1}) as {items:{body:string}[]}; assert.equal(notes.items[0].body,'<script>not executable</script>')
  const m=await w.request('members.list',{projectId:7,search:'Fixture',page:1}) as {items:{id:number,name:string,username:string}[]}; assert.deepEqual(m.items,[{id:6,name:'Fixture Member',username:'member'}])
  for(const [method,payload] of [['issue.comment',{...target,body:'  \n'}],['issue.comment',{...target,body:'Comment\n /close'}],['issue.comment',{...target,body:'Comment',path:'anything'}],['issue.comment',{projectId:8,iid:12,body:'Hi'}],['issue.close',{...target,confirmed:false}],['issue.assign',{...target,assigneeIds:[8]}],['issue.assign',{...target,assigneeIds:[6,6]}],['issue.labels',{...target,labels:['invented']}],['issue.labels',{...target,labels:['bug']}],['issue.edit',{...target,title:'Title',description:'/assign @user'}],['issue.create',{projectId:7,title:'T',description:'',labels:[],assigneeIds:[8]}]]) await assert.rejects(w.request(method as string,payload as any))
  assert.equal(writes.length,0)
  await w.request('issue.comment',{...target,body:'Line one\nLine two "quoted"'})
  await w.request('issue.close',{...target,confirmed:true}); await assert.rejects(w.request('issue.close',{...target,confirmed:true})); await w.request('issue.reopen',{...target,confirmed:true})
  const noop=await w.request('issue.assign',{...target,assigneeIds:[5]}) as {changed:boolean}; assert.equal(noop.changed,false)
  await w.request('issue.assign',{...target,assigneeIds:[6]}); await w.request('issue.assign',{...target,assigneeIds:[]})
  await w.request('issue.edit',{...target,title:'Renamed',description:'New description'})
  await w.request('issue.labels',{...target,labels:['bug, critical','feature']})
  await w.request('issue.create',{projectId:7,title:'New',description:'Text',labels:['feature'],assigneeIds:[6]})
  assert.deepEqual(writes,[
    {method:'POST',path:'projects/7/issues/12/notes',body:{body:'Line one\nLine two "quoted"'}},
    {method:'PUT',path:'projects/7/issues/12',body:{state_event:'close'}},
    {method:'PUT',path:'projects/7/issues/12',body:{state_event:'reopen'}},
    {method:'PUT',path:'projects/7/issues/12',body:{assignee_ids:[6]}},
    {method:'PUT',path:'projects/7/issues/12',body:{assignee_ids:[]}},
    {method:'PUT',path:'projects/7/issues/12',body:{title:'Renamed',description:'New description'}},
    {method:'PUT',path:'projects/7/issues/12',body:{add_labels:'feature',remove_labels:'bug'}},
    {method:'POST',path:'projects/7/issues',body:{title:'New',description:'Text',labels:'feature',assignee_ids:[6]}}
  ]); await w.deactivate()
})

test('concurrent mutation is refused, a failed request is not retried, and the caller may manually retry', async () => {
  let attempts=0, reject!: (error:Error)=>void
  const c=makeClient(async (path:string)=>path.startsWith('projects?')?[{id:7,path_with_namespace:'demo/test'}]:[raw],async()=>{attempts++;if(attempts===1)return await new Promise((_,r)=>{reject=r});return {id:9}})
  await c.projects({search:'',page:1}); await c.issues(params)
  const first=c.comment({projectId:7,iid:12,body:'Draft'})
  await assert.rejects(c.comment({projectId:7,iid:12,body:'Draft'}),/already in progress/)
  reject(new Error('GitLab login or project permission is missing.')); await assert.rejects(first,/permission is missing/)
  assert.equal(attempts,1); await c.comment({projectId:7,iid:12,body:'Draft'}); assert.equal(attempts,2)
})

test('state-change preparation restores permissions after worker idle reap without writing or trusting an incorrect project', async () => {
  let current=raw, writes=0; const paths:string[]=[]
  const client=makeClient(async (path:string)=>{
    paths.push(path)
    if(path.startsWith('projects?'))return [{id:7,path_with_namespace:'demo/test'}]
    assert.ok(path.includes('iids%5B%5D=12'));return [current]
  },async()=>{writes++;current={...current,state:'closed'};return current})
  const input={projectId:7,iid:12,projectName:'demo/test'}
  // Fresh worker has no cached membership or IID. A mutation itself must fail closed.
  await assert.rejects(client.close({projectId:7,iid:12,confirmed:true})); assert.equal(writes,0)
  await assert.rejects(client.prepareStateChange({...input,projectId:8})); assert.equal(writes,0)
  await assert.rejects(client.prepareStateChange({...input,projectName:'other/test'})); assert.equal(writes,0)
  assert.deepEqual(await client.prepareStateChange(input),{iid:12,title:raw.title,state:'opened'}); assert.equal(writes,0)
  assert.deepEqual(await client.close({projectId:7,iid:12,confirmed:true}),{ok:true}); assert.equal(writes,1)
  assert.deepEqual(await client.prepareStateChange(input),{iid:12,title:raw.title,state:'closed'}); assert.equal(writes,1)
})

test('editing labels works after separate worker reaps before opening and saving, without trusting the panel or replaying a write', async () => {
  const ref = { projectId: 7, projectName: 'demo/test', iid: 12 }
  const save = { ...ref, initialLabels: ['bug'], labels: ['feature'] }
  const writes: unknown[] = []
  const reads: string[] = []
  let issue = { ...raw, labels: ['bug'] }
  const fresh = () => makeClient(async (path: string) => {
    reads.push(path)
    if (path.startsWith('projects?')) return [{ id: 7, path_with_namespace: 'demo/test' }]
    if (path.startsWith('projects/7/issues?') && path.includes('iids%5B%5D=12')) return [issue]
    if (path === 'projects/7/issues/12') return issue
    if (path.startsWith('projects/7/labels?')) return [{ name: 'feature' }, { name: 'bug' }]
    throw new Error('Unexpected GET')
  }, async (method: string, path: string, body: unknown) => {
    writes.push({ method, path, body })
    return { ...issue, labels: ['feature'] }
  })
  const first = fresh()
  await assert.rejects(first.detail({ projectId: 7, iid: 12 }), /Invalid filter/)
  await assert.rejects(first.detail({ ...ref, iid: '12' }))
  await assert.rejects(first.detail({ ...ref, endpoint: 'other' }))
  assert.equal(reads.length, 0)
  assert.deepEqual((await first.detail(ref)).labels, ['bug'])
  assert.equal(reads.length, 3)
  await first.detail(ref)
  assert.equal(reads.length, 4)
  await assert.rejects(first.detail({ ...ref, projectName: 'other/test' }), /permission/)
  assert.equal(writes.length, 0)
  const second = fresh()
  await second.setLabels(save)
  assert.deepEqual(writes, [{ method: 'PUT', path: 'projects/7/issues/12', body: { add_labels: 'feature', remove_labels: 'bug' } }])
  await assert.rejects(fresh().setLabels({ ...save, labels: ['invented'] }), /loaded project labels/)
  await assert.rejects(fresh().setLabels({ ...save, projectId: 8 }), /permission/)
  await assert.rejects(fresh().setLabels({ ...save, initialLabels: 'bug' }))
  issue = { ...issue, labels: ['bug', 'new from colleague'] }
  await assert.rejects(second.setLabels(save), /Labels changed/)
  issue = { ...issue, project_id: 8 }
  await assert.rejects(fresh().detail(ref), /not in the loaded project/)
  assert.equal(writes.length, 1)
})
