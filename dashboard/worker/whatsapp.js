// OneCommerce owner setup for a number already provisioned with the Cloud API.
// Management credentials are used in the current request only. No number registration,
// phone migration, replies, template messages or historical data requests.
async function waRelay(env,rec,command,fields={}){
 fail(env.CALLBACK_KEY,'The WhatsApp receiver is unavailable.',502)
 const tenant='wa-'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(rec.pilot))),x=>x.toString(16).padStart(2,'0')).join('')
 const res=await receiverRequest('WhatsApp '+command,receiverOrigin(env)+'/live-control',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.CALLBACK_KEY},body:JSON.stringify({command,tenant,...fields})})
 return res.json()
}
async function waVerify(d){
 const {business,destination,secret,access}=d
 fail([business,destination].every(v=>typeof v==='string'&&/^\d{5,30}$/.test(v)),'Use the two numeric IDs from WhatsApp API Setup.')
 fail(typeof access==='string'&&/^\S{30,4096}$/.test(access)&&typeof secret==='string'&&/^[a-f0-9]{32}$/i.test(secret),'Check your Meta access token and app secret.')
 const enc=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const proof=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(access))),b=>b.toString(16).padStart(2,'0')).join('')
 const url=new URL('https://graph.facebook.com/v25.0/'+business+'/phone_numbers')
 url.searchParams.set('fields','id,display_phone_number,verified_name,platform_type')
 url.searchParams.set('limit','100')
 url.searchParams.set('appsecret_proof',proof)
 let res
 try{res=await fetch(url,{headers:{Authorization:'Bearer '+access},redirect:'manual',signal:AbortSignal.timeout(12000)})}
 catch{fail(false,'Meta could not be reached. Please reconnect later.',502)}
 fail(res.ok,'Meta could not verify this account. Check the app, account ID and WhatsApp management permission.')
 const phone=(await res.json()).data?.find(p=>p.id===destination)
 fail(phone,'That number ID was not found on this WhatsApp account.')
 fail(phone.platform_type==='CLOUD_API','This number is not enabled for Cloud API. Keep the phone app active and check coexistence eligibility.')
 return {number:phone.display_phone_number,name:phone.verified_name||''}
}
async function waLink(req,env,id){
 const owner=req.headers.get('oai-authenticated-user-id')
 fail(owner,'Please sign in.',401)
 fail(req.method==='POST'&&req.headers.get('content-type')==='application/json'&&req.headers.get('x-onecommerce')==='whatsapp','Invalid request.',403)
 const rec=await dbGet(env.DB,owner,id)
 fail(rec&&rec.id!==1,'Choose a business store first.',404)
 const d=await req.json(),s=JSON.parse(rec.body)
 fail(!s.demo,'Choose a business store first.')
 const route=s.whatsapp?.route
 let data
 if(d.action==='pair'){
  fail(!route&&!links(env).some(x=>x.channel==='WhatsApp'&&x.store===rec.pilot),'This store already has a WhatsApp connection.')
  fail(d.authorized===true,'Confirm your authorization to receive messages.')
  const phone=await waVerify(d)
  data=await waRelay(env,rec,'pair',{business:d.business,destination:d.destination,secret:d.secret})
  s.whatsapp={route:data.id,number:phone.number,name:phone.name,verified:null,received:null}
  ;(s.enabled??={}).WhatsApp=true
  try{await commit(env.DB,rec,s)}catch(e){
   await waRelay(env,rec,'drop',{route:data.id})
   throw e
  }
 }else if(d.action==='disconnect'){
  fail(route&&route===d.route,'Refresh the connection first.')
  await waRelay(env,rec,'drop',{route})
  delete s.whatsapp
  s.enabled.WhatsApp=false
  await commit(env.DB,rec,s)
  return json({paired:false})
 }else{
  fail(['info','sync'].includes(d.action),'Unknown action.')
  if(!route)return json({paired:false})
  data=await waRelay(env,rec,d.action==='sync'?'read':'info')
  fail(data.paired&&data.id===route,'Connection unavailable. Check the linked number.',409)
  const batch=data.batch||[]
  const added=batch.length&&await receive(s,batch.map(x=>x.message),env)
  if(added||data.verified!==s.whatsapp.verified||data.received!==s.whatsapp.received){
   Object.assign(s.whatsapp,{verified:data.verified,received:data.received})
   await commit(env.DB,rec,s)
  }
  // Ack only after durable storage. Replays are deduplicated by provider message ID.
  if(batch.length)await waRelay(env,rec,'ack',{route,ack:batch.map(x=>x.seq)})
 }
 return json({paired:true,revision:rec.revision,number:s.whatsapp.number,name:s.whatsapp.name,url:receiverOrigin(env)+'/whatsapp/'+data.id,verify:data.token,verified:data.verified,received:data.received})
}
