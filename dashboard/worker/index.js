const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff'}})
const fail=(condition,message,status=400)=>{if(!condition)throw Object.assign(Error(message),{status})}
const dbGet=(db,owner,id)=>db.prepare('SELECT * FROM stores WHERE owner=? AND id=?').bind(owner,id).first()
function pack(s){
 const body=JSON.stringify(s)
 fail(new TextEncoder().encode(body).length<1800000,'Pilot store capacity reached. Export records before continuing.',413)
 return body
}
async function insertStore(db,owner,s){
 const sql=s.demo?'INSERT INTO stores(owner,id,pilot,name,body) VALUES (?,1,?,?,?) ON CONFLICT DO NOTHING':'INSERT INTO stores(owner,id,pilot,name,body) SELECT ?,COALESCE(MAX(id),1)+1,?,?,? FROM stores WHERE owner=? RETURNING id'
 const q=db.prepare(sql).bind(owner,crypto.randomUUID(),s.name,pack(s),...(s.demo?[]:[owner]))
 if(s.demo){await q.run();return 1}
 return (await q.first()).id
}
async function commit(db,rec,s){
 const result=await db.prepare('UPDATE stores SET name=?,body=?,revision=revision+1 WHERE owner=? AND id=? AND revision=?').bind(s.name,pack(s),rec.owner,rec.id,rec.revision).run()
 fail(result.meta.changes===1,'New changes arrived. Refresh before saving.',409)
 rec.revision++
}
const providers=['WhatsApp','Instagram','Shopify','WooCommerce']
const publicPage=(name)=>new Response(assets['/'+name],{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'"}})
const reviewMode=env=>env.REVIEW_MODE===true||env.REVIEW_MODE==='true'
const indexPage=env=>new Response(assets['/index.html'].replace('data-review-mode="full"',`data-review-mode="${reviewMode(env)?'instagram':'full'}"`),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; object-src 'none'; base-uri 'none'; form-action 'self'"}})

async function deleteBrowserData(req,env){
 fail(req.method==='POST'&&req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'),'Invalid deletion request.',405)
 const form=new URLSearchParams(await req.text())
 fail(form.get('confirm')==='on','Please confirm that you want to delete this browser session data.',400)
 fail(req.headers.get('cookie')?.split(';').some(x=>x.trim().startsWith('onecommerce_session=')),'Open this page in the same browser used for OneCommerce.',400)
 const owner=req.headers.get('oai-authenticated-user-id')
 fail(owner,'No OneCommerce browser session was found.',400)
 const {results}=await env.DB.prepare('SELECT * FROM stores WHERE owner=?').bind(owner).all()
 if(env.CALLBACK_KEY&&env.RECEIVER_ORIGIN){
  for(const rec of results){
   await instagramRelay(env,rec,'delete')
   await waRelay(env,rec,'delete')
  }
 }
 await env.DB.prepare('DELETE FROM stores WHERE owner=?').bind(owner).run()
 return new Response('<!doctype html><meta charset="utf-8"><title>Data deleted</title><main style="font:16px system-ui;max-width:640px;margin:12vh auto;padding:24px"><h1>Your OneCommerce data was deleted</h1><p>The records and connected provider data associated with this browser session have been removed.</p><p>You can close this page.</p></main>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Clear-Site-Data':'"cookies"'}})
}

function links(env){
 const rows=JSON.parse(env.CHANNELS_JSON||'[]')
 return rows.filter(x=>providers.includes(x.channel)&&x.account&&x.store&&x.secret&&rows.filter(y=>y.account===x.account&&y.channel===x.channel).length===1)
}
async function serveStore(req,env,id){
 const owner=req.headers.get('oai-authenticated-user-id'),db=env.DB
 fail(owner,'Please sign in.',401)
 fail(['GET','POST'].includes(req.method),'Unsupported method.',405)
 const clientVersion=new URL(req.url).searchParams.get('revision')
 if(req.method==='GET'&&clientVersion){
  const current=await db.prepare('SELECT revision FROM stores WHERE owner=? AND id=?').bind(owner,id).first()
  fail(current,'Store not found.',404)
  if(current.revision===Number(clientVersion))return json({revision:current.revision})
 }
 let rec=await dbGet(db,owner,id)
 if(!rec&&id===1&&req.method==='GET'){
  if(reviewMode(env)){
   rec=await db.prepare('SELECT * FROM stores WHERE owner=? AND id>1 ORDER BY id DESC LIMIT 1').bind(owner).first()
   if(rec)id=rec.id
   else{id=await insertStore(db,owner,prime(blank('Instagram Review Store','Merchant')));rec=await dbGet(db,owner,id)}
  }else{
   await insertStore(db,owner,prime(seed()))
   rec=await dbGet(db,owner,id)
  }
 }
 fail(rec,'Store not found.',404)
 let s=JSON.parse(rec.body)
 if(req.method==='POST'){
  fail(req.headers.get('X-OneCommerce')==='store'&&req.headers.get('content-type')?.startsWith('application/json'),'Invalid request.',403)
  const text=await req.text()
  fail(text.length<600000,'Request too large.',413)
  const {action,data,revision}=JSON.parse(text)
  fail(data&&typeof data==='object','Missing data.')
  if(action==='create'){
   s=prime(blank(data.name,data.owner))
   id=await insertStore(db,owner,s)
   rec=await dbGet(db,owner,id)
  }else{
   fail(revision===rec.revision,'This store changed. Refresh before saving.',409)
   if(action==='pilot'){
    fail(!s.demo&&providers.includes(data.channel),'Select a business store.')
    if(data.on)fail(links(env).some(x=>x.store===rec.pilot&&x.channel===data.channel),'Provider setup required.')
    ;(s.enabled??={})[data.channel]=!!data.on
   }else if(action==='ai'){
    fail(!data.on||env.OPENAI_API_KEY,'AI is unavailable.')
    s.ai=!!data.on
   }else if(action==='simulate'){
    fail(s.demo&&providers.includes(data.channel),'Use the demo store for tests.')
    const events=fixture(data.channel,data.scenario)
    await receive(s,events,env)
   }else if(['sample','dismiss','reply','approve','alias'].includes(action))handleInbox(s,action,data)
   else{
    change(s,action,data)
    if(action==='order'&&data.ticket){
     const r=s.inbox.find(x=>x.id===data.ticket)
     fail(r&&!r.order&&r.stage==='Open','This conversation was already processed.')
     r.order=s.orders[0].id
    }
   }
   await commit(db,rec,s)
  }
 }
 const {results:stores}=await db.prepare('SELECT id,name,(id=1) AS demo FROM stores WHERE owner=? ORDER BY id DESC').bind(owner).all()
 const setups=links(env).filter(x=>x.store===rec.pilot).map(x=>x.channel)
 return json({id,store:s,stores,revision:rec.revision,account:req.headers.get('oai-authenticated-user-email')||'Signed in',pilot:rec.pilot,setups,aiAvailable:!!env.OPENAI_API_KEY})
}
async function hook(req,env,route){
 const meta=route==='meta'
 if(meta&&req.method==='GET'){
  const params=new URL(req.url).searchParams
  fail(env.META_VERIFY_TOKEN&&params.get('hub.verify_token')===env.META_VERIFY_TOKEN&&params.get('hub.mode')==='subscribe','Denied.',403)
  return new Response(params.get('hub.challenge'),{headers:{'Content-Type':'text/plain','Cache-Control':'no-store'}})
 }
 fail(req.method==='POST','Unsupported method.',405)
 const raw=await req.text()
 fail(raw.length<=512000,'Event too large.',413)
 const configs=links(env)
 const channel=route==='shopify'?'Shopify':'WooCommerce'
 const target=route==='shopify'?req.headers.get('x-shopify-shop-domain'):req.headers.get('x-wc-webhook-source')
 const candidates=configs.filter(x=>meta?['Instagram','WhatsApp'].includes(x.channel):x.channel===channel&&x.account===target)
 const signature=req.headers.get(meta?'x-hub-signature-256':route==='shopify'?'x-shopify-hmac-sha256':'x-wc-webhook-signature')
 const verified=[]
 for(const x of candidates)if(await validSignature(raw,signature,x.secret,meta))verified.push(x)
 fail(verified.length,'Invalid signature.',401)
 const topic=req.headers.get(route==='shopify'?'x-shopify-topic':'x-wc-webhook-topic')
 if(!meta&&topic!==(route==='shopify'?'orders/create':'order.created'))return json({received:true})
 const payload=JSON.parse(raw)
 const events=meta?social(payload):checkout(channel,target,payload)
 for(const x of verified){
  const batch=events.filter(e=>e.account===x.account&&e.source===x.channel&&(!x.waba||x.waba===e.waba))
  if(!batch.length)continue
  const rec=await env.DB.prepare('SELECT * FROM stores WHERE pilot=?').bind(x.store).first()
  if(!rec||rec.id===1)continue
  const s=JSON.parse(rec.body)
  if(!s.enabled?.[x.channel])continue
  if(await receive(s,batch,env))await commit(env.DB,rec,s)
 }
 return json({received:true})
}
export default {async fetch(req,env){
 try{
  const path=new URL(req.url).pathname
  if((path==='/'||path==='/index.html')&&req.method==='GET')return indexPage(env)
  if(path==='/privacy-policy'&&req.method==='GET')return publicPage('privacy-policy.html')
  if(path==='/data-deletion'&&req.method==='GET')return publicPage('data-deletion.html')
  if(path==='/api/data-deletion')return await deleteBrowserData(req,env)
  if(path==='/api/health/channel')return await channelHealth(req,env)
  const wa=path.match(/^\/api\/whatsapp\/(\d+)$/)
  if(wa)return await waLink(req,env,+wa[1])
  if(path==='/api/trial')return await testConnection(req,env)
  const instagram=path.match(/^\/api\/instagram\/(\d+)$/)
  if(instagram)return await instagramLink(req,env,Number(instagram[1]))
  const endpoint=path.match(/^\/webhooks\/(meta|shopify|woo)$/)
  if(endpoint)return await hook(req,env,endpoint[1])
  const api=path.match(/^\/api\/stores\/(\d+)$/)
  if(api)return await serveStore(req,env,Number(api[1]))
  const name=path==='/'?'/index.html':path
  if(!Object.hasOwn(assets,name))return new Response('Not found',{status:404})
  const ext=name.split('.').pop()
  const mime={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2',svg:'image/svg+xml'}
  return new Response(ext==='woff2'?Uint8Array.from(atob(assets[name]),c=>c.charCodeAt(0)):assets[name],{headers:{
   'Content-Type':mime[ext]||'text/plain','Cache-Control':'private, max-age=0, must-revalidate','X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; object-src 'none'; base-uri 'none'; form-action 'self'"
  }})
 }catch(e){
  const known=[400,401,403,404,405,409,413,502].includes(e.status)
  if(!known)console.error('Unexpected request error',e.name,e.stack?.split('\n')[1]?.slice(0,110))
  return json({error:known?e.message:'Unable to process this request. Try again.'},known?e.status:500)
 }
}}
