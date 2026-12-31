import {createServer} from 'node:http'
import {mkdirSync,existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {apply,finish,seed,check,people} from './workspace.js'

export function demo(text) {
  const m=text.match(/\b(?:replace|change|swap)\s+["“]([^"”]+)["”]\s+(?:with|to|for)\s+["“]([^"”]*)["”]/i)
  if(m)return {from:m[1],to:m[2]}
  if(/\b(relay|replace|change|swap|update|fix|please|should|need|could we|can we|let's)\b/i.test(text))
    return {ask:'What should I replace on main? Use Replace "old text" with "new text".'}
}

import {inference} from './inference.js'

export async function agent(env=process.env) {
  if(!env.RELAY_PROVIDER||env.RELAY_PROVIDER==='demo')return {mode:'Deterministic demo',run:demo}
  return inference(env)
}
export function server(dir,bot) {
  mkdirSync(dir,{recursive:true})
  const path=dir+'/state.json'
  let state=existsSync(path)?JSON.parse(readFileSync(path)):seed()
  function commit(fn) {
    const next=structuredClone(state)
    const result=fn(next)
    writeFileSync(path+'.tmp',JSON.stringify(next),{flush:true})
    renameSync(path+'.tmp',path)
    state=next
    return result
  }
  commit(s=>{for(const m of s.messages.filter(m=>m.pending))finish(s,m.id,{ask:'Interrupted by restart. Please resend.'})})
  async function respond(id){
    const m=state.messages.find(m=>m.id===id)
    let result
    try {result=await bot.run(m.text,state.history[m.base-1].files,state.messages.slice(-7,-1).map(({by,text})=>({by,text})))}
    catch {result={ask:'Inference failed. Check provider settings before retrying.'}}
    commit(s=>finish(s,id,result))
  }
  const seen=new Map()
  const app=createServer(async(req,res)=>{
    const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
    try {
      const host=req.headers.host
      check(['localhost','127.0.0.1'].some(h=>host===h+':'+app.address().port), 'Local requests only',403)
      check(!req.headers.origin||req.headers.origin==='http://'+host,'Invalid origin',403)
      const url=new URL(req.url,'http://'+host)
      if(req.method==='GET'){
        if(url.pathname==='/state'){
          const name=url.searchParams.get('by')
          if(people.includes(name))seen.set(name,Date.now())
          const online=people.filter(n=>Date.now()-seen.get(n)<5000)
          return send(200,{...state,online,mode:bot.mode})
        }
        const type=new Map([['/','text/html'],['/app.js','text/javascript'],['/workspace.js','text/javascript'],['/style.css','text/css']]).get(url.pathname)
        check(type,'Not found',404)
        res.setHeader('Content-Type',type+'; charset=utf-8')
        return res.end(readFileSync(new URL(url.pathname==='/'?'index.html':url.pathname.slice(1),import.meta.url)))
      }
      check(req.method==='POST'&&req.url==='/action'&&req.headers['content-type']==='application/json')
      let body=''
      req.setEncoding('utf8')
      for await(const chunk of req){body+=chunk;check(body.length<700000)}
      const a=JSON.parse(body)
      check(a&&typeof a==='object')
      if(a.op==='chat')check(a.mode===bot.mode,'Agent mode changed. Check the mode before resending.',409)
      const id=commit(s=>apply(s,a))
      if(id)respond(id).catch(()=>console.error('Could not persist agent response'))
      send(200,{ok:true})
    } catch(e){send(e.status||500,{error:e.status?e.message:'Request failed. Check server log.'})}
  })
  return app
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||3000)
  const bot=await agent()
  server('.relay',bot).listen(port,'127.0.0.1',()=>console.log('Relay · '+bot.mode+' · http://127.0.0.1:'+port))
}

