import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,unlinkSync,rmdirSync} from 'node:fs'
import {once} from 'node:events'
import {agent,demo,server} from './server.js'
import {inference} from './inference.js'
import {apply,seed,finish,plan} from './workspace.js'

const change='Please replace "Build together." with "Ship together."'
const save=(by,content,file='hero.js')=>({by,op:'save',base:1,rev:0,file,content})
const merge=(s,key,by=key)=>({op:'merge',by,key,version:s.history.length,rev:s.drafts[key].rev})

test('two HTTP clients share board, chat, draft and merge across restart',async t=>{
  const dir=mkdtempSync('./.relay-test-')
  let app,url
  async function start(){
    app=server(dir,await agent({})).listen(0,'127.0.0.1')
    await once(app,'listening')
    url='http://127.0.0.1:'+app.address().port
  }
  const stop=()=>new Promise(resolve=>app.close(resolve))
  t.after(async()=>{await stop();unlinkSync(dir+'/state.json');rmdirSync(dir)})
  await start()
  const client=by=>({
    state:async()=> (await fetch(url+'/state?by='+by)).json(),
    send:async a=>{
      const r=await fetch(url+'/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...a,by})})
      assert.equal(r.status,200)
    }
  })
  const maya=client('Maya'),leo=client('Leo')
  await maya.send({op:'task',owner:'Leo',title:'Test this',status:0})
  const task=(await leo.state()).tasks.at(-1)
  await leo.send({op:'task',id:task.id,wasOwner:'Leo',wasStatus:0,owner:'Sam',status:1})
  await maya.send({op:'columns',names:['Queue','Active','Closed']})
  await maya.send({op:'chat',text:change,mode:(await maya.state()).mode})
  const s=await leo.state()
  assert.equal(s.messages.at(-2).text,change)
  const key=s.messages.at(-1).key
  assert.match(s.drafts[key].files['hero.js'],/Ship together/)
  assert.match(s.history[0].files['hero.js'],/Build together/)
  await leo.send(merge(s,key,'Leo'))
  await stop();await start()
  const persisted=await maya.state()
  assert.equal(persisted.history.length,2)
  assert.equal(persisted.history[1].files['hero.js'],s.drafts[key].files['hero.js'])
  assert.equal(persisted.tasks.at(-1).status,2)
  assert.equal(persisted.tasks.at(-2).owner,'Sam')
  assert.equal(persisted.columns[1],'Active')
  assert.equal((await fetch(url+'/inference.js')).status,404)
  assert.equal((await fetch(url+'/state',{headers:{Origin:'https://other.invalid'}})).status,403)
})

test('conflicting edits require fresh review and explicit resolution',()=>{
  const s=seed()
  apply(s,save('Maya','first'));apply(s,save('Leo','second'))
  assert.throws(()=>apply(s,save('Maya','stale')), {status:409})
  assert.throws(()=>apply(s,merge(s,'Maya','Leo')), {status:403})
  const old=merge(s,'Leo')
  apply(s,merge(s,'Maya'))
  assert.throws(()=>apply(s,old),{status:409})
  assert.deepEqual(plan(s,s.drafts.Leo).conflicts,['hero.js'])
  assert.throws(()=>apply(s,merge(s,'Leo')))
  apply(s,{...merge(s,'Leo'),resolutions:{'hero.js':'combined'}})
  assert.equal(s.history[2].files['hero.js'],'combined')
  assert.equal(s.history[1].files['hero.js'],'first')
})

test('independent files merge even if the first save follows a concurrent merge',()=>{
  const s=seed()
  apply(s,save('Maya','first'));apply(s,merge(s,'Maya'))
  apply(s,save('Leo','second','README.md'));apply(s,merge(s,'Leo'))
  assert.equal(s.history[2].files['hero.js'],'first')
  assert.equal(s.history[2].files['README.md'],'second')
})

test('demo ignores chatter, asks on ambiguity, never executes or inserts replacement patterns',()=>{
  const s=seed()
  const chat=text=>finish(s,apply(s,{op:'chat',by:'Sam',text}),demo(text))
  chat('hello');assert.equal(s.messages.at(-1).by,'Sam')
  for(const text of ['Can we fix it?', 'replace "hero" with "x"', 'replace "missing" with "x"']){
    chat(text);assert.match(s.messages.at(-1).text,/No files changed/)
  }
  assert.deepEqual(s.drafts,{})
  chat('replace "Build together." with "$&"')
  const key=s.messages.at(-1).key
  assert.ok(s.drafts[key].files['hero.js'].includes('$&'))
  apply(s,{...merge(s,key,'Sam'),op:'discard'})
  assert.equal(s.history.length,1)
  assert.equal(s.tasks.at(-1).owner,'Unassigned')
})

const env={RELAY_PROVIDER:'openai',RELAY_MODEL:'fixture-model',RELAY_ENDPOINT:'https://mock.invalid/v1/chat/completions',RELAY_API_KEY:'TEST_SENTINEL'}
const edit={file:'hero.js',from:'Build together.',to:'Ship together.'}
const completion=r=>Response.json({choices:[{message:{content:JSON.stringify(r)}}]})

test('demo default does not access remote config and remote setup fails closed',async()=>{
  assert.equal((await agent({get RELAY_API_KEY(){throw Error()}})).run,demo)
  assert.equal((await agent({...env,RELAY_PROVIDER:'demo'})).run,demo)
  for(const bad of [{RELAY_API_KEY:''},{RELAY_MODEL:''},{RELAY_ENDPOINT:'http://mock.invalid'},{RELAY_ENDPOINT:'bad'}])
    await assert.rejects(inference({...env,...bad},assert.fail),/Invalid remote configuration/)
})

test('mock remote sends only intended prompt data and produces a reviewable draft',async()=>{
  const s=seed(),files=s.history[0].files,context=[{by:'Sam',text:'hello'}]
  let captured
  const bot=await inference(env,async(url,opts)=>{captured={url,...opts};return completion(edit)})
  const result=await bot.run(change,files,context)
  assert.equal(captured.url,env.RELAY_ENDPOINT)
  assert.equal(captured.redirect,'error')
  assert.equal(captured.headers.Authorization,'Bearer '+env.RELAY_API_KEY)
  const body=JSON.parse(captured.body)
  assert.equal(body.model,env.RELAY_MODEL)
  assert.deepEqual(JSON.parse(body.messages[1].content),{files,context,text:change})
  finish(s,apply(s,{op:'chat',by:'Maya',text:change}),result)
  assert.equal(Object.keys(s.drafts).length,1)
  assert.ok(!JSON.stringify([s,bot,body]).includes(env.RELAY_API_KEY))
})

test('mock provider failures, echoes and invalid edits do not leak details',async()=>{
  for(const mock of [
    ()=>{throw Error(env.RELAY_API_KEY)},()=>new Response(env.RELAY_API_KEY,{status:429}),
    ()=>completion({...edit,to:env.RELAY_API_KEY}),()=>completion({...edit,file:'../x'}),
    ()=>new Response('invalid')
  ]){
    const bot=await inference(env,mock)
    await assert.rejects(bot.run(change,seed().history[0].files,[]),{message:'Inference failed'})
  }
})

test('local adapters check available model and use loopback without authorization',async()=>{
  for(const provider of ['ollama','lmstudio']){
    const calls=[]
    const bot=await inference({RELAY_PROVIDER:provider,RELAY_MODEL:'fixture'},(url,opts)=>{
      calls.push({url,opts})
      if(!opts.method)return Response.json({models:[{name:'fixture'}],data:[{id:'fixture'}]})
      return provider==='ollama'?Response.json({message:{content:JSON.stringify(edit)}}):completion(edit)
    })
    assert.deepEqual(await bot.run(change,seed().history[0].files,[]),edit)
    assert.equal(calls.length,2)
    assert.equal(new URL(calls[1].url).hostname,'127.0.0.1')
    assert.equal(calls[1].opts.headers.Authorization,undefined)
  }
})

test('remote mode rejects stale clients and keeps provider errors out of chat and storage',async t=>{
  let calls=0
  const bot=await inference(env,()=>{calls++;throw Error(env.RELAY_API_KEY)})
  const dir=mkdtempSync('./.relay-test-')
  const app=server(dir,bot).listen(0,'127.0.0.1')
  await once(app,'listening')
  t.after(async()=>{
    await new Promise(resolve=>app.close(resolve))
    unlinkSync(dir+'/state.json')
    rmdirSync(dir)
  })
  const url='http://127.0.0.1:'+app.address().port
  const send=mode=>fetch(url+'/action',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op:'chat',by:'Maya',text:change,mode})})
  assert.equal((await send('Deterministic demo')).status,409)
  assert.equal(calls,0)
  assert.equal((await send(bot.mode)).status,200)
  const state=await (await fetch(url+'/state')).json()
  assert.equal(calls,1)
  assert.match(state.messages.at(-1).text,/Inference failed/)
  assert.deepEqual(state.drafts,{})
  const {readFileSync}=await import('node:fs')
  for(const value of Object.values(env).slice(1)){
    assert.ok(!JSON.stringify(state).includes(value))
    assert.ok(!readFileSync(dir+'/state.json','utf8').includes(value))
  }
})
