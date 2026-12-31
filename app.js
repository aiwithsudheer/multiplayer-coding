import {people,plan} from './workspace.js'
const $=q=>document.querySelector(q)
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const paths={
 Editor:'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
 Board:'M3 4h18v16H3zM9 4v16m6-16v16',
 Review:'M6 3v12m0 6a3 3 0 1 0 0-6 3 3 0 1 0 0 6M18 9a3 3 0 1 0 0-6 3 3 0 1 0 0 6M18 9q0 6-12 6',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
 preview:'M2 12q10-15 20 0-10 15-20 0M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
 expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
 send:'M12 20V4m-7 7 7-7 7 7',
 chat:'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',
 star:'M12 2Q13 11 22 12 13 13 12 22 11 13 2 12 11 11 12 2Z'
}
const icon=k=>`<svg class="icon" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`
const avatar=n=>`<span title="${n}" class="avatar ${n}">${n==='Relay'?icon('star'):n[0]}</span>`
const options=(list,n)=>list.map(v=>`<option ${v===n?'selected':''}>${esc(v)}</option>`).join('')
const time=t=>new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
let by=new URLSearchParams(location.search).get('as')
if(!people.includes(by))by='Maya'
$('#who').value=by
$('#who').onchange=e=>{
 const name=e.target.value
 e.target.value=by
 if(!dirty||confirm('Discard unsaved edits?')){dirty=false;location.search='?as='+name}
}
$('#profile').insertAdjacentHTML('afterbegin',avatar(by))
for(const [q,k] of Object.entries({'#history':'history','#previewLabel':'preview','#expand':'expand','#send':'send','.chathead strong':'chat','#suggest':'star'}))$(q).insertAdjacentHTML('afterbegin',icon(k))
for(const b of document.querySelectorAll('[data-page]')){
 b.insertAdjacentHTML('afterbegin',icon(b.dataset.page))
 b.onclick=()=>go(b.dataset.page)
}
$('#art').innerHTML=Array.from({length:38},(_,i)=>`<ellipse rx="108" ry="47" cx="22" transform="rotate(${i*4.7})"/>`).join('')
let s,page='Editor',file='hero.js',dirty=false,loaded='',token,sequence=0,timer,selected,review,showDone=true
const source=$('#source'),main=()=>s.history.at(-1).files
const draft=()=>s.drafts[by]||{files:main(),base:s.history.length,rev:0}
function notice(msg){
 clearTimeout(timer);$('#notice').hidden=false;$('#notice').textContent=msg
 timer=setTimeout(()=>$('#notice').hidden=true,5000)
}
async function poll(){
 const id=++sequence
 try{
  const r=await fetch('/state?by='+by)
  const data=await r.json()
  if(id!==sequence)return
  if(!r.ok)throw Error()
  $('#sync').textContent='Synced'
  if(JSON.stringify(data)!==JSON.stringify(s)){s=data;render()}
 }catch(e){$('#sync').textContent='Offline';console.error(e)}
}
async function post(a){
 try{
  const r=await fetch('/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...a,by})})
  if(!r.ok)throw Error((await r.json()).error)
  await poll()
  return true
 }catch(e){notice(e.message);return false}
}
function go(p,key){
 if(!s)return
 page=p;selected=key;review=null;render()
}
function render(){
 $('#online').innerHTML=s.online.map(avatar).join('')+'<span>'+s.online.length+' online</span>'
 $('#mode').textContent=s.mode
 $('#count').textContent=Object.keys(s.drafts).length
 for(const b of document.querySelectorAll('[data-page]'))b.classList.toggle('active',page===b.dataset.page)
 $('#editor').hidden=page!=='Editor';$('#other').hidden=page==='Editor'
 const box=$('#messages'),bottom=box.scrollHeight-box.scrollTop-box.clientHeight<60
 box.innerHTML='<div class="divider">Team conversation</div>'+s.messages.map(m=>`<article>${avatar(m.by)}<div><strong>${m.by}</strong> ${m.by==='Relay'?'<small>Agent</small>':''} <time>${time(m.time)}</time><p>${esc(m.text)}</p>${m.pending?'<em>Relay is checking…</em>':''}${m.key&&s.drafts[m.key]?`<button data-open="${m.key}">Review change →</button>`:''}</div></article>`).join('')
 if(bottom)box.scrollTop=box.scrollHeight
 if(page==='Editor')editor()
 if(page==='Board')board()
 if(page==='Review')reviews()
 if(page==='History')historyPage()
}
document.addEventListener('click',e=>{if(e.target.dataset.open)go('Review',e.target.dataset.open)})
$('#history').onclick=()=>go('History')
function editor(){
 const d=draft(),id=[by,file,d.base,d.rev].join('/')
 if(!dirty&&loaded!==id){
  loaded=id;token={base:d.base,rev:d.rev};source.value=d.files[file];source.scrollTop=source.scrollLeft=0
 }
 $('#branch').innerHTML=icon('Review')+by+'’s draft'
 $('#base').textContent='from main v'+token.base+(token.base!==s.history.length?' · now v'+s.history.length:'')
 $('#tabs').innerHTML=Object.keys(main()).map((k,i)=>`<button class="${file===k?'current':''}" data-file="${k}"><b>${['JS','#','M↓'][i]}</b>${k}</button>`).join('')
 paint()
}
$('#tabs').onclick=e=>{
 const k=e.target.closest('button')?.dataset.file
 if(k&&file!==k&&(!dirty||confirm('Discard unsaved edits?'))){file=k;dirty=false;editor()}
}
function paint(){
 const v=source.value
 $('#dirty').textContent=dirty?'Unsaved':s.drafts[by]?'Saved':''
 $('#save').disabled=!dirty
 $('#lines').textContent=v.split('\n').map((_,i)=>i+1).join('\n')
 $('#paint').innerHTML=v.split(/(\/\/[^\n]*|"[^"\n]*"|\b(?:export|const|function|return)\b|#[\da-f]{6}|\b\w+(?=:|\())/gi).map((t,i)=>i%2?`<span class="${t.startsWith('//')?'comment':/^["#]/.test(t)?'str':/^(export|const|function|return)$/.test(t)?'kw':'prop'}">${esc(t)}</span>`:esc(t)).join('')+'\n'
 const files={...(dirty&&token.rev===0?s.history[token.base-1].files:draft().files),[file]:v}
 for(const key of ['badge','title','subtitle','action']){
  const value=files['hero.js'].match(new RegExp('\\b'+key+'\\s*:\\s*"([^"\\n]*)"'))?.[1]
  $(key==='title'?'h1':'#'+key).textContent=value??'…'
 }
 for(const key of ['accent','surface','ink'])$('#hero').style.setProperty('--'+key,files['theme.css'].match(new RegExp('--'+key+':\\s*(#[a-f0-9]{6})','i'))?.[1]||'')
 syncScroll()
}
function syncScroll(){
 $('#paint').style.transform=`translate(${-source.scrollLeft}px,${-source.scrollTop}px)`
 $('#lines').style.transform=`translateY(${-source.scrollTop}px)`
}
source.onscroll=syncScroll
source.oninput=()=>{dirty=true;paint()}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
$('#save').onclick=async()=>{
 const content=source.value
 source.readOnly=true
 if(await post({op:'save',file,content,...token})){dirty=false;loaded='';editor();notice('Draft saved · Open Review to merge')}
 source.readOnly=false
}
source.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();$('#save').click()}}
$('#expand').onclick=()=>$('#editor').classList.toggle('large')
$('#suggest').onclick=()=>{
 const m=$('#message')
 const title=main()['hero.js'].match(/title:\s*"([^"]+)"/)?.[1]||'Build together.'
 m.value=`Let’s replace "${title}" with "${title==='Ship together.'?'Build together.':'Ship together.'}"`;m.focus()
}
$('#chat').onsubmit=async e=>{
 e.preventDefault()
 const m=$('#message'),text=m.value.trim()
 if(!text||!s)return
 $('#send').disabled=true
 if(await post({op:'chat',text,mode:s.mode})){if(m.value.trim()===text)m.value='';$('#messages').scrollTop=1e8}
 $('#send').disabled=false
}
$('#message').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#send').click()}}

const other=$('#other')
function modal(title,fields,submit){
 $('#modal').innerHTML=`<h2>${title}</h2>${fields}<div class="row"><button type="button">Cancel</button><button class="primary">Save</button></div>`
 $('#modal button').onclick=()=>$('dialog').close()
 $('#modal').onsubmit=async e=>{
  e.preventDefault()
  if(await submit(new FormData(e.target)))$('dialog').close()
 }
 $('dialog').showModal()
}
function board(){
 other.innerHTML=`<div class="row"><h2>Task board</h2><div class="grow"></div><button id="custom">Customize</button><button class="primary" id="new">+ New task</button></div>
 <div class="columns">${s.columns.map((name,i)=>{
 const tasks=s.tasks.filter(t=>t.status===i)
 return i===2&&!showDone?'':`<div><h3>${esc(name)} <small>${tasks.length}</small></h3>${tasks.map(t=>{
 const key='relay-'+t.id
 return `<div class="card"><time>LP-${t.id}</time><p>${esc(t.title)}</p>${s.drafts[key]?`<button data-open="${key}">Review →</button>`:''}<select aria-label="Owner ${t.id}" data-owner="${t.id}">${options([...people,'Unassigned',...(t.owner==='Relay'?['Relay']:[])],t.owner)}</select><select aria-label="Status ${t.id}" data-status="${t.id}">${options(s.columns,name)}</select></div>`
 }).join('')}</div>`
 }).join('')}</div>`
 for(const el of other.querySelectorAll('select'))el.onchange=async()=>{
  const id=Number(el.dataset.owner||el.dataset.status)
  const t=s.tasks.find(t=>t.id===id)
  await post({op:'task',id,wasOwner:t.owner,wasStatus:t.status,owner:$('#other [data-owner="'+id+'"]').value,status:$('#other [data-status="'+id+'"]').selectedIndex})
  if(page==='Board')board()
 }
 $('#new').onclick=()=>modal('New task','<input name="title" required maxlength="120" placeholder="What needs doing?"><select name="owner">'+options([...people,'Unassigned'],by)+'</select>',f=>post({op:'task',...Object.fromEntries(f),status:0}))
 $('#custom').onclick=()=>modal('Customize board',s.columns.map((n,i)=>`<input name="col" required maxlength="24" value="${esc(n)}" aria-label="Column ${i+1}">`).join('')+`<label><input type="checkbox" name="done" ${showDone?'checked':''}> Show completed column in this tab</label>`,async f=>{
 showDone=f.has('done')
 const ok=await post({op:'columns',names:f.getAll('col')})
 if(page==='Board')board()
 return ok
 })
}
function historyPage(){
 other.innerHTML='<h2>Main history</h2>'+s.history.map((h,i)=>`<details class="card"><summary>v${i+1} · ${esc(h.title)} · ${h.by} · ${new Date(h.time).toLocaleString()}</summary>${Object.entries(h.files).map(([k,v])=>`<h3>${k}</h3><pre>${esc(v)}</pre>`).join('')}</details>`).reverse().join('')
}
function compare(a,b){
 const l=a.split('\n'),r=b.split('\n')
 let i=0,j=0
 while(i<Math.min(l.length,r.length)&&l[i]===r[i])i++
 while(j<Math.min(l.length,r.length)-i&&l.at(-1-j)===r.at(-1-j))j++
 return `<pre class="minus">${esc(l.slice(i,l.length-j).map(x=>'- '+x).join('\n'))}</pre><pre class="plus">${esc(r.slice(i,r.length-j).map(x=>'+ '+x).join('\n'))}</pre>`
}
function reviews(){
 if(review){
  if(review.version!==s.history.length||review.rev!==s.drafts[review.key]?.rev||review.keys!==Object.keys(s.drafts).join()){
   $('#stale').hidden=false
   $('#merge').disabled=true
  }
  return
 }
 const version=s.history.length
 const list=Object.entries(s.drafts)
 other.innerHTML=`<h2>Review changes <small>main v${version}</small></h2>`
 if(!list.length){other.innerHTML+='<p>Save a draft or ask Relay for a change to start a review.</p>';return}
 const key=s.drafts[selected]?selected:list[0][0],d=s.drafts[key]
 const {changes,conflicts}=plan(s,d),base=s.history[d.base-1].files
 const allowed=d.by===by||d.by==='Relay'
 review={version,key,rev:d.rev,keys:Object.keys(s.drafts).join()}
 other.innerHTML+=`<div class="row">${list.map(([k,v])=>`<button class="${k===key?'primary':''}" data-open="${k}">${v.by} ${v.task?'#'+v.task:''}</button>`).join('')}</div>
 <p>Draft from v${d.base} → main v${version}</p>
 <button id="stale" hidden>Review outdated · Refresh</button>
 ${changes.length?'':'<p>Already matches main. Discard to reset the draft.</p>'}
 ${changes.map(k=>`<div class="card"><strong>${k}</strong> · main vs draft
 ${compare(main()[k],d.files[k])}
 <details><summary>Full files</summary>${[base[k],main()[k],d.files[k]].map((v,i)=>`<h3>${['Base','Main','Draft'][i]}</h3><pre>${esc(v)}</pre>`).join('')}</details>
 ${conflicts.includes(k)?`<h3>Conflict · Both versions changed this file</h3><p>Choose a starting version, then edit the final contents.</p><button data-pick="main">Keep main</button> <button data-pick="draft">Use draft</button><textarea disabled aria-label="Resolved ${k}" data-resolve="${k}"></textarea>`:''}</div>`).join('')}
 <div class="row"><button id="discard">${d.by==='Relay'?'Decline':'Discard draft'}</button><button id="merge" class="primary">Merge into main</button>${allowed?'':'Only the author can merge.'}</div>`
 $('#stale').onclick=()=>go('Review',key)
 $('#merge').disabled=!allowed||!changes.length||!!conflicts.length
 $('#discard').disabled=!allowed
 for(const b of other.querySelectorAll('[data-pick]'))b.onclick=()=>{
  const area=b.parentElement.querySelector('textarea')
  area.disabled=false;area.value=(b.dataset.pick==='main'?main():d.files)[area.dataset.resolve]
  $('#merge').disabled=!allowed||!!other.querySelector('textarea:disabled')||!$('#stale').hidden
 }
 const act=async op=>{
  if(dirty&&key===by)return notice('Save unsaved editor changes first.')
  if(op==='discard'&&!confirm('Discard this saved draft?'))return
  const resolutions=Object.fromEntries([...other.querySelectorAll('textarea')].map(el=>[el.dataset.resolve,el.value]))
  if(await post({...review,op,resolutions})){go('Review');notice(op==='merge'?'Merged into main':'Draft discarded')}
 }
 $('#discard').onclick=()=>act('discard')
 $('#merge').onclick=()=>act('merge')
}
poll()
setInterval(poll,1200)

