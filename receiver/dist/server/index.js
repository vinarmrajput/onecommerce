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
const instagramGraphVersion='v27.0'
const instagramStateLifetime=10*60*1000
const receiverError='Instagram could not be connected. Return to OneCommerce and try again.'
function instagramConfig(env){
 if(!env.META_APP_ID||!env.META_APP_SECRET||!env.META_UNIFIED_LOGIN_CONFIG_ID||!env.META_REDIRECT_URI||!env.DASHBOARD_ORIGIN)throw Object.assign(Error('Instagram login is not configured.'),{status:502})
 return {appId:env.META_APP_ID,appSecret:env.META_APP_SECRET,configId:env.META_UNIFIED_LOGIN_CONFIG_ID,redirectUri:env.META_REDIRECT_URI,dashboardOrigin:env.DASHBOARD_ORIGIN.replace(/\/$/,'')}
}
function instagramRedirect(env,result){
 const url=new URL(instagramConfig(env).dashboardOrigin)
 if(url.protocol!=='https:'&&url.hostname!=='127.0.0.1'&&url.hostname!=='localhost')throw Object.assign(Error('Instagram dashboard origin is invalid.'),{status:502})
 url.searchParams.set('instagram',result)
 url.hash='channels'
 return url.toString()
}
function instagramAuthorize(config,state){
 const url=new URL('https://www.facebook.com/dialog/oauth')
 url.searchParams.set('locale','en_US')
 url.searchParams.set('client_id',config.appId)
 url.searchParams.set('config_id',config.configId)
 url.searchParams.set('redirect_uri',config.redirectUri)
 url.searchParams.set('response_type','code')
 url.searchParams.set('display','popup')
 url.searchParams.set('prompt','login')
 url.searchParams.set('state',state)
 return url.toString()
}
async function instagramFetch(path,accessToken){
 const url=new URL('https://graph.facebook.com/'+instagramGraphVersion+'/'+path)
 const response=await fetch(url,{headers:{Authorization:'Bearer '+accessToken},redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!response.ok)throw Object.assign(Error('Meta could not read the Instagram account.'),{status:502})
 return response.json()
}
async function instagramExchange(config,code){
 const url=new URL('https://graph.facebook.com/'+instagramGraphVersion+'/oauth/access_token')
 url.searchParams.set('client_id',config.appId)
 url.searchParams.set('client_secret',config.appSecret)
 url.searchParams.set('redirect_uri',config.redirectUri)
 url.searchParams.set('code',code)
 const response=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!response.ok)throw Object.assign(Error('Meta did not authorize this Instagram account.'),{status:502})
 const body=await response.json()
 if(typeof body.access_token!=='string'||!body.access_token)return Object.assign(Error('Meta did not return an Instagram access token.'),{status:502})
 return body.access_token
}
async function instagramSend(env,tenant,account,recipient,text){
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 if(typeof account!=='string'||!/^[0-9]{5,30}$/.test(account))return reply(400)
 if(typeof recipient!=='string'||!/^[0-9A-Za-z_.:-]{1,160}$/.test(recipient))return reply(400)
 if(typeof text!=='string'||!text.trim()||new TextEncoder().encode(text.trim()).length>1000)return reply(400)
 const grant=await q('SELECT grants.id,grants.encrypted FROM instagram_accounts accounts JOIN instagram_grants grants ON grants.id=accounts.grant_id WHERE accounts.account=? AND accounts.tenant=?',account,tenant).first()
 if(!grant)return reply(404)
 const token=await secure(env,'ig:'+grant.id,null,grant.encrypted)
 const url=new URL('https://graph.facebook.com/'+instagramGraphVersion+'/'+account+'/messages')
 let response
 try{
  response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({recipient:{id:recipient},message:{text:text.trim()}}),redirect:'error',signal:AbortSignal.timeout(12000)})
 }catch{return reply(502)}
 let body={}
 try{body=await response.json()}catch{}
 if(!response.ok){
  const message=body?.error?.message
  return asJSON({error:typeof message==='string'?message:'Instagram could not send this message.'},502)
 }
 if(typeof body.message_id!=='string')return asJSON({error:'Instagram did not confirm the message.'},502)
 return asJSON({sent:true,messageId:body.message_id,recipientId:body.recipient_id||recipient})
}
async function instagramManage(request,env){
 if(request.method!=='POST'||!env.CONTROL_KEY||request.headers.get('authorization')!=='Bearer '+env.CONTROL_KEY)return reply(403)
 const {command,tenant,account,ack,recipient,text}=await request.json()
 if(typeof tenant!=='string'||!/^ig-[a-f0-9]{64}$/.test(tenant))return reply(400)
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 if(command==='delete'){
  await q('DELETE FROM instagram_incoming WHERE tenant=?',tenant).run()
  await q('DELETE FROM instagram_oauth_attempts WHERE tenant=?',tenant).run()
  await q('DELETE FROM instagram_grants WHERE tenant=?',tenant).run()
  return asJSON({deleted:true})
 }
 if(command==='send')return instagramSend(env,tenant,account,recipient,text)
 if(command==='start'){
  const state=uuid(),config=instagramConfig(env)
  await q('DELETE FROM instagram_oauth_attempts WHERE expires<=?',Date.now()).run()
  await q('INSERT INTO instagram_oauth_attempts(state,tenant,expires) VALUES (?,?,?)',state,tenant,Date.now()+instagramStateLifetime).run()
  return asJSON({authorizeUrl:instagramAuthorize(config,state)})
 }
 if(command==='disconnect'){
  if(typeof account!=='string'||!/^\d{5,30}$/.test(account))return reply(400)
  const current=await q('SELECT grant_id FROM instagram_accounts WHERE account=? AND tenant=?',account,tenant).first()
  if(!current)return asJSON({accounts:[]})
  await q('DELETE FROM instagram_accounts WHERE account=? AND tenant=?',account,tenant).run()
  await q('DELETE FROM instagram_grants WHERE id=? AND NOT EXISTS(SELECT 1 FROM instagram_accounts WHERE grant_id=?)',current.grant_id,current.grant_id).run()
 }
 if(command==='ack'){
  if(!Array.isArray(ack)||!ack.length||ack.length>20||!ack.every(Number.isSafeInteger))return reply(400)
  await q('DELETE FROM instagram_incoming WHERE tenant=? AND seq IN ('+ack.map(()=>'?').join(',')+')',tenant,...ack).run()
  return asJSON({ok:true})
 }
 if(!['list','disconnect','read'].includes(command))return reply(400)
 const rows=await q('SELECT account,name,username,profile_picture_url,connected FROM instagram_accounts WHERE tenant=? ORDER BY connected DESC',tenant).all()
 const result={accounts:rows.results.map(row=>({id:row.account,name:row.name,username:row.username,profilePictureUrl:row.profile_picture_url,connected:row.connected}))}
 if(command==='read'){
  const queued=await q('SELECT seq,account,dedupe,ciphertext FROM instagram_incoming WHERE tenant=? ORDER BY seq LIMIT 20',tenant).all()
  result.batch=await Promise.all(queued.results.map(async row=>({seq:row.seq,message:JSON.parse(await secure(env,'igmsg:'+row.account+':'+row.dedupe,null,row.ciphertext))})))
 }
 return asJSON(result)
}
async function instagramSenderName(env,account,messageId){
 try{
  const row=await env.DB.prepare('SELECT grants.id,grants.encrypted FROM instagram_accounts accounts JOIN instagram_grants grants ON grants.id=accounts.grant_id WHERE accounts.account=?').bind(account).first()
  if(!row)return null
  const token=await secure(env,'ig:'+row.id,null,row.encrypted)
  const message=await instagramFetch(messageId+'?fields=from',token)
  const username=message?.from?.username
  return typeof username==='string'&&username.trim()?username.trim().slice(0,160):null
 }catch{return null}
}
async function instagramInbound(req,url,env){
 const verify=env.META_WEBHOOK_VERIFY_TOKEN
 if(!verify||!env.META_APP_SECRET)return reply(503)
 if(req.method==='GET'){
  const challenge=url.searchParams.get('hub.challenge')
  if(url.searchParams.get('hub.mode')!=='subscribe'||!challenge||challenge.length>80||url.searchParams.get('hub.verify_token')!==verify)return reply(403)
  return reply(200,challenge)
 }
 const signature=req.headers.get('x-hub-signature-256')
 if(req.method!=='POST'||!/^sha256=[a-f0-9]{64}$/i.test(signature||''))return reply(401)
 if(Number(req.headers.get('content-length'))>524288)return reply(413)
 const raw=await req.text()
 if(raw.length>524288||!await mac(env.META_APP_SECRET,raw,signature.slice(7)))return reply(401)
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 const payload=JSON.parse(raw),writes=[]
 for(const envelope of Array.isArray(payload)?payload:[payload]){
  if(envelope?.object!=='instagram')continue
  for(const entry of envelope.entry||[]){
   if(!/^\d{5,30}$/.test(String(entry?.id)))continue
   const linked=await q('SELECT tenant FROM instagram_accounts WHERE account=?',String(entry.id)).first()
   if(!linked)continue
   for(const event of entry.messaging||[]){
    const message=event?.message,text=message?.text
    if(!message?.mid||typeof text!=='string'||!text.trim()||message.is_echo||message.is_deleted||!event.sender?.id||event.sender.id===entry.id||event.recipient?.id!==entry.id)continue
    const account=String(entry.id),sender=String(event.sender.id),username=await instagramSenderName(env,account,String(message.mid))
    const record={source:'Instagram',account,sender,name:username?'@'+username:'Instagram user '+sender.slice(-6),handle:username?'@'+username:'Instagram ID · '+sender,id:String(message.mid),ts:Number(event.timestamp)||Date.now(),line:text.slice(0,4096)}
    const dedupe=await mac(env.CONTROL_KEY,record.account+':'+record.id)
    const ciphertext=await secure(env,'igmsg:'+record.account+':'+dedupe,JSON.stringify(record))
    writes.push(q('INSERT INTO instagram_incoming(tenant,account,dedupe,ciphertext) VALUES (?,?,?,?) ON CONFLICT DO NOTHING',linked.tenant,record.account,dedupe,ciphertext))
   }
  }
 }
 for(const write of writes)await write.run()
 return reply(200,'EVENT_RECEIVED')
}
async function instagramCallback(request,env){
 const url=new URL(request.url),state=url.searchParams.get('state'),code=url.searchParams.get('code')
 if(request.method!=='GET'||!state||!code||!/^[a-f0-9]{32}$/i.test(state)||code.length>4096)return new Response(receiverError,{status:400,headers})
 try{
  const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
  const attempt=await q('SELECT tenant FROM instagram_oauth_attempts WHERE state=? AND expires>?',state,Date.now()).first()
  if(!attempt)return new Response(receiverError,{status:400,headers})
  // Consume the state before the external exchange so it cannot be replayed.
  await q('DELETE FROM instagram_oauth_attempts WHERE state=?',state).run()
  const config=instagramConfig(env),accessToken=await instagramExchange(config,code)
  const assigned=await instagramFetch('me/assigned_instagram_accounts?fields=id,name,username,profile_picture_url',accessToken)
  if(!Array.isArray(assigned.data)||!assigned.data.length)throw Object.assign(Error('No professional Instagram accounts were authorized.'),{status:400})
  const accounts=assigned.data.filter(row=>row&&/^\d{5,30}$/.test(String(row.id))).map(row=>({id:String(row.id),name:String(row.name||row.username||'Instagram account').slice(0,160),username:String(row.username||'instagram-account').slice(0,160),profilePictureUrl:typeof row.profile_picture_url==='string'?row.profile_picture_url.slice(0,2048):null}))
  if(!accounts.length)throw Object.assign(Error('No valid professional Instagram accounts were returned.'),{status:400})
  for(const item of accounts){
   const existing=await q('SELECT tenant FROM instagram_accounts WHERE account=?',item.id).first()
   if(existing&&existing.tenant!==attempt.tenant)throw Object.assign(Error('This Instagram account is already linked to another store.'),{status:409})
  }
  const grant=uuid()
  await q('INSERT INTO instagram_grants(id,tenant,encrypted,created) VALUES (?,?,?,?)',grant,attempt.tenant,await secure(env,'ig:'+grant,accessToken),Date.now()).run()
  for(const item of accounts)await q('INSERT INTO instagram_accounts(account,tenant,grant_id,name,username,profile_picture_url,connected) VALUES (?,?,?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET tenant=excluded.tenant,grant_id=excluded.grant_id,name=excluded.name,username=excluded.username,profile_picture_url=excluded.profile_picture_url,connected=excluded.connected',item.id,attempt.tenant,grant,item.name,item.username,item.profilePictureUrl,Date.now()).run()
  return Response.redirect(instagramRedirect(env,'connected'),302)
 }catch(error){
  console.error('Instagram OAuth callback failed',error instanceof Error?error.message:'unknown error')
  try{return Response.redirect(instagramRedirect(env,'failed'),302)}catch{return new Response(receiverError,{status:500,headers})}
 }
}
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
  if(url.pathname==='/instagram-control')return await instagramManage(req,env)
  if(url.pathname==='/instagram/oauth/callback')return await instagramCallback(req,env)
  if(url.pathname==='/instagram/webhook')return await instagramInbound(req,url,env)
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
 if(command==='delete'){
  await q('DELETE FROM wa_incoming WHERE route IN (SELECT id FROM wa_routes WHERE tenant=?)',tenant).run()
  await q('DELETE FROM wa_routes WHERE tenant=?',tenant).run()
  await q('DELETE FROM trials WHERE tenant=?',tenant).run()
  return asJSON({deleted:true})
 }
 if(command==='pair'){
  if(!/^\d{5,30}$/.test(destination)||!/^\d{5,30}$/.test(business)||!/^[a-f0-9]{32}$/i.test(secret))return reply(400)
  if(row)return reply(409)
  const id=uuid()
  const result=await q('INSERT INTO wa_routes (id,tenant,destination,business,encrypted) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING',id,tenant,destination,business,await secure(env,'wa:'+id,secret)).run()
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
     writes.push(q('INSERT INTO wa_incoming(route,dedupe,ciphertext) VALUES (?,?,?) ON CONFLICT DO NOTHING',id,dedupe,sealed))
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
