import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import gateway from './dist/server/index.js'
const key=n=>randomBytes(n).toString('hex')
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('./drizzle/0000_trials.sql','utf8'))
const env={CONTROL_KEY:key(32),ENCRYPTION_KEY:key(32),DB:{prepare(sql){
 const s=db.prepare(sql);return {bind(...a){return {first:()=>s.get(...a),run:()=>s.run(...a)}}}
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
