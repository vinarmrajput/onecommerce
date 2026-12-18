// Short-lived, isolated Meta connectivity checks. Never persist a webhook body.
const bytes=new TextEncoder()
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')
const unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16))
const headers={'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
const reply=(code,text='')=>new Response(text,{status:code,headers})
const uuid=()=>crypto.randomUUID().replaceAll('-','')
const asJSON=v=>Response.json(v,{headers:{'cache-control':'no-store'}})
async function mac(secret,text,sig){
 const key=await crypto.subtle.importKey('raw',bytes.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
 return sig?crypto.subtle.verify('HMAC',key,unhex(sig),bytes.encode(text)):hex(await crypto.subtle.sign('HMAC',key,bytes.encode(text)))
}
async function secure(env,id,secret,envelope){
 const key=await crypto.subtle.importKey('raw',unhex(env.ENCRYPTION_KEY),'AES-GCM',false,['encrypt','decrypt'])
 const iv=envelope?unhex(envelope.slice(0,24)):crypto.getRandomValues(new Uint8Array(12))
 const args={name:'AES-GCM',iv,additionalData:bytes.encode(id)}
 if(envelope)return new TextDecoder().decode(await crypto.subtle.decrypt(args,key,unhex(envelope.slice(24))))
 return hex(iv)+hex(await crypto.subtle.encrypt(args,key,bytes.encode(secret)))
}
const phrase=id=>'OC-'+id.slice(0,8).toUpperCase()+' 2 Indigo block print kurta M, COD'
const token=(env,id)=>mac(env.CONTROL_KEY,'verify:'+id)
async function control(request,env){
 if(request.method!=='POST'||!env.CONTROL_KEY||request.headers.get('authorization')!=='Bearer '+env.CONTROL_KEY)return reply(403)
 const {action,tenant,source,destination,secret}=await request.json()
 if(!/^[a-f0-9]{64}$/.test(tenant))return reply(400)
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 if(action==='end'){await q('DELETE FROM trials WHERE tenant=?',tenant).run();return asJSON({active:false})}
 if(action==='start'){
  if(!['WhatsApp','Instagram'].includes(source)||!/^\d{5,30}$/.test(destination)||!/^[a-f0-9]{32}$/i.test(secret))return reply(400)
  const id=uuid(),encrypted=await secure(env,id,secret)
  await q('DELETE FROM trials WHERE expires<=?',Date.now()).run()
  await q('INSERT INTO trials (id,tenant,source,destination,encrypted,expires) VALUES (?,?,?,?,?,?) ON CONFLICT(tenant) DO UPDATE SET id=excluded.id,source=excluded.source,destination=excluded.destination,encrypted=excluded.encrypted,expires=excluded.expires,verified=NULL,received=NULL,matched=NULL,fingerprint=NULL',id,tenant,source,destination,encrypted,Date.now()+1800000).run()
 }else if(action!=='status')return reply(400)
 let row=await q('SELECT id,expires,source,verified,received,matched FROM trials WHERE tenant=?',tenant).first()
 if(!row)return asJSON({active:false})
 if(row.expires<=Date.now()){await q('DELETE FROM trials WHERE id=?',row.id).run();return asJSON({active:false})}
 return asJSON({...row,active:true,phrase:phrase(row.id),token:row.verified?null:await token(env,row.id)})
}
function matches(payload,row){
 let matched='';const exact=t=>typeof t==='string'&&t.trim()===phrase(row.id)&&(matched=t.trim())
 for(const obj of Array.isArray(payload)?payload:[payload]){
  for(const e of obj?.entry||[]){
   if(row.source==='WhatsApp'&&obj.object==='whatsapp_business_account'){
    for(const c of e.changes||[]){
     const v=c.value
     if(c.field==='messages'&&v?.metadata?.phone_number_id===row.destination&&v.messages?.some(m=>m.id&&(m.from_user_id||m.from)&&exact(m.text?.body)))return matched
    }
   }
   if(row.source==='Instagram'&&obj.object==='instagram'&&e.id===row.destination&&e.messaging?.some(m=>m.sender?.id&&m.sender.id!==e.id&&m.recipient?.id===e.id&&m.message?.mid&&!m.message.is_echo&&!m.message.is_deleted&&exact(m.message.text)))return matched
  }
 }
 return false
}
export default {async fetch(req,env){
 try{
  const url=new URL(req.url)
  if(url.pathname==='/live-control')return await waManage(req,env)
  const live=url.pathname.match(/^\/whatsapp\/([0-9a-f]{32})$/)
  if(live)return await waInbound(req,url,live[1],env)
  if(url.pathname==='/control')return await control(req,env)
  const id=url.pathname.match(/^\/meta\/([0-9a-f]{32})$/)?.[1]
  if(!id)return reply(404)
  const query=(sql,...args)=>env.DB.prepare(sql).bind(...args)
  const sig=req.headers.get('x-hub-signature-256')
  if(req.method==='POST'&&!/^sha256=[a-f0-9]{64}$/i.test(sig||''))return reply(401)
  const row=await query('SELECT * FROM trials WHERE id=? AND expires>?',id,Date.now()).first()
  if(!row)return reply(404)
  if(req.method==='GET'){
   const p=url.searchParams,challenge=p.get('hub.challenge')
   if(p.get('hub.mode')!=='subscribe'||!/^\d{1,80}$/.test(challenge)||p.get('hub.verify_token')!==await token(env,id))return reply(403)
   await query('UPDATE trials SET verified=COALESCE(verified,?) WHERE id=?',Date.now(),id).run()
   return reply(200,challenge)
  }
  if(req.method!=='POST'||!row.verified)return reply(403)
  
  if(Number(req.headers.get('content-length'))>524288)return reply(413)
  const raw=await req.text()
  if(raw.length>524288)return reply(413)
  if(row.received){
   const digest=await mac(env.CONTROL_KEY,sig+raw)
   return digest===row.fingerprint?reply(200,'EVENT_RECEIVED'):reply(410)
  }
  if(!await mac(await secure(env,id,null,row.encrypted),raw,sig.slice(7)))return reply(401)
  const match=matches(JSON.parse(raw),row)
  if(match){
   await query("UPDATE trials SET received=?,matched=?,fingerprint=?,encrypted='',destination='' WHERE id=? AND received IS NULL AND expires>?",Date.now(),match,await mac(env.CONTROL_KEY,sig+raw),id,Date.now()).run()
  }
  return reply(200,'EVENT_RECEIVED')
 }catch{return reply(400)}
}}

// Production intake is isolated from trial records and accepts only signed messages
// for a verified, explicitly paired business and phone number.
async function waManage(request,env){
 if(request.method!=='POST'||!env.CONTROL_KEY||request.headers.get('authorization')!=='Bearer '+env.CONTROL_KEY)return reply(403)
 const {command,tenant,business,destination,secret,ack,route}=await request.json()
 if(typeof tenant!=='string'||!/^wa-[0-9a-f]{64}$/.test(tenant))return reply(400)
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 const current=()=>q('SELECT id,verified,received FROM wa_routes WHERE tenant=?',tenant).first()
 let row=await current()
 if(command==='pair'){
  if(!/^\d{5,30}$/.test(destination)||!/^\d{5,30}$/.test(business)||!/^[a-f0-9]{32}$/i.test(secret))return reply(400)
  if(row)return reply(409)
  const id=uuid()
  const result=await q('INSERT OR IGNORE INTO wa_routes (id,tenant,destination,business,encrypted) VALUES (?,?,?,?,?)',id,tenant,destination,business,await secure(env,'wa:'+id,secret)).run()
  if(!result.meta.changes)return reply(409)
  row=await current()
 }else if(command==='drop'){
  if(row&&row.id!==route)return reply(409)
  if(row){
   const removed=await q('DELETE FROM wa_routes WHERE id=? AND tenant=? AND NOT EXISTS(SELECT 1 FROM wa_incoming WHERE route=?)',route,tenant,route).run()
   if(!removed.meta.changes)return reply(409)
  }
  return asJSON({paired:false})
 }else if(!['read','ack','info'].includes(command))return reply(400)
 if(!row)return asJSON({paired:false})
 const id=row.id
 if(command==='ack'){
  if(id!==route||!Array.isArray(ack)||!ack.length||ack.length>20||!ack.every(Number.isSafeInteger))return reply(400)
  await q('DELETE FROM wa_incoming WHERE route=? AND seq IN ('+ack.map(()=>'?').join(',')+')',id,...ack).run()
  return asJSON({ok:true})
 }
 const result={...row,paired:true}
 if(command==='info'||command==='pair')result.token=await mac(env.CONTROL_KEY,'wa-verify:'+id)
 if(command==='read'){
  const batch=await q('SELECT seq,dedupe,ciphertext FROM wa_incoming WHERE route=? ORDER BY seq LIMIT 20',id).all()
  result.batch=await Promise.all(batch.results.map(async m=>({seq:m.seq,message:JSON.parse(await secure(env,id+':'+m.dedupe,null,m.ciphertext))})))
 }
 return asJSON(result)
}
async function waInbound(req,url,id,env){
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 const sig=req.headers.get('x-hub-signature-256')
 if(req.method==='POST'&&!/^sha256=[0-9a-f]{64}$/i.test(sig||''))return reply(401)
 const route=await q('SELECT * FROM wa_routes WHERE id=?',id).first()
 if(!route)return reply(404)
 if(req.method==='GET'){
  const p=url.searchParams,challenge=p.get('hub.challenge')
  if(p.get('hub.mode')!=='subscribe'||!/^\d{1,80}$/.test(challenge)||p.get('hub.verify_token')!==await mac(env.CONTROL_KEY,'wa-verify:'+id))return reply(403)
  await q('UPDATE wa_routes SET verified=COALESCE(verified,?) WHERE id=?',Date.now(),id).run()
  return reply(200,challenge)
 }
 if(req.method!=='POST'||!route.verified)return reply(403)
 if(Number(req.headers.get('content-length'))>1048576)return reply(413)
 const raw=await req.text()
 if(raw.length>1048576)return reply(413)
 const secret=await secure(env,'wa:'+id,null,route.encrypted)
 if(!await mac(secret,raw,sig.slice(7)))return reply(401)
 const payload=JSON.parse(raw),writes=[]
 for(const obj of Array.isArray(payload)?payload:[payload]){
  if(obj?.object!=='whatsapp_business_account')continue
  for(const e of obj.entry||[]){
   if(e.id!==route.business)continue
   for(const c of e.changes||[]){
    const v=c.value
    if(c.field!=='messages'||v?.metadata?.phone_number_id!==route.destination)continue
    for(const m of v.messages||[]){
     const sender=m.from_user_id||m.from
     const text=m.text?.body||m.interactive?.button_reply?.title||m.interactive?.list_reply?.title||m.image?.caption
     if(!m.id||!sender||typeof text!=='string'||!text.trim())continue
     const name=v.contacts?.find(t=>(m.from_user_id&&t.user_id===m.from_user_id)||(m.from&&t.wa_id===m.from))?.profile?.name
     const message={source:'WhatsApp',account:route.destination,waba:route.business,sender,name:name||'WhatsApp customer',id:m.id,ts:+m.timestamp*1000||Date.now(),line:text.slice(0,4096)}
     const dedupe=await mac(env.CONTROL_KEY,id+':'+m.id)
     const sealed=await secure(env,id+':'+dedupe,JSON.stringify(message))
     writes.push(q('INSERT OR IGNORE INTO wa_incoming(route,dedupe,ciphertext) VALUES (?,?,?)',id,dedupe,sealed))
    }
   }
  }
 }
 if(writes.length){
  writes.push(q('UPDATE wa_routes SET received=? WHERE id=?',Date.now(),id))
  await env.DB.batch(writes)
 }
 return reply(200,'EVENT_RECEIVED')
}
