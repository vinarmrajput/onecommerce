// Instagram OAuth is initiated only by an authenticated store owner. The public
// receiver owns OAuth state and encrypted Meta grants; the dashboard stores only
// a display-safe profile snapshot for the organizer UI.
async function instagramTenant(pilot){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pilot))
 return 'ig-'+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
}
async function instagramRelay(env,rec,command,fields={}){
 fail(env.CALLBACK_KEY,'The Instagram receiver is unavailable.',502)
 const tenant=await instagramTenant(rec.pilot)
 const response=await receiverRequest('Instagram '+command,receiverOrigin(env)+'/instagram-control',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.CALLBACK_KEY},body:JSON.stringify({command,tenant,...fields})})
 try{return await response.json()}catch{fail(false,'The Instagram receiver returned an invalid response.',502)}
}
function instagramProfiles(accounts){
 if(!Array.isArray(accounts))return []
 return accounts.filter(account=>account&&/^\d{5,30}$/.test(String(account.id))).map(account=>({id:String(account.id),name:String(account.name||account.username||'Instagram account').slice(0,160),username:String(account.username||'instagram-account').slice(0,160),profilePictureUrl:typeof account.profilePictureUrl==='string'?account.profilePictureUrl.slice(0,2048):null,connected:Number(account.connected)||Date.now()}))
}
async function instagramLink(req,env,id){
 const owner=req.headers.get('oai-authenticated-user-id')
 fail(owner,'Please sign in.',401)
 fail(req.method==='POST'&&req.headers.get('content-type')==='application/json'&&req.headers.get('x-onecommerce')==='instagram','Invalid request.',403)
 const rec=await dbGet(env.DB,owner,id)
 fail(rec&&rec.id!==1,'Choose a business store first.',404)
 const data=await req.json(),s=JSON.parse(rec.body)
 fail(!s.demo,'Choose a business store first.')
 if(data.action==='start'){
  const result=await instagramRelay(env,rec,'start')
  return json({authorizeUrl:result.authorizeUrl})
 }
 if(data.action==='send'){
  fail(typeof data.ticket==='number'&&Number.isSafeInteger(data.ticket),'Conversation is no longer available.')
  const ticket=s.inbox.find(row=>row.id===data.ticket)
  fail(ticket?.thread,'Conversation is no longer available.')
  let thread
  try{thread=JSON.parse(ticket.thread)}catch{thread=null}
  const [source,account,recipient]=Array.isArray(thread)?thread:[]
  fail(source==='Instagram'&&/^\d{5,30}$/.test(String(account))&&typeof recipient==='string'&&recipient.length<=160,'Instagram recipient is unavailable.')
  const text=String(data.text??'').trim()
  fail(text&&new TextEncoder().encode(text).length<=1000,'Write a message up to 1,000 bytes.')
  const result=await instagramRelay(env,rec,'send',{account:String(account),recipient,text})
  const at=Date.now()
  ticket.lines.push(text)
  ;(ticket.times??=[]).push(at)
  ;(ticket.directions??=Array(ticket.lines.length-1).fill('incoming')).push('outgoing')
  ticket.at=at
  await commit(env.DB,rec,s)
  return json({sent:true,messageId:result.messageId,revision:rec.revision})
 }
 if(data.action==='disconnect'){
  fail(typeof data.account==='string'&&/^\d{5,30}$/.test(data.account),'Refresh the Instagram connection first.')
  await instagramRelay(env,rec,'disconnect',{account:data.account})
 }else fail(data.action==='sync'||data.action==='info','Unknown Instagram action.')
 const result=await instagramRelay(env,rec,data.action==='sync'?'read':'list')
 const profiles=instagramProfiles(result.accounts)
 const batch=result.batch||[]
 const added=batch.length&&await receive(s,batch.map(item=>item.message),env)
 if(JSON.stringify(s.instagram||[])!==JSON.stringify(profiles)||Boolean(s.enabled?.Instagram)!==Boolean(profiles.length)){
  s.instagram=profiles
  ;(s.enabled??={}).Instagram=profiles.length>0
  await commit(env.DB,rec,s)
 }
 else if(added)await commit(env.DB,rec,s)
 // The receiver deletes only after the private store commits. Provider IDs dedupe replays.
 if(batch.length)await instagramRelay(env,rec,'ack',{ack:batch.map(item=>item.seq)})
 return json({accounts:profiles,connected:profiles.length>0,revision:rec.revision})
}
