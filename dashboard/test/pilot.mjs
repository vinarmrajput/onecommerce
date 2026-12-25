import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {localDB} from '../scripts/database.mjs'
import app from '../dist/server/index.js'
import {readTicket} from '../web/inbox.js'
const origin='https://example.invalid'
const env={DB:localDB()}
async function request(path,headers={},body,expected=200){
 const res=await app.fetch(new Request(origin+path,{headers,...(body?{method:'POST',body}:{})}),env)
 const payload=await res.text()
 assert.equal(res.status,expected,payload.slice(0,150))
 return res.headers.get('content-type')?.includes('json')?JSON.parse(payload):payload
}
function api(user,id=1,post,status){
 return request('/api/stores/'+id,{'x-onecommerce':'store','content-type':'application/json',...(user?{'oai-authenticated-user-id':user}:{})},post&&JSON.stringify(post),status)
}
const post=(rec,action,data,status)=>api('one',rec.id,{revision:rec.revision,action,data},status)
const draft=rec=>readTicket(rec.store,rec.store.inbox[0])
let demo,real
test('Assets, account boundaries and revision protection',async()=>{
 assert.match(await request('/'),/OneCommerce/)
 await api('',1,null,401)
 demo=await api('one')
 assert.equal(demo.store.demo,true)
 await api('two')
 real=await post(demo,'create',{name:'Merchant',owner:'Owner'})
 assert.equal(real.store.orders.length,0)
 assert.equal(real.id,2)
 await api('two',2,null,404)
 const other=await api('two',1,{action:'create',data:{name:'Private B',owner:'Second'}})
 assert.notEqual(other.pilot,real.pilot)
 assert.equal((await api('one',2)).store.name,'Merchant')
 await post(real,'simulate',{channel:'Shopify',scenario:'order'},400)
 const product={name:'Black tee',variant:'XL',sku:'X-1',stock:5,price:79900,low:1}
 const old=real
 real=await post(real,'product',product)
 await post(old,'product',product,409)
 await post(real,'pilot',{channel:'Instagram',on:true},400)
})
test('Channel scenarios, corrections and repeated deliveries',async()=>{
 for(const channel of ['WhatsApp','Instagram']){
  for(const [scenario,status] of Object.entries({order:'Ready',change:'Ready',enquiry:'Enquiry',payment:'Payment check',return:'Return',cancellation:'Cancellation',duplicate:'Ready'})){
   const n=demo.store.inbox.length
   demo=await post(demo,'simulate',{channel,scenario})
   assert.equal(demo.store.inbox.length,n+1)
   assert.equal(draft(demo).status,status,scenario)
   if(scenario==='change')assert.equal(draft(demo).items[0].qty,3)
   if(scenario==='duplicate')assert.equal(draft(demo).items[0].qty,2)
   if(status!=='Ready')await post(demo,'approve',{id:demo.store.inbox[0].id},400)
  }
 }
 for(const channel of ['Shopify','WooCommerce']){
  const n=demo.store.inbox.length
  demo=await post(demo,'simulate',{channel,scenario:'order'})
  assert.equal(demo.store.inbox.length,n+1)
  assert.equal(draft(demo).total,299800)
  assert.equal(draft(demo).status,'Ready')
 }
})
const secret='test-fixture-secret'
function send(path,headers,obj,status,invalid=false){
 const body=JSON.stringify(obj),hash=createHmac('sha256',invalid?'bad':secret).update(body)
 const signature=path==='meta'?{'x-hub-signature-256':'sha256='+hash.digest('hex')}:{[path==='woo'?'x-wc-webhook-signature':'x-shopify-hmac-sha256']:hash.digest('base64')}
 return request('/webhooks/'+path,{...signature,...headers},body,status)
}
test('Signed inbound texts, authorization, approval and retry',async()=>{
 env.META_VERIFY_TOKEN='test'
 const configs=Object.entries({Instagram:'ig',WhatsApp:'wa',Shopify:'shop',WooCommerce:'woo'}).map(([channel,account])=>({channel,account,store:real.pilot,secret}))
 env.CHANNELS_JSON=JSON.stringify(configs)
 await request('/webhooks/meta?hub.mode=subscribe&hub.challenge=17',{},null,403)
 assert.equal(await request('/webhooks/meta?hub.mode=subscribe&hub.verify_token=test&hub.challenge=17'),'17')
 const msg=(id,text)=>({object:'whatsapp_business_account',entry:[{id:'waba',changes:[{field:'messages',value:{metadata:{phone_number_id:'wa'},messages:[{from:'sender',id,text:{body:text}}]}}]}]})
 const body=msg('id1','2 Black tee XL, COD')
 await send('meta',{},body,401,true)
 await send('meta',{},body)
 assert.equal((await api('one',2)).store.inbox.length,0)
 for(const {channel} of configs)real=await post(real,'pilot',{channel,on:true})
 await send('meta',{},body)
 await send('meta',{},body)
 await send('meta',{},msg('id2','Address: Pune 411001'))
 real=await api('one',2)
 assert.equal(real.store.inbox.length,1)
 assert.equal(real.store.inbox[0].lines.length,2)
 assert.equal(draft(real).status,'Ready')
 assert.equal(real.store.products[0].stock,5)
 assert.equal(real.store.orders.length,0)
 real=await post(real,'approve',{id:1})
 assert.equal(real.store.products[0].stock,3)
 assert.equal(real.store.orders[0].payments.length,0)
 await post(real,'approve',{id:1},400)
 await send('meta',{},body)
 const ig={object:'instagram',entry:[{id:'ig',messaging:[{sender:{id:'user'},recipient:{id:'ig'},message:{mid:'ig-1',text:'Black tee price?'}}]}]}
 await send('meta',{},ig)
 real=await api('one',2)
 assert.equal(draft(real).status,'Enquiry')
 assert.equal(real.store.inbox.length,2)
 assert.equal((await api('two',2)).store.inbox.length,0)
})
test('Shopify and WooCommerce signatures, order IDs, mismatched prices',async()=>{
 for(const route of ['shopify','woo']){
  const headers=route==='woo'?{'x-wc-webhook-source':'woo','x-wc-webhook-topic':'order.created'}:{'x-shopify-shop-domain':'shop','x-shopify-topic':'orders/create'}
  const body={id:101,line_items:[{sku:'X-1',quantity:2}],total:'200.00',total_price:'200.00',currency:'INR'}
  await send(route,headers,body,401,true)
  await send(route,headers,body)
  await send(route,headers,body)
  real=await api('one',2)
  assert.equal(draft(real).status,'Review')
 }
 assert.equal(real.store.inbox.length,4)
 assert.equal(real.store.orders.length,1)
})
test('AI opt in, structured model response and failure fallback',async()=>{
 env.OPENAI_API_KEY='simulated'
 const original=globalThis.fetch
 try{
  globalThis.fetch=async(url,opt)=>{
   assert.equal(url,'https://api.openai.com/v1/responses')
   assert.equal(JSON.parse(opt.body).store,false)
   return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({method:'COD',address:'8 Rose Lane, Pune 411001',intent:'order',items:[{sku:'MS-101',qty:2,quote:'Indigo block print kurta'}],uncertain:false})}]}]})
  }
  demo=await post(demo,'ai',{on:true})
  demo=await post(demo,'simulate',{scenario:'order',channel:'WhatsApp'})
  assert.equal(demo.store.inbox[0].analysis.engine,'AI draft')
  globalThis.fetch=async()=>new Response('',{status:503})
  demo=await post(demo,'simulate',{scenario:'order',channel:'Instagram'})
  assert.equal(draft(demo).status,'Review')
 }finally{globalThis.fetch=original}
})
test('Meta compatibility: scoped IDs, contact lookup, wrapped Instagram entries, echo and retry filtering',async()=>{
 const w={object:'whatsapp_business_account',entry:[{id:'waba',changes:[{field:'messages',value:{metadata:{phone_number_id:'wa'},contacts:[{user_id:'US.other',profile:{name:'Other customer'}},{user_id:'US.new',profile:{name:'Test buyer'}}],messages:[{id:'w-scoped',from_user_id:'US.new',text:{body:'2 Black tee XL, COD'}}]}}]}]}
 const ig={object:'instagram',entry:[{id:'ig',messaging:[{sender:{id:'newuser'},recipient:{id:'ig'},message:{mid:'i-wrapped',text:'Price?'}},{sender:{id:'user'},recipient:{id:'ig'},message:{mid:'i-echo',is_echo:true,text:'Ignore me'}}]}]}
 const before=await api('one',2)
 await send('meta',{},w)
 await send('meta',{},[ig,ig])
 await send('meta',{},[w,ig])
 const after=await api('one',2)
 assert.equal(after.store.inbox.length,before.store.inbox.length+2)
 assert.equal(after.store.inbox[1].name,'Test buyer')
 assert.equal(after.store.inbox[1].lines.length,1)
 assert.equal(after.store.inbox[0].source,'Instagram')
 assert.deepEqual(after.store.inbox[0].lines,['Price?'])
})
test('Disconnecting Instagram preserves historical inbox threads',async()=>{
 const row=env.DB.prepare('SELECT * FROM stores WHERE owner=? AND id=?').bind('one',2).first()
 const store=JSON.parse(row.body),removedThread=JSON.stringify(['Instagram','11111','customer-1']),keptThread=JSON.stringify(['Instagram','22222','customer-2'])
 store.instagram=[{id:'11111',name:'First account',username:'first'},{id:'22222',name:'Second account',username:'second'}]
 store.enabled.Instagram=true
 store.inbox.push(
  {id:9001,name:'First customer',handle:'Instagram ID · customer-1',channel:'Instagram',source:'Instagram',thread:removedThread,lines:['Remove me'],times:[Date.now()],directions:['incoming'],keys:[],stage:'Open',at:Date.now()},
  {id:9002,name:'Second customer',handle:'Instagram ID · customer-2',channel:'Instagram',source:'Instagram',thread:keptThread,lines:['Keep me'],times:[Date.now()],directions:['incoming'],keys:[],stage:'Open',at:Date.now()}
 )
 ;(store.inboxAliases??={})[removedThread]={name:'Old alias'}
 env.DB.prepare('UPDATE stores SET body=?,revision=revision+1 WHERE owner=? AND id=?').bind(JSON.stringify(store),'one',2).run()
 env.CALLBACK_KEY='disconnect-test-key';env.RECEIVER_ORIGIN='https://receiver.invalid'
 const original=globalThis.fetch,commands=[]
 globalThis.fetch=async(url,options)=>{
  const body=JSON.parse(options.body);commands.push(body)
  return Response.json(body.command==='disconnect'?{}:{accounts:[{id:'22222',name:'Second account',username:'second',connected:Date.now()}]})
 }
 try{
  const result=await request('/api/instagram/2',{'oai-authenticated-user-id':'one','x-onecommerce':'instagram','content-type':'application/json'},JSON.stringify({action:'disconnect',account:'11111'}))
  assert.equal(result.accounts.length,1)
  assert.deepEqual(commands.map(command=>command.command),['disconnect','list'])
  const after=await api('one',2)
  assert.equal(after.store.inbox.some(ticket=>ticket.thread===removedThread),true)
  assert.equal(after.store.inbox.some(ticket=>ticket.thread===keptThread),true)
  assert.deepEqual(after.store.inboxAliases?.[removedThread],{name:'Old alias'})
 }finally{globalThis.fetch=original}
})
test('Lightweight change checks are tenant scoped. Test control requires a signed-in owner.',async()=>{
 const store=await api('one',2)
 const path='/api/stores/2?revision='+store.revision
 assert.deepEqual(await request(path,{'oai-authenticated-user-id':'one'}),{revision:store.revision})
 await request(path,{'oai-authenticated-user-id':'another'},null,404)
 await request('/api/trial',{},'{}',401)
 await request('/api/trial',{'oai-authenticated-user-id':'one'},'{}',403)
})
