// This endpoint is scoped to the authenticated user and never writes a store.
const receiverOrigin=env=>{if(!env.RECEIVER_ORIGIN)throw Object.assign(Error('The production receiver is not configured.'),{status:502});return env.RECEIVER_ORIGIN.replace(/\/$/,'')}
async function testConnection(req,env){
 const owner=req.headers.get('oai-authenticated-user-id')
 fail(owner,'Sign in first.',401)
 fail(req.method==='POST'&&req.headers.get('x-onecommerce')==='trial'&&req.headers.get('content-type')==='application/json','Invalid request.',403)
 fail(env.CALLBACK_KEY,'Connection testing is unavailable.')
 const {action,source,destination,secret}=await req.json()
 return executeTrial(owner,env,{action,source,destination,secret})
}
// Never follow redirects carrying control credentials. Some Worker runtimes only support manual and follow.
async function receiverRequest(stage,url,options={}){
 let res
 try{
  res=await fetch(url,{...options,redirect:'manual',signal:AbortSignal.timeout(12000)})
 }catch(e){
  const reason=e.name==='TimeoutError'?'timed out':'could not reach the receiver'
  fail(false,'Connection check '+reason+' during '+stage+'. Please retry.',502)
 }
 if(!res.ok){
  let detail=''
  try{detail=(await res.clone().json()).error||''}catch{}
  fail(false,detail||'Receiver returned HTTP '+res.status+' during '+stage+'. Please retry.',502)
 }
 return res
}
async function executeTrial(owner,env,{action,source,destination,secret}){
 const test=action==='diagnostic'
 fail(['start','status','end','diagnostic'].includes(action),'Unknown test.')
 if(test||action==='start')fail(['WhatsApp','Instagram'].includes(source),'Choose a channel.')
 if(action==='start')fail(/^\d{5,30}$/.test(destination)&&/^[a-f0-9]{32}$/i.test(secret),'Check the account ID and 32-character Meta app secret.')
 const enc=new TextEncoder(),toHex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('')
 const tenant=toHex(await crypto.subtle.digest('SHA-256',enc.encode(test?'diagnostic:'+crypto.randomUUID():'trial:'+owner)))
 async function command(action,fields={}){
  const res=await receiverRequest(action,receiverOrigin(env)+'/control',{method:'POST',headers:{Authorization:'Bearer '+env.CALLBACK_KEY,'Content-Type':'application/json'},body:JSON.stringify({tenant,action,...fields})})
  try{return await res.json()}catch{fail(false,'Unexpected response during '+action+'. Please retry.',502)}
 }
 let trial
 if(test){
  const dest='111111111111',key=crypto.randomUUID().replaceAll('-','')
  const start=await command('start',{source,destination:dest,secret:key})
  try{
   const path=receiverOrigin(env)+'/meta/'+start.id
   const check=await receiverRequest('verification',path+'?hub.mode=subscribe&hub.challenge=273541&hub.verify_token='+start.token)
   fail(check.ok&&await check.text()==='273541','The verification challenge failed.')
   const body=JSON.stringify(source==='Instagram'?[{object:'instagram',entry:[{id:dest,messaging:[{recipient:{id:dest},sender:{id:'demo'},message:{mid:start.id,text:start.phrase}}]}]}]:{object:'whatsapp_business_account',entry:[{id:'sample',changes:[{field:'messages',value:{metadata:{phone_number_id:dest},messages:[{id:start.id,from_user_id:'US.demo',text:{body:start.phrase}}]}}]}]})
   const hmac=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign'])
   const signature='sha256='+toHex(await crypto.subtle.sign('HMAC',hmac,enc.encode(body)))
   const result=await receiverRequest('sample delivery',path,{method:'POST',body,headers:{'Content-Type':'application/json','x-hub-signature-256':signature}})
   fail(result.ok,'Test delivery failed.')
   trial=await command('status')
   fail(trial.matched===start.phrase,'No matching test message received.')
  }finally{await command('end').catch(()=>console.warn('Sample cleanup deferred to expiry'))}
 }else trial=await command(action,action==='start'?{source,destination,secret}:{})
 if(!trial.active)return json({active:false})
 const {id,phrase,verified,received,expires,token,matched}=trial
 const response={active:true,source:trial.source,test,phrase,verified,received,expires,token,url:receiverOrigin(env)+'/meta/'+id}
 if(matched&&matched===phrase){
  const products=seed().products
  const draft=interpret([matched.replace(/^OC-[A-F0-9]{8} /,'')],products)
  response.lines=draft.items.map(i=>{
   const p=products.find(p=>p.id===i.product)
   return {title:nameOf(p),qty:i.qty,total:i.qty*p.price}
  })
  response.payment=draft.method
 }
 return json(response)
}


// Independent release verification. The scoped service proof cannot read or change a customer store or live trial.
async function channelHealth(req,env){
 const source=req.headers.get('x-channel')
 const expiry=Number(req.headers.get('x-check-time'))
 const signature=req.headers.get('x-check-signature')
 fail(req.method==='POST'&&env.CALLBACK_KEY&&['WhatsApp','Instagram'].includes(source)&&Math.abs(Date.now()-expiry)<90000&&await validSignature('health:'+source+':'+expiry,signature,env.CALLBACK_KEY,true),'Forbidden.',403)
 const demo=prime(seed())
 await receive(demo,fixture(source,'order'),{})
 const simulated=readTicket(demo,demo.inbox[0])
 const result=await executeTrial(null,env,{action:'diagnostic',source})
 const x=await result.json()
 return json({source,demo:simulated.status,verified:!!x.verified,received:!!x.received,qty:x.lines?.[0]?.qty,total:x.lines?.[0]?.total,payment:x.payment})
}
