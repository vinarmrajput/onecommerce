import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import {seed} from '../dashboard/web/seed.js'
import {prime} from '../dashboard/web/inbox.js'
import assert from 'node:assert/strict'
const web=new URL('../dashboard/web/',import.meta.url)
const ctx={}
runInNewContext(readFileSync(new URL('lucide.min.js',web),'utf8'),ctx)
globalThis.lucide=ctx.lucide
const app={},list={},modal={close(){},querySelector(){},showModal(){},get innerHTML(){return ''},set innerHTML(x){}}
globalThis.document={querySelector:q=>({'#app':app,'#modal':modal,'#list':list}[q]),body:{classList:{remove(){}}},addEventListener(){}}
globalThis.localStorage={setItem(){}}
globalThis.location={hash:''};globalThis.history={pushState(){}};globalThis.window={scrollTo(){},addEventListener(){}}
const src=readFileSync(new URL('app.js',web),'utf8').replace("import {storeRequest,temporary} from './storage.js'",'const temporary=false').replace("load(stored)",'').replaceAll("from './","from '"+web.href)+ `
export function execute(store,route){
 s=store;id=1;stores=[store];grouped=Object.groupBy(s.orders,x=>x.customer)
 go(route)
}`
const {execute}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))
const s=prime(seed())
for(const page of ['Overview','Inbox','Channels','Orders','Inventory','Payments','Customers','Reports','Settings','Expenses']){
 execute(s,page)
 assert.match(app.innerHTML,new RegExp('<h1>'+(page==='Channels'?'Sales channels':page)))
 assert.ok(!app.innerHTML.includes('undefined'))
 console.log(page,'rendered')
}
const live=prime(seed())
live.demo=false
live.inbox.unshift({id:99,name:'Live customer',handle:'Instagram ID · 987654',channel:'Instagram',source:'Instagram',thread:JSON.stringify(['Instagram','123456','987654']),lines:['Hello','Sent hello'],directions:['incoming','outgoing'],times:[Date.now(),Date.now()],keys:[],stage:'Open',at:Date.now()})
execute(live,'Inbox')
assert.match(app.innerHTML,/instagram-reply-99/)
assert.match(app.innerHTML,/bubble outgoing/)
console.log('Instagram reply composer rendered')
