"""Isolated Chromium QA of the HTML frame. Uses synthetic worker responses, never GitLab."""
from pathlib import Path
import json
import mimetypes
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
VERSION = json.loads((ROOT / 'orca-plugin.json').read_text(encoding='utf-8'))['version'].replace('+', '.')
OUT = ROOT / '.orca' / 'shots'
OUT.mkdir(parents=True, exist_ok=True)

FIXTURE = r"""
const theme = '%THEME%';
window.latestTag = '%VERSION%';
const tokens = theme === 'dark' ? {background:'#17191e',foreground:'#e7e8eb',border:'#3d414c',card:'#1d2027',secondary:'#272b34',muted:'#282d37','muted-foreground':'#aaaebb',primary:'#91a7ff','primary-foreground':'#182138'} : {background:'#f9fafc',foreground:'#182234',border:'#d1d7e1',card:'#ffffff',secondary:'#eef1f6',muted:'#e8edf4','muted-foreground':'#596579',primary:'#315bc8','primary-foreground':'#ffffff'};
const members=[{id:5,name:'Test reviewer',username:'reviewer'},{id:6,name:'Test engineer',username:'engineer'},{id:7,name:'Test planner',username:'planner'}];
const issue = (iid,title,labels,state='opened',assignees=[]) => ({iid,title,labels,state,assignees,assigneeMembers:members.filter(m=>assignees.includes(m.name)),description:'Fixture description\n<script>window.executed=true</script>',createdAt:'2026-11-20T08:00:00Z',dueDate:'2026-12-01',milestone:{id:1,title:'Fixture milestone'},updatedAt:'2026-11-24T08:00:00Z',url:'http://223.112.233.194:8888/demo/example/-/issues/'+iid});
const long = 'platform::cross-team-integration-with-an-extremely-long-label-name-for-narrow-panels';
const rows = [issue(28,'Add resilient retry behavior for the background synchronization job', ['bug', 'priority::high', long, 'missing metadata'], 'opened', ['Test reviewer']),issue(13,'Improve accessibility of the project selector', ['enhancement', 'priority::high']),issue(9,'Document the read-only integration and verification plan', [], 'closed')];
const now=new Date()
const yesterday=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()-1));
Object.assign(rows[0], {dueDate:yesterday.toISOString().slice(0,10), comments:4, tasks:{count:5,done:3}, milestone:{id:1,title:'Release 2.4'}});
rows[1].dueDate=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())).toISOString().slice(0,10);
Object.assign(rows[1], {comments:0, milestone:null});
rows[2].milestone=rows[0].milestone;
window.calls = []; window.links = []; window.writes=[]; window.fail = false; window.labelFail = false; window.longTitle = false; window.writeFail=false; window.memberFail=false; window.workerReaped=false; window.changedTitle=false;
window.orca = {plugin:{request:async(name,input)=>{
  window.calls.push({name,input});
  if(name==='updates.check') {
    if(window.delayUpdate) await new Promise(resolve=>{window.finishUpdate=resolve});
    if(window.updateFail) throw Error('private network diagnostics');
    return {current:'%VERSION%',tag:window.latestTag,canInstall:!window.localInstall};
  }
  if(name==='updates.install') {
    if(window.delayInstall)await new Promise(resolve=>{window.finishInstall=resolve});
    if(window.installError)throw Error('private CLI diagnostics');
    return {status:window.installStatus};
  }
  if(name==='workspace.hint') {
    if(window.workspaceId==='slow')return new Promise(resolve=>{window.finishHint=()=>resolve({project:{id:51,name:'old/demo'}})});
    if(window.workspaceId==='remote')return {project:{id:8,name:'team/sub/example'}};
    if(window.workspaceId==='outside')return {name:''};
    return {name:window.noMatch?'':'example'};
  }
  if(name==='projects.list') {
    if(window.noMatch) return {items:Array.from({length:30},(_,i)=>({id:i+1,name:'demo/'+(i===1?'long-project-name-for-checking-narrow-sidebars':'project-'+(i+1))})),nextPage:2};
    if(window.missingGlab) throw Error('GitLab CLI not found on macOS. Install it with brew install glab or check the executable path, then restart Orca. sensitive detail');
    if(input.search==='slow') return new Promise(resolve=>{window.finishSlow=()=>resolve({items:[{id:10,name:'demo/slow'}],nextPage:null})});
    if(input.search==='absent') return {items:[],nextPage:null};
    if(input.search==='another') return input.page===1?{items:[{id:8,name:'demo/another'}],nextPage:2}:{items:[{id:9,name:'demo/another-next'}],nextPage:null};
    return {items:[{id:7,name:'demo/example'}],nextPage:null};
  }
  if(name==='labels.list') { if(window.labelFail) throw Error('GitLab login or project permission is missing.'); return {items:[{name:'bug',color:'#b91c1c'},{name:'priority::high',color:'#fbbf24'},{name:long,color:'#2354b8'},{name:'enhancement',color:'#16a34a'}],truncated:false}; }
  if(name==='members.list'){if(window.memberFail)throw Error('GitLab login or project permission is missing.'); const result=members.filter(m=>[m.name,m.username].some(x=>x.toLowerCase().includes(input.search.toLowerCase())));return {items:input.page===1?result.slice(0,2):result.slice(2),nextPage:input.page===1&&result.length>2?2:null};}
  if(name==='issue.detail'){
    if(window.detailFail)throw Error('GitLab request timed out or the network is unavailable.');
    if(window.workerReaped && input.projectName!=='demo/example')throw Error('Invalid filter or project selection.');
    window.workerReaped=false;
    return rows.find(i=>i.iid===input.iid);
  }
  if(name==='issue.prepareStateChange'){window.workerReaped=false;const row=rows.find(i=>i.iid===input.iid);return {iid:row.iid,title:window.changedTitle?'Changed remotely':row.title,state:row.state};}
  if(name==='issue.notes')return {items:[{id:input.page,body:input.page===1?'Fixture comment <img src=x onerror=window.executed=true>':'Second comment',author:'Fixture user',createdAt:'2026-11-24T08:00:00Z'}],nextPage:input.page===1?2:null};
  if(['issue.comment','issue.close','issue.reopen','issue.assign','issue.labels','issue.edit','issue.create'].includes(name)){
    if(name==='issue.labels' && input.projectName==='demo/example' && Array.isArray(input.initialLabels)){
      if(window.labelConflict)throw Error('Labels changed in GitLab. Reopen the label editor before saving.');
      window.workerReaped=false;
    }
    if(window.workerReaped)throw Error('Invalid filter or project selection.');
    window.writes.push({name,input}); await new Promise(r=>setTimeout(r,250)); if(window.writeFail)throw Error('GitLab login or project permission is missing.');
    const row=rows.find(i=>i.iid===input.iid);
    if(name==='issue.close'||name==='issue.reopen')row.state=name==='issue.close'?'closed':'opened';
    if(name==='issue.assign'){row.assigneeMembers=members.filter(m=>input.assigneeIds.includes(m.id));row.assignees=row.assigneeMembers.map(m=>m.name);}
    if(name==='issue.labels')row.labels=input.labels;
    if(name==='issue.edit'){row.title=input.title;row.description=input.description;}
    if(name==='issue.create'){rows.unshift(issue(99,input.title,input.labels,'opened',members.filter(m=>input.assigneeIds.includes(m.id)).map(m=>m.name)));return {ok:true,iid:99,exact:true};}
    return {ok:true,exact:true};
  }
  if(name==='issues.list') {
    if(window.fail) throw Error('GitLab login or project permission is missing.');
    const source=window.longTitle?rows.map(i=>i.iid===28?{...i,title:i.title+' — '+('extended cross-team developer workflow with multiple independent synchronization dependencies and validation requirements '.repeat(3))}:i):rows;
    let list=source.filter(i=>(input.state==='all'||i.state===input.state)&&(!input.mine||i.assignees.length)&&(!input.label||i.labels.includes(input.label))&&(!input.search||[i.title,'#'+i.iid,...i.labels,...i.assignees,i.milestone?.title||''].some(v=>v.toLowerCase().includes(input.search.toLowerCase()))));
    if(input.unassigned) list=list.filter(i=>!i.assignees.length);
    if(input.due) list=list.filter(i=>i.state==='opened' && (input.due==='today'?i.iid===13:i.iid===28));
    if(input.sort==='oldest')list.reverse();
    return {items:input.page===1?list.slice(0,2):list.slice(2),nextPage:input.page===1&&list.length>2?2:null};
  }
  throw Error('Unexpected fixture request');
}},shell:{openExternal:async url=>{window.links.push(url);return {opened:!window.cancelOpen}}}};
window.orca.on=(name,callback)=>{
  if(name!=='workspace.changed')return;
  window.switchWorkspace=id=>{window.workspaceId=id;callback({context:{workspaceId:id}})};
  window.switchWorkspace(window.startWorkspace||'initial');
};
document.addEventListener('DOMContentLoaded',()=>{document.documentElement.classList.add(theme);for (const [key,val] of Object.entries(tokens)) document.documentElement.style.setProperty('--orca-'+key,val);document.querySelector('footer').textContent='TEST FIXTURE · Synthetic data / theme tokens';});
"""


def route_asset(route):
    name = route.request.url.split('/')[-1]
    if name not in {'panel.html', 'panel.css', 'panel.mjs', 'model.mjs', 'actions.mjs'}:
        return route.abort()
    path = ROOT / 'src' / name
    route.fulfill(status=200, body=path.read_bytes(), content_type=mimetypes.guess_type(path)[0] or 'text/javascript')


def exercise_workspace(browser):
    page=browser.new_page(viewport={'width':320,'height':760}, color_scheme='dark')
    page.route('http://fixture.local/**',route_asset)
    page.add_init_script("window.startWorkspace='remote';"+FIXTURE.replace('%VERSION%',VERSION).replace('%THEME%','dark'))
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto('http://fixture.local/panel.html')
    field=page.locator('#project-search')
    expect(field).to_have_value('team/sub/example')
    expect(page.locator('#project-note')).to_have_text('Matched GitLab remote')
    expect(page.locator('.issue')).to_have_count(2)
    assert page.evaluate('calls.filter(c=>c.name==="issues.list").at(-1).input.projectId')==8
    page.screenshot(path=str(OUT / f'{VERSION}-fixture-workspace.png'))
    page.evaluate('switchWorkspace("remote")')
    assert page.evaluate('calls.filter(c=>c.name==="workspace.hint").length')==1
    page.evaluate('switchWorkspace("slow");switchWorkspace("initial")')
    expect(field).to_have_value('demo/example')
    page.evaluate('finishHint()')
    expect(field).to_have_value('demo/example')
    page.get_by_role('button',name='New issue',exact=True).click()
    draft=page.locator('.action-editor').get_by_role('textbox',name='Title',exact=True)
    draft.fill('Unsaved local draft')
    page.evaluate('switchWorkspace("remote")')
    expect(field).to_have_value('demo/example')
    expect(draft).to_have_value('Unsaved local draft')
    page.get_by_role('button',name='Cancel action').click()
    expect(field).to_have_value('team/sub/example')
    page.evaluate('switchWorkspace("outside")')
    expect(field).to_have_value('')
    expect(page.locator('.issue')).to_have_count(0)
    page.evaluate('switchWorkspace("slow")')
    field.fill('another')
    page.locator('#project-8').click()
    page.evaluate('finishHint();switchWorkspace("slow")')
    expect(field).to_have_value('demo/another')
    assert page.evaluate('writes.length')==0
    assert not errors,errors
    page.close()
    print('PASS: remote selection, workspace changes, stale responses, manual selection and draft retention')


def exercise_project_menu(browser, theme, width):
    page = browser.new_page(viewport={'width':width, 'height':720}, color_scheme=theme)
    page.route('http://fixture.local/**', route_asset)
    page.add_init_script('window.noMatch=true;'+FIXTURE.replace('%VERSION%',VERSION).replace('%THEME%',theme))
    page.goto('http://fixture.local/panel.html')
    field = page.get_by_role('combobox',name='Search projects')
    rows = page.locator('#project [role=option]')
    expect(rows).to_have_count(30)
    expect(field).to_have_value('')
    field.click()
    expect(field).to_have_attribute('aria-expanded','true')
    expect(rows.first).to_be_visible()
    rows.first.hover()
    assert rows.nth(1).evaluate('e=>e.getBoundingClientRect().right<=innerWidth && e.scrollWidth<=e.clientWidth+1')
    page.screenshot(path=str(OUT / f'{VERSION}-fixture-projects-{theme}-{width}.png'))
    # An opaque panel must keep a readable text and background pair in both themes.
    popup = page.locator('#project-popup')
    assert popup.evaluate("""e=>{
        const s=getComputedStyle(e),root=getComputedStyle(document.documentElement)
        return s.color===root.color && s.backgroundColor===root.backgroundColor && s.color!==s.backgroundColor
    }""")
    field.press('Escape')
    expect(popup).to_be_hidden()
    expect(field).to_have_value('')
    page.locator('#project-toggle').click()
    rows.nth(6).click()
    expect(field).to_have_value('demo/project-7')
    expect(popup).to_be_hidden()
    expect(page.locator('.issue')).to_have_count(2)
    field.click()
    expect(page.locator('#project-7')).to_have_attribute('aria-selected','true')
    page.locator('#project-clear').click()
    expect(field).to_have_value('')
    expect(page.locator('.issue')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print(f'PASS: {theme} {width}px, project dropdown, 30 projects, Escape and selection')
    page.close()


def exercise_updates(page, theme, width):
    toggle = page.locator('#version-toggle')
    check = page.locator('#check-updates')
    install = page.locator('#install-update')
    status = page.locator('#update-status')
    link = page.locator('#release-url')
    expect(page.locator('#version-panel')).to_be_hidden()
    expect(page.locator('#version-label')).to_have_text('v' + VERSION)
    assert page.evaluate('calls.filter(c=>c.name==="updates.check").map(c=>c.input)') == [{'manual': False}]
    toggle.click()
    expect(status).to_have_text('No newer release on GitHub.')
    expect(install).to_be_hidden()
    expect(link).to_be_hidden()
    newer = 'v' + VERSION.rsplit('.', 1)[0] + '.' + str(int(VERSION.split('.')[-1]) + 10)
    page.evaluate('tag=>{window.latestTag=tag;window.delayUpdate=true}', newer)
    check.click()
    expect(check).to_be_disabled()
    assert page.evaluate('calls.at(-1)') == {'name':'updates.check','input':{'manual':True}}
    expect(page.locator('.issue')).to_have_count(2)
    page.evaluate('window.delayUpdate=false;window.finishUpdate()')
    expect(toggle).to_have_attribute('data-update','')
    expect(status).to_have_text(f'Version {newer[1:]} is available.')
    url = 'https://github.com/scstc/orca-gitlab-issue-plugin/releases/tag/' + newer
    expect(link).to_have_value(url)
    expect(install).to_have_text('Update to '+newer[1:])
    assert page.evaluate('!calls.some(c=>c.name==="updates.install")')
    assert page.evaluate('links.length===0 && document.documentElement.scrollWidth<=innerWidth')
    page.screenshot(path=str(OUT / f'{VERSION}-fixture-updates-{theme}-{width}.png'),full_page=True)
    page.locator('#new-issue').click()
    install.click()
    expect(page.locator('#install-note')).to_contain_text('Finish the current issue action')
    assert page.evaluate('!calls.some(c=>c.name==="updates.install")')
    page.get_by_role('button',name='Cancel action').click()
    page.evaluate('window.delayInstall=true;window.installStatus="approval"')
    install.click()
    expect(install).to_be_disabled()
    expect(check).to_be_disabled()
    assert page.evaluate('calls.filter(c=>c.name==="updates.install").map(c=>c.input)')==[{'tag':newer,'confirmed':True}]
    page.evaluate('window.delayInstall=false;window.finishInstall()')
    expect(page.locator('#install-note')).to_contain_text('Orca needs your approval')
    expect(install).to_be_enabled()
    page.evaluate('window.installError=true')
    install.click()
    expect(page.locator('#install-note')).to_contain_text('Update not confirmed')
    expect(page.locator('#install-note')).not_to_contain_text('private')
    expect(install).to_be_hidden()
    page.evaluate('window.installError=false;window.localInstall=true')
    check.click()
    expect(install).to_be_hidden()
    expect(page.locator('#install-note')).to_contain_text('Local install')
    page.evaluate('window.localInstall=false;window.installStatus="installed"')
    check.click()
    install.click()
    expect(page.locator('#install-note')).to_contain_text('Installed '+newer[1:])
    expect(install).to_be_hidden()
    link.click()
    assert link.evaluate('el=>el.selectionStart===0 && el.selectionEnd===el.value.length')
    page.evaluate('window.cancelOpen=true')
    page.locator('#view-release').click()
    assert page.evaluate('links') == [url]
    expect(page.locator('#release-note')).to_have_text('Opening was cancelled.')
    page.evaluate('window.cancelOpen=false;window.updateFail=true')
    check.click()
    expect(status).to_have_text('Could not check GitHub. Try again later.')
    expect(toggle).to_have_attribute('data-update','')
    page.evaluate('window.updateFail=false;window.latestTag="1.0.0"')
    check.click()
    expect(toggle).not_to_have_attribute('data-update','')
    expect(link).to_be_hidden()
    check.press('Escape')
    expect(toggle).to_be_focused()
    expect(page.locator('#version-panel')).to_be_hidden()


def exercise_planning(page, theme, width):
    view, sort = page.locator('#view'), page.locator('#sort')
    expect(page.locator('.tasks progress')).to_have_attribute('value','3')
    expect(page.locator('.deadline').first).to_contain_text('Overdue')
    expect(page.locator('.deadline').last).to_contain_text('Due today')
    before = page.evaluate('calls.length')
    view.select_option('schedule')
    groups = page.locator('.group-toggle')
    expect(groups).to_have_count(2)
    expect(groups.first).to_contain_text('Overdue')
    groups.first.press('Enter')
    expect(page.locator('.issue').first).to_be_hidden()
    page.get_by_role('button', name='Details for #13').click()
    expect(page.locator('.note-item')).to_be_visible()
    expect(view).to_be_disabled()
    expect(sort).to_be_disabled()
    expect(groups.first).to_be_disabled()
    page.get_by_role('button', name='Cancel action').click()
    expect(page.get_by_role('button', name='Details for #13')).to_be_focused()
    expect(page.locator('.issue').first).to_be_hidden()
    groups.first.click()
    page.get_by_role('button', name='Comment for #28').click()
    expect(page.locator('.action-editor textarea')).to_be_focused()
    page.get_by_role('button', name='Cancel action').click()
    assert page.evaluate('writes.length') == 0
    assert page.evaluate('calls.length') == before + 2
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(OUT / f'{VERSION}-fixture-schedule-{theme}-{width}.png'),full_page=True)
    view.select_option('milestone')
    expect(groups.first).to_contain_text('Release 2.4')
    expect(groups.last).to_contain_text('No milestone')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.get_by_role('button', name='All', exact=True).click()
    groups.first.click()
    page.locator('#more').click()
    expect(page.locator('#count')).to_have_text('3 loaded')
    expect(groups.first).to_have_attribute('aria-expanded', 'false')
    expect(groups).to_have_count(2)
    expect(groups.first.locator('.group-count')).to_have_text('2')
    page.screenshot(path=str(OUT / f'{VERSION}-fixture-milestones-{theme}-{width}.png'),full_page=True)
    page.get_by_role('button', name='Open', exact=True).click()
    view.select_option('list')
    sort.select_option('oldest')
    expect(page.locator('.iid').first).to_have_text('#13')
    sort.select_option('updated')
    page.locator('#filter-toggle').click()
    page.locator('#due').select_option('today')
    expect(page.locator('.iid')).to_have_text('#13')
    page.locator('#mine').check()
    expect(page.locator('.issue')).to_have_count(0)
    page.locator('#unassigned').check()
    expect(page.locator('#mine')).not_to_be_checked()
    expect(page.locator('.iid')).to_have_text('#13')
    page.get_by_role('button',name='Clear filters').click()
    expect(page.locator('.issue')).to_have_count(2)
    page.locator('#due').select_option('overdue')
    expect(page.locator('.iid')).to_have_text('#28')
    page.get_by_role('button', name='Closed', exact=True).click()
    expect(page.locator('#due')).to_have_value('')
    expect(page.locator('#due')).to_be_disabled()
    expect(page.locator('.deadline')).not_to_contain_text('Overdue')
    page.get_by_role('button', name='Open', exact=True).click()
    page.locator('#filter-toggle').click()


def exercise_actions(page, theme, width):
    editor = page.locator('.action-editor')
    def action(name, iid=28):
        page.get_by_role('button', name=f'Actions for #{iid}', exact=True).click()
        page.get_by_role('button', name=name, exact=True).click()
        expect(editor).to_be_visible()
    def capture(name):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{name} overflow'
        page.screenshot(path=str(OUT / f'{VERSION}-fixture-{name}-{theme}-{width}.png'), full_page=True)
    def saved(message):
        expect(editor).to_have_count(0)
        expect(page.locator('#action-note')).to_contain_text(message)
        expect(page.locator('#refresh')).to_be_enabled()
    page.get_by_role('button', name='Actions for #28', exact=True).click()
    capture('menu'); page.get_by_role('button', name='Actions for #28', exact=True).click()
    action('Issue details')
    expect(editor.get_by_text('Fixture description', exact=False)).to_be_visible()
    expect(editor.get_by_text('Fixture comment', exact=False)).to_be_visible()
    assert page.evaluate('window.executed') is None
    assert editor.locator('script,img').count() == 0
    editor.get_by_role('button',name='More comments').click()
    expect(editor.get_by_text('Second comment')).to_be_visible()
    capture('details'); editor.get_by_role('button',name='Cancel action').click()
    assert page.evaluate('writes.length')==0
    action('Comment')
    expect(editor.get_by_role('button',name='Send comment')).to_be_disabled()
    editor.get_by_role('textbox',name='Comment text').fill('  \n ')
    expect(editor.get_by_role('button',name='Send comment')).to_be_disabled()
    editor.get_by_role('textbox',name='Comment text').fill('Comment\n/close')
    expect(editor.get_by_role('button',name='Send comment')).to_be_disabled()
    editor.get_by_role('textbox',name='Comment text').fill('Test draft: integration verified.\nSecond line stays here.')
    capture('comment')
    page.evaluate('window.writeFail=true')
    editor.get_by_role('button',name='Send comment').click()
    expect(editor.get_by_role('button',name='Submitting…')).to_be_disabled()
    editor.get_by_role('button',name='Submitting…').dispatch_event('click')
    expect(editor.locator('.action-error')).to_contain_text('permission is missing')
    expect(editor.get_by_role('textbox',name='Comment text')).to_have_value('Test draft: integration verified.\nSecond line stays here.')
    assert page.evaluate('writes.length')==1
    capture('comment-error'); page.evaluate('window.writeFail=false')
    editor.get_by_role('button',name='Send comment').click(); saved('Comment sent')
    action('Assign')
    expect(editor.get_by_role('button',name='Save assignees')).to_be_disabled()
    expect(editor.get_by_text('Test reviewer',exact=True)).to_be_visible()
    editor.get_by_role('button',name='More members').click();expect(editor.get_by_text('Test planner',exact=True)).to_be_visible()
    editor.get_by_role('searchbox',name='Search project members').fill('engineer');editor.get_by_role('button',name='Find',exact=True).click()
    expect(editor.get_by_text('Test engineer',exact=True)).to_be_visible()
    editor.locator('.picker-option').filter(has_text='Test engineer').get_by_role('checkbox').check()
    capture('assign')
    page.evaluate('window.writeFail=true');editor.get_by_role('button',name='Save assignees').click()
    expect(editor.locator('.action-error')).to_contain_text('permission is missing')
    expect(editor.get_by_role('button',name='Remove Test engineer')).to_be_visible()
    page.evaluate('window.writeFail=false');editor.get_by_role('button',name='Save assignees').click();saved('Assignees saved')
    expect(page.locator('.issue').first).to_contain_text('Test engineer')
    action('Edit title & description')
    expect(editor.get_by_role('button',name='Save changes')).to_be_disabled()
    editor.get_by_role('textbox',name='Title',exact=True).fill('Updated fixture issue title')
    editor.get_by_role('textbox',name='Description',exact=True).fill('New description, safely rendered.')
    capture('edit');editor.get_by_role('button',name='Save changes').click();saved('Issue updated');expect(page.locator('.issue').first).to_contain_text('Updated fixture issue title')
    page.evaluate('window.workerReaped=true;window.detailFail=true')
    action('Edit labels')
    expect(editor.locator('.action-error')).to_contain_text('timed out')
    page.evaluate('window.detailFail=false')
    editor.get_by_role('button',name='Retry').click()
    expect(editor.get_by_role('button',name='Save labels')).to_be_disabled()
    editor.get_by_role('button',name='Remove bug').click()
    editor.get_by_role('searchbox',name='Search project labels').fill('enhancement')
    editor.locator('.picker-option').filter(has_text='enhancement').get_by_role('checkbox').check()
    capture('labels')
    page.evaluate('window.workerReaped=true;window.labelConflict=true')
    editor.get_by_role('button',name='Save labels').click()
    expect(editor.locator('.action-error')).to_contain_text('Labels changed in GitLab')
    expect(editor.get_by_role('button',name='Remove enhancement')).to_be_visible()
    assert not page.evaluate("writes.some(w=>w.name==='issue.labels')")
    page.evaluate('window.labelConflict=false')
    editor.get_by_role('button',name='Save labels').click();saved('Labels saved');expect(page.locator('.issue').first).to_contain_text('enhancement')
    assert page.evaluate("writes.find(w=>w.name==='issue.labels').input.initialLabels.includes('bug')")
    action('Close issue');expect(editor).to_contain_text('Confirm closing issue #28')
    capture('close');editor.get_by_role('button',name='Cancel',exact=True).click();assert not page.evaluate("writes.some(w=>w.name==='issue.close')")
    action('Close issue');page.evaluate('window.changedTitle=true');editor.get_by_role('button',name='Confirm close').click();expect(editor.locator('.action-error')).to_contain_text('Issue changed since it was listed');assert not page.evaluate("writes.some(w=>w.name==='issue.close')")
    page.evaluate('window.changedTitle=false;window.workerReaped=true');editor.get_by_role('button',name='Confirm close').click();saved('Issue closed');expect(page.get_by_role('button',name='Actions for #28')).to_have_count(0)
    page.get_by_role('button',name='Closed',exact=True).click();action('Reopen issue');expect(editor).to_contain_text('Confirm reopening issue #28');editor.get_by_role('button',name='Confirm reopen').click();saved('Issue reopened');expect(page.get_by_role('button',name='Actions for #28')).to_have_count(0)
    page.get_by_role('button',name='Open',exact=True).click();page.get_by_role('button',name='New issue',exact=True).click()
    expect(editor.get_by_role('button',name='Create issue')).to_be_disabled()
    editor.get_by_role('textbox',name='Title',exact=True).fill('Created from fixture only')
    editor.get_by_role('textbox',name='Description',exact=True).fill('Fixture creation description')
    editor.locator('.picker-option').filter(has_text='Test engineer').get_by_role('checkbox').check()
    editor.locator('.picker-option').filter(has_text='enhancement').get_by_role('checkbox').check()
    capture('new');editor.get_by_role('button',name='Create issue').click();saved('Issue created');expect(page.locator('.issue').first).to_contain_text('Created from fixture only')
    assert page.evaluate("writes.map(w=>w.name)")==['issue.comment','issue.comment','issue.assign','issue.assign','issue.edit','issue.labels','issue.close','issue.reopen','issue.create']
    print(f'PASS: {theme} {width}px, all management forms; mocked writes only, draft recovery, confirmation, no repeat, detail history, no overflow')


with sync_playwright() as p:
    try:
        browser = p.chromium.launch(headless=True)
    except Exception:
        browser = p.chromium.launch(headless=True, channel='chrome')
    exercise_workspace(browser)
    for theme in ['light', 'dark']:
      for width in [1037, 250]:
        exercise_project_menu(browser, theme, width)
      for width in [400, 320, 250]:
        page = browser.new_page(viewport={'width': width, 'height': 850}, color_scheme=theme, device_scale_factor=1)
        page.route('http://fixture.local/**', route_asset)
        page.add_init_script(FIXTURE.replace('%VERSION%',VERSION).replace('%THEME%', theme))
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto('http://fixture.local/panel.html')
        try:
            expect(page.locator('.issue')).to_have_count(2)
        except AssertionError:
            print('Fixture render diagnostics:', errors, page.locator('body').inner_text())
            raise
        bug = page.locator('.label').filter(has_text='bug')
        expect(bug).to_have_attribute('data-colored', '')
        assert bug.evaluate("el=>getComputedStyle(el,'::before').backgroundColor") == 'rgb(185, 28, 28)'
        assert bug.evaluate("el=>getComputedStyle(el).backgroundColor") != 'rgb(185, 28, 28)'
        priority = page.locator('.label').filter(has_text='priority::high').first
        assert priority.evaluate("el=>getComputedStyle(el,'::before').backgroundColor") == 'rgb(251, 191, 36)'
        contrast = page.locator('.label').evaluate_all("""els => {const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const c=canvas.getContext('2d');const lum=value=>{c.clearRect(0,0,1,1);c.fillStyle=value;c.fillRect(0,0,1,1);const [r,g,b]=[...c.getImageData(0,0,1,1).data].map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};return els.map(el=>{const s=getComputedStyle(el), a=lum(s.color), b=lum(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})}""")
        assert min(contrast)>=4.5, contrast
        expect(page.locator('.label').filter(has_text='missing metadata')).not_to_have_attribute('data-colored', '')
        long_chip = page.locator('.label').filter(has_text='platform::')
        expect(long_chip).to_have_attribute('title', 'platform::cross-team-integration-with-an-extremely-long-label-name-for-narrow-panels')
        assert long_chip.locator('.label-text').evaluate("el=>el.scrollWidth>el.clientWidth && getComputedStyle(el).whiteSpace==='nowrap'")
        assert long_chip.bounding_box()['height'] < 24
        project_search = page.get_by_role('combobox',name='Search projects',exact=True)
        expect(project_search).to_have_value('demo/example')
        expect(page.locator('#project-popup')).to_be_hidden()
        expect(page.locator('#filter-options')).to_be_hidden()
        first_y = page.locator('.issue').first.bounding_box()['y']
        assert first_y < 230, f'controls too tall: {first_y}'
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
        page.screenshot(path=str(OUT / f'{VERSION}-fixture-{theme}-{width}.png'), full_page=True)
        exercise_updates(page, theme, width)
        exercise_planning(page, theme, width)
        page.locator('#search').focus()
        assert page.locator('#issue-search-form').evaluate("el=>getComputedStyle(el).outlineStyle==='solid'")
        page.keyboard.press('Tab')
        assert page.locator('.search-submit').evaluate("el=>el.matches(':focus-visible')")
        if width == 250:
            page.evaluate('window.longTitle=true')
            page.locator('#refresh').click()
            title=page.locator('.issue-title').first
            expect(title).to_contain_text('extended cross-team')
            assert title.evaluate("el=>el.scrollHeight>el.clientHeight && getComputedStyle(el).webkitLineClamp==='3'")
            assert 'validation requirements' in title.get_attribute('title')
            page.screenshot(path=str(OUT / f'{VERSION}-fixture-long-title-{theme}-250.png'), full_page=True)
            page.evaluate('window.longTitle=false')
            page.locator('#refresh').click()
            expect(title).not_to_contain_text('extended cross-team')
        page.locator('.label').filter(has_text='bug').click()
        expect(page.locator('.issue')).to_have_count(1)
        expect(page.locator('#label')).to_have_value('bug')
        expect(page.locator('#active-filters')).to_contain_text('bug')
        expect(page.locator('#filter-count')).to_have_text('1')
        page.get_by_role('button',name='Remove filter: bug').click()
        expect(page.locator('#active-filters')).to_be_hidden()
        page.locator('#filter-toggle').click()
        expect(page.locator('#filter-options')).to_be_visible()
        page.locator('#label').select_option('priority::high')
        expect(page.locator('.issue')).to_have_count(2)
        page.locator('#label').select_option('')
        page.locator('#filter-toggle').click()
        page.get_by_role('button', name='All', exact=True).click()
        expect(page.locator('#more')).to_be_visible()
        page.locator('#more').click()
        expect(page.locator('.issue')).to_have_count(3)
        expect(page.get_by_text('No labels')).to_be_visible()
        if width==320:
            page.screenshot(path=str(OUT / f'{VERSION}-fixture-all-{theme}-320.png'), full_page=True)
        page.get_by_role('button',name='Closed',exact=True).click()
        expect(page.locator('.issue')).to_have_count(1)
        page.get_by_role('button',name='All',exact=True).click()
        page.locator('#search').fill('accessibility')
        page.get_by_role('button',name='Search',exact=True).click()
        expect(page.locator('.issue')).to_have_count(1)
        expect(page.locator('.issue-title')).to_contain_text('accessibility')
        page.locator('#search').fill('platform::cross-team')
        page.get_by_role('button',name='Search',exact=True).click()
        expect(page.locator('.issue')).to_have_count(1)
        expect(page.locator('.iid')).to_have_text('#28')
        page.locator('#search').fill('#9')
        page.get_by_role('button', name='Search', exact=True).click()
        expect(page.locator('.issue')).to_have_count(1)
        page.locator('.issue-title').click()
        assert page.evaluate('links.at(-1)').endswith('/-/issues/9')
        page.locator('#search').fill('')
        page.get_by_role('button', name='Search', exact=True).click()
        page.locator('#filter-toggle').click()
        page.locator('#mine').check()
        expect(page.locator('.issue')).to_have_count(1)
        page.locator('#label').select_option('bug')
        expect(page.locator('#filter-count')).to_have_text('2')
        if width == 320:
            page.screenshot(path=str(OUT / f'{VERSION}-fixture-filters-{theme}-320.png'), full_page=True)
        page.locator('#filter-toggle').click()
        expect(page.locator('#active-filters')).to_contain_text('Assigned to me')
        expect(page.locator('#active-filters')).to_contain_text('bug')
        page.get_by_role('button', name='Remove filter: bug').click()
        page.get_by_role('button', name='Remove filter: Assigned to me').click()
        expect(page.locator('#active-filters')).to_be_hidden()
        before_search = page.locator('#search').input_value()
        project_search.click()
        expect(page.locator('#project-popup')).to_be_visible()
        expect(page.locator('#project-7')).to_have_attribute('aria-selected','true')
        if width==320:
            project_search.evaluate("""e=>{
                e.value='项目'
                e.dispatchEvent(new InputEvent('input',{isComposing:true}))
                e.dispatchEvent(new CompositionEvent('compositionend'))
            }""")
            page.wait_for_function('calls.some(c=>c.name==="projects.list" && c.input.search==="项目")')
        project_search.fill('slow')
        page.wait_for_function('typeof window.finishSlow==="function"')
        project_search.fill('absent')
        project_search.press('Enter')
        expect(page.locator('#project-results')).to_have_text('No matching projects.')
        page.evaluate('window.finishSlow()')
        expect(page.locator('#project-10')).to_have_count(0)
        project_search.press('Escape')
        expect(project_search).to_have_value('demo/example')
        expect(page.locator('#search')).to_have_value(before_search)
        project_search.click()
        project_search.fill('another')
        expect(page.locator('#project-more')).to_be_visible()
        expect(page.locator('#project-results')).to_have_text('1 project found')
        page.locator('#project-more').click()
        expect(page.locator('#project-results')).to_have_text('2 projects found')
        expect(page.locator('#project-7')).to_have_count(0)
        expect(page.locator('#project-9')).to_be_visible()
        project_search.press('ArrowDown')
        expect(project_search).to_have_attribute('aria-activedescendant','project-8')
        project_search.press('ArrowDown')
        expect(project_search).to_have_attribute('aria-activedescendant','project-9')
        if width==320:
            page.screenshot(path=str(OUT / f'{VERSION}-fixture-project-search-{theme}-{width}.png'))
        project_search.press('Enter')
        expect(page.locator('#project-popup')).to_be_hidden()
        expect(project_search).to_have_value('demo/another-next')
        assert page.evaluate('calls.filter(c=>c.name==="issues.list").at(-1).input.projectId')==9
        project_search.click()
        project_search.fill('another')
        project_search.clear()
        expect(page.locator('#project-7')).to_be_visible()
        assert page.evaluate('calls.filter(c=>c.name==="projects.list").at(-1).input.search')==''
        page.locator('header').click(position={'x':1,'y':1})
        expect(project_search).to_have_value('demo/another-next')
        expect(page.locator('#project-popup')).to_be_hidden()
        project_search.click()
        project_search.fill('example')
        project_search.press('Enter')
        assert page.evaluate('calls.filter(c=>c.name==="projects.list").at(-1).input.search')=='example'
        page.locator('#project-7').click()
        expect(project_search).to_have_value('demo/example')
        page.evaluate('window.labelFail = true')
        page.locator('#refresh').click()
        expect(page.locator('#label-warning')).to_contain_text('Label colors unavailable')
        expect(page.locator('.issue')).to_have_count(2)
        expect(page.locator('.label').filter(has_text='bug')).not_to_have_attribute('data-colored', '')
        page.evaluate('window.fail = true')
        page.locator('#refresh').click()
        expect(page.locator('#status')).to_contain_text('permission is missing')
        expect(page.locator('#status')).to_contain_text('Label colors unavailable')
        expect(page.locator('#label-warning')).to_be_hidden()
        expect(page.locator('.issue')).to_have_count(0)
        if width == 320:
            page.screenshot(path=str(OUT / f'{VERSION}-fixture-error-{theme}-320.png'), full_page=True)
        page.evaluate('window.missingGlab = true')
        page.locator('#refresh').click()
        expect(page.locator('#project-note')).to_contain_text('brew install glab')
        expect(page.locator('#project-note')).not_to_contain_text('sensitive detail')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors, errors
        print(f'PASS: {theme} {width}px, first row y={first_y:.0f}, planning, grouping, sorting, quick actions, labels, project search, filters, pagination, IID search, open URL, errors, no overflow')
        page.close()
    for theme, width in [('light',320),('dark',250)]:
        page=browser.new_page(viewport={'width':width,'height':850},color_scheme=theme,device_scale_factor=1)
        page.route('http://fixture.local/**',route_asset);page.add_init_script(FIXTURE.replace('%VERSION%',VERSION).replace('%THEME%',theme));errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto('http://fixture.local/panel.html');expect(page.locator('.issue')).to_have_count(2)
        exercise_actions(page,theme,width)
        assert not errors, errors;page.close()
    browser.close()
