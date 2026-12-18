import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import gateway from './dist/server/index.js'
const key=n=>randomBytes(n).toString('hex')
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('./drizzle/0000_trials.sql','utf8'))
db.exec(readFileSync('./drizzle/0002_instagram_oauth.sql','utf8'))
db.exec(readFileSync('./drizzle/0003_instagram_inbox.sql','utf8'))
const env={CONTROL_KEY:key(32),ENCRYPTION_KEY:key(32),DB:{prepare(sql){
 const s=db.prepare(sql);return {bind(...a){return {first:()=>s.get(...a),all:()=>({results:s.all(...a)}),run:()=>s.run(...a)}}}
}}}
const secret=key(16)
const call=(path,body,headers={})=>gateway.fetch(new Request('https://example.invalid'+path,{headers,...(body?{method:'POST',body}:{})}),env)
export {gateway,env}
for(const source of ['WhatsApp','Instagram'])test(source+' temporary signed callback',async()=>{
 const tenant=key(32)
 const control=async action=>(await call('/control',JSON.stringify({tenant,action,source,secret,destination:'121212'}),{Authorization:'Bearer '+env.CONTROL_KEY})).json()
 assert.equal((await call('/control','{}')).status,403)
 const t=await control('start'),path='/meta/'+t.id
 assert.ok(!JSON.stringify(t).includes(secret))
 assert.notEqual(db.prepare('SELECT encrypted FROM trials WHERE tenant=?').get(tenant).encrypted,secret)
 assert.equal((await call(path)).status,403)
 assert.equal(await (await call(path+'?hub.mode=subscribe&hub.challenge=555&hub.verify_token='+t.token)).text(),'555')
 const message=(text,dest)=>source==='Instagram'?[{object:'instagram',entry:[{id:dest,messaging:[{recipient:{id:dest},sender:{id:'test'},message:{mid:'one',text}}]}]}]:{object:'whatsapp_business_account',entry:[{id:'11111',changes:[{field:'messages',value:{metadata:{phone_number_id:dest},messages:[{id:'one',from_user_id:'US.fixture',text:{body:text}}]}}]}]}
 const send=(text,dest='121212',k=secret)=>{
  const body=JSON.stringify(message(text,dest))
  return call(path,body,{'x-hub-signature-256':'sha256='+createHmac('sha256',k).update(body).digest('hex')})
 }
 assert.equal((await send(t.phrase,'121212','bad')).status,401)
 await send('Ignore unrelated chats')
 await send(t.phrase,'131313')
 assert.equal((await control('status')).received,null)
 assert.equal((await send(t.phrase)).status,200)
 assert.equal((await send(t.phrase)).status,200)
 assert.equal((await control('status')).matched,t.phrase)
 assert.equal(db.prepare('SELECT encrypted FROM trials WHERE tenant=?').get(tenant).encrypted,'')
 await control('end')
 assert.equal((await call(path)).status,404)
})
test('Instagram OAuth stores an encrypted grant and returns only public profile data',async()=>{
 const tenant='ig-'+key(32)
 const liveEnv={...env,META_APP_ID:'app',META_APP_SECRET:'secret',META_UNIFIED_LOGIN_CONFIG_ID:'config',META_REDIRECT_URI:'https://receiver.example/instagram/oauth/callback',DASHBOARD_ORIGIN:'http://127.0.0.1:3000'}
 const control=body=>gateway.fetch(new Request('https://example.invalid/instagram-control',{method:'POST',headers:{Authorization:'Bearer '+env.CONTROL_KEY,'Content-Type':'application/json'},body:JSON.stringify({tenant,...body})}),liveEnv)
 const begin=await (await control({command:'start'})).json()
 const state=new URL(begin.authorizeUrl).searchParams.get('state')
 assert.ok(state)
 const original=globalThis.fetch
 globalThis.fetch=async url=>{
  const text=String(url)
  if(text.includes('/oauth/access_token'))return Response.json({access_token:'never-return-this-token'})
  if(text.includes('/me/assigned_instagram_accounts'))return Response.json({data:[{id:'123456789',name:'Trail Club',username:'trailclub',profile_picture_url:'https://images.example/profile.jpg'}]})
  throw Error('Unexpected Meta request')
 }
 try{
  const callback=await gateway.fetch(new Request('https://example.invalid/instagram/oauth/callback?state='+state+'&code=approved'),liveEnv)
  assert.equal(callback.status,302)
  assert.match(callback.headers.get('location'),/instagram=connected/)
 }finally{globalThis.fetch=original}
 const listed=await (await control({command:'list'})).json()
 assert.deepEqual(listed.accounts.map(x=>({id:x.id,name:x.name,username:x.username})),[{id:'123456789',name:'Trail Club',username:'trailclub'}])
 assert.notEqual(db.prepare('SELECT encrypted FROM instagram_grants').get().encrypted,'never-return-this-token')
 const originalSend=globalThis.fetch
 globalThis.fetch=async(url,options)=>{
  assert.equal(String(url),'https://graph.facebook.com/v27.0/123456789/messages')
  assert.match(options.headers.Authorization,/^Bearer /)
  assert.deepEqual(JSON.parse(options.body),{recipient:{id:'987654321'},message:{text:'Hello from OneCommerce'}})
  return Response.json({recipient_id:'987654321',message_id:'sent-1'})
 }
 try{
  const sent=await (await control({command:'send',account:'123456789',recipient:'987654321',text:'Hello from OneCommerce'})).json()
  assert.deepEqual(sent,{sent:true,messageId:'sent-1',recipientId:'987654321'})
 }finally{globalThis.fetch=originalSend}
 assert.equal((await control({command:'disconnect',account:'123456789'})).status,200)
 assert.deepEqual((await (await control({command:'list'})).json()).accounts,[])
})
test('Instagram webhook queues signed incoming texts for the linked organizer store',async()=>{
 const tenant='ig-'+key(32),account='987654321'
 db.prepare('INSERT INTO instagram_grants(id,tenant,encrypted,created) VALUES (?,?,?,?)').run('grant-'+account,tenant,'placeholder',Date.now())
 db.prepare('INSERT INTO instagram_accounts(account,tenant,grant_id,name,username,connected) VALUES (?,?,?,?,?,?)').run(account,tenant,'grant-'+account,'Trail Club','trailclub',Date.now())
 const liveEnv={...env,META_APP_SECRET:secret,META_WEBHOOK_VERIFY_TOKEN:'verify-me'}
 assert.equal(await (await gateway.fetch(new Request('https://example.invalid/instagram/webhook?hub.mode=subscribe&hub.challenge=123&hub.verify_token=verify-me'),liveEnv)).text(),'123')
 const body=JSON.stringify({object:'instagram',entry:[{id:account,messaging:[{sender:{id:'customer-1'},recipient:{id:account},timestamp:Date.now(),message:{mid:'ig-message-1',text:'Do you have seats left?'}}]}]})
 const signature=createHmac('sha256',secret).update(body).digest('hex')
 assert.equal((await gateway.fetch(new Request('https://example.invalid/instagram/webhook',{method:'POST',headers:{'x-hub-signature-256':'sha256='+signature},body}),liveEnv)).status,200)
 const control=body=>gateway.fetch(new Request('https://example.invalid/instagram-control',{method:'POST',headers:{Authorization:'Bearer '+env.CONTROL_KEY,'Content-Type':'application/json'},body:JSON.stringify({tenant,...body})}),liveEnv)
 const received=await (await control({command:'read'})).json()
 assert.equal(received.batch.length,1)
 assert.equal(received.batch[0].message.line,'Do you have seats left?')
 assert.match(received.batch[0].message.name,/Instagram user/)
 await control({command:'ack',ack:[received.batch[0].seq]})
 assert.equal((await (await control({command:'read'})).json()).batch.length,0)
})
