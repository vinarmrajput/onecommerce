import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {localDB} from '../scripts/database.mjs'
import app from '../dist/server/index.js'
const env={DB:localDB()}
globalThis.fetch=(url,opt)=>app.fetch(new Request('https://example.invalid'+url,{...opt,headers:{...opt?.headers,'oai-authenticated-user-id':'test'}}),env)

const cbs={},markup={},fns={}
const ctx={}
runInNewContext(readFileSync('web/lucide.min.js','utf8'),ctx)
globalThis.lucide=ctx.lucide
globalThis.history={pushState(a,b,hash){location.hash=hash}}
globalThis.location={hash:''}
globalThis.window={scrollTo(){},addEventListener(k,fn){fns[k]=fn}}
globalThis.localStorage={setItem(){},getItem(){}}
globalThis.document={body:{classList:{remove(){}}},querySelector(q){return markup[q]??={innerHTML:'',close(){this.open=false},showModal(){this.open=true},querySelector(){return {focus(){}}},classList:{add(){},remove(){}}}},addEventListener(k,fn){cbs[k]=fn}}
const tick=()=>new Promise(done=>setTimeout(done,200))
const click=async act=>{
  assert.ok(Object.values(markup).some(m=>m.innerHTML.includes('data-act="'+act+'"')),act)
  cbs.click({target:{closest:()=>({dataset:{act}})},preventDefault(){}})
  await tick()
}
await import('../web/app.js')
await tick()
const view=()=>markup['#app'].innerHTML
assert.ok(view().includes('order drafts to review'))
await click('go:Channels')
const normal=globalThis.fetch
globalThis.fetch=async(url,opt)=>url==='/api/trial'?Response.json(JSON.parse(opt.body).action==='status'?{active:false}:{active:true,source:'WhatsApp',received:Date.now(),test:true,phrase:'Sample text',payment:'COD',lines:[{title:'Kurta',total:299800,qty:2}]}):normal(url,opt)
await click('trial:WhatsApp')
await click('trialRun:WhatsApp')
assert.match(markup['#modal'].innerHTML,/Connection check passed/)
assert.match(markup['#modal'].innerHTML,/₹2,998/)
await click('close')
globalThis.fetch=normal
await click('scenario:Instagram')
await click('simulate:Instagram:duplicate')
assert.ok(view().includes('Nila Verma'))
assert.ok(view().includes('₹1,598'))
await click('approve:5')
assert.ok(view().includes('Order #OC-1847 confirmed'))
assert.ok(markup['#modal'].innerHTML.includes('Pending'))
await click('close')
await click('go:Overview')
assert.ok(view().includes('Nila Verma'))
await click('go:Inbox')
await click('openTicket:3')
await click('reply:3')
assert.ok(view().includes('Jasmine Street'))
await click('approve:3')
assert.ok(view().includes('Order #OC-1848 confirmed'))
console.log('Passed simulated dashboard actions for both channels')
