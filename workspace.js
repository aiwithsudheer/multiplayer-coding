export const people = ['Maya','Leo','Sam']
export function check(ok, message='Invalid request', status=400) {
  if (!ok) throw Object.assign(new Error(message), {status})
}
export function string(value, max=500, empty=false) {
  check(typeof value==='string' && value.length<=max && (empty || value.trim()), 'Check text length (maximum '+max+').')
  return value
}
export function seed() {
  const files = {
    'hero.js': `// Landing page · hero section
export const hero = {
  badge: "NEW RELEASE",
  title: "Build together.",
  subtitle: "One workspace for your whole team.",
  action: "Get started",
};

export function headline() {
  return hero.title;
}
`,
    'theme.css': `:root {
  --accent: #5647ed;
  --surface: #efedff;
  --ink: #201d43;
}
`,
    'README.md': '# Launchpad\n\nA landing page for a collaborative coding tool.\n\nEdit hero.js for copy and theme.css for colors.\n'
  }
  const now=Date.now()
  return {history:[{files,by:'Maya',title:'Initial landing page',time:now}], drafts:{}, tasks:[
    {id:1,title:'Polish landing page copy',owner:'Maya',status:1},
    {id:2,title:'Explore accent colors',owner:'Leo',status:0},
    {id:3,title:'Set up hero component',owner:'Sam',status:2}
  ], columns:['To do','In progress','Done'], messages:[
    {by:'Maya',text:'The new hero is ready for a copy pass. Can we make the headline feel more active?',time:now-300000},
    {by:'Leo',text:'How about “Ship together.”? It’s short and keeps the focus on the team.',time:now-180000},
    {by:'Relay',text:'I can prepare a change for review. Tell me which text to replace and what to put in its place.',time:now-120000}
  ], seq:3}
}
export const diff=(a,b)=>Object.keys(a).filter(k=>a[k]!==b[k])
export function plan(s,d) {
  const base=s.history[d.base-1].files, main=s.history.at(-1).files
  const changes=diff(base,d.files).filter(k=>main[k]!==d.files[k])
  return {changes,conflicts:changes.filter(k=>main[k]!==base[k])}
}
export function apply(s,a) {
  const {by,op}=a
  check(people.includes(by))
  const main=s.history.at(-1).files
  const version=s.history.length
  const note=(text,author=by,extra={})=>s.messages.push({by:author,text,time:Date.now(),...extra})
  const task=(title,owner,status)=> {
    const t={id:++s.seq,title,owner,status}
    s.tasks.push(t)
    return t
  }
  const fresh=ok=>check(ok,'Workspace changed. Reload the latest version and review again.',409)
  if(op==='chat') {
    const id=++s.seq
    note(string(a.text,2000),by,{id,pending:true,base:version})
    return id
  }
  if(op==='task') {
    check([...people,'Unassigned','Relay'].includes(a.owner) && [0,1,2].includes(a.status))
    if(!a.id) {
      check(a.owner!=='Relay','Ask Relay in the conversation.')
      task(string(a.title,120),a.owner,a.status)
    } else {
      const t=s.tasks.find(t=>t.id===a.id)
      check(t && (a.owner!=='Relay'||t.owner==='Relay'))
      fresh(t.owner===a.wasOwner && t.status===a.wasStatus)
      Object.assign(t,{owner:a.owner,status:a.status})
    }
    return
  }
  if(op==='columns') {
    check(Array.isArray(a.names)&&a.names.length===3)
    s.columns=a.names.map(n=>string(n,24))
    return
  }
  if(op==='save') {
    check(typeof a.file==='string'&&Object.hasOwn(main,a.file))
    check(Number.isInteger(a.base)&&a.base>=1&&a.base<=version)
    const d=s.drafts[by]??{base:a.base,files:{...s.history[a.base-1].files},rev:0,by}
    fresh(d.rev===a.rev && d.base===a.base)
    d.files[a.file]=string(a.content,30000,true)
    d.rev=++s.seq
    s.drafts[by]=d
    return
  }
  const d=typeof a.key==='string'&&Object.hasOwn(s.drafts,a.key)&&s.drafts[a.key]
  fresh(d && d.rev===a.rev && version===a.version)
  check(d.by===by||d.by==='Relay','Only the author may merge a personal draft.',403)
  const t=s.tasks.find(t=>t.id===d.task)
  if(op==='merge') {
    const {changes,conflicts}=plan(s,d)
    const files={...main}
    for(const k of changes) files[k]=conflicts.includes(k)?string(a.resolutions?.[k],30000,true):d.files[k]
    check(diff(main,files).length,'No changes to merge. Discard this draft to keep main.')
    const title=t?.title??(by+'’s draft')
    s.history.push({files,by,title,time:Date.now(),author:d.by})
    if(t)t.status=2
    note('Merged '+title+' into main · v'+s.history.length)
  } else {
    check(op==='discard')
    if(t){t.status=0;t.owner='Unassigned';note('Declined '+t.title+'. Returned it to the board.')}
  }
  delete s.drafts[a.key]
}

// Model output is data only. Recompute all edits against the original snapshot.
export function finish(s,id,result) {
  const msg=s.messages.find(m=>m.id===id)
  msg.pending=false
  if(!result)return
  const files=s.history[msg.base-1].files
  const {from,to,file}=result
  let answer=result.ask
  if(!answer) {
    const matches=typeof from==='string' && from.trim() && from.length<=200 &&
      Object.keys(files).filter(k=>(!file||k===file)&&files[k].includes(from))
    const k=matches?.[0]
    if(!matches||matches.length!==1||files[k].indexOf(from)!==files[k].lastIndexOf(from)||
        typeof to!=='string'||to.length>200||from===to||files[k].length-from.length+to.length>30000)
      answer='Which exact, unique text on main should change? Try: Replace "Build together." with "Ship together."'
    else {
      const title=('Replace “'+from+'” with “'+to+'”').slice(0,120)
      const t={id:++s.seq,title,owner:'Relay',status:1}
      s.tasks.push(t)
      const key='relay-'+t.id
      s.drafts[key]={base:msg.base,by:'Relay',rev:t.id,task:t.id,files:{...files,[k]:files[k].replace(from,()=>to)}}
      s.messages.push({by:'Relay',time:Date.now(),text:'Prepared a change to '+k+' from main v'+msg.base+'. Ready for review.',key})
      return
    }
  }
  s.messages.push({by:'Relay',time:Date.now(),text:answer+' No files changed.'})
}
