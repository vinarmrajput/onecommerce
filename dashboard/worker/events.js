async function validSignature(body,sig,secret,hex){
 if(!sig||!secret)return false
 try{
  const encoder=new TextEncoder()
  if(hex&&!/^sha256=[a-f0-9]{64}$/i.test(sig))return false
  const bytes=hex?Uint8Array.from(sig.slice(7).match(/../g),x=>parseInt(x,16)):Uint8Array.from(atob(sig),x=>x.charCodeAt(0))
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  return await crypto.subtle.verify('HMAC',key,bytes,encoder.encode(body))
 }catch{return false}
}
function social(body){
 const out=[]
 for(const envelope of Array.isArray(body)?body:[body]){
 if(!Array.isArray(envelope?.entry))continue
 for(const entry of envelope.entry){
  if(!entry?.id)continue
  if(envelope.object==='whatsapp_business_account'){
   for(const c of entry.changes||[]){
    if(c.field!=='messages')continue
    const v=c.value
    for(const m of v.messages||[]){
     const sender=m.from_user_id||m.from
     const name=v.contacts?.find(t=>(m.from_user_id&&t.user_id===m.from_user_id)||(m.from&&t.wa_id===m.from))?.profile?.name
     const line=m.text?.body||m.interactive?.button_reply?.title||m.interactive?.list_reply?.title||m.image?.caption
     if(m.id&&sender&&typeof line==='string'&&line)out.push({source:'WhatsApp',account:v.metadata?.phone_number_id,waba:entry.id,sender,name:name||'WhatsApp customer',line,id:m.id,ts:+m.timestamp*1000})
    }
   }
  }
  if(envelope.object==='instagram')for(const msg of entry.messaging||[]){
   const m=msg.message
   if(!m?.mid||typeof m.text!=='string'||m.is_echo||m.is_deleted||!m.text||!msg.sender?.id||msg.sender.id===entry.id||msg.recipient?.id!==entry.id)continue
   out.push({source:'Instagram',account:entry.id,sender:msg.sender.id,name:'Instagram customer',line:m.text,id:m.mid,ts:+msg.timestamp})
  }
 }
 }
 return out
}
function checkout(source,account,p){
 if(!p.id||!Array.isArray(p.line_items)||p.cancelled_at||['cancelled','failed','refunded','trash'].includes(p.status))return []
 const a=p.shipping_address||p.shipping||p.billing||{}
 const address=[a.address1||a.address_1,a.address2||a.address_2,a.city,a.province||a.state,a.zip||a.postcode,a.country].filter(Boolean).join(', ')
 const name=[a.first_name,a.last_name].filter(Boolean).join(' ')||p.customer?.first_name||source+' buyer'
 const lines=p.line_items.map(x=>({sku:String(x.sku||''),qty:Number(x.quantity),name:x.title||x.name||'Item'}))
 const amount=String(p.total_price??p.total??'')
 const total=/^\d+(\.\d{1,2})?$/.test(amount)?Math.round(Number(amount)*100):null
 return [{source,account,sender:String(p.id),name,id:String(p.id),address,lines,total,currency:p.currency,
  line:source+' order #'+p.id+' · '+lines.map(l=>l.qty+' × '+l.name+' ('+l.sku+')').join(', ')+' · '+(p.currency||'')+' '+amount}]
}
function fixture(source,scenario){
 const uid=crypto.randomUUID(),sender='demo-'+uid.slice(0,6)
 const tests={
  order:['2 Indigo block print kurta M, COD','Address: 8 Rose Lane, Pune 411001'],
  change:['1 Indigo block print kurta M','Actually make it 3','COD please','Address: 12 Lotus Road, Pune 411001'],
  enquiry:['Indigo block print kurta M ka price kya hai?'],
  cancellation:['1 Indigo block print kurta M, COD','Cancel my order'],
  payment:['Payment done, please check'],
  return:['I want to return the kurta'],
  duplicate:['2 Everyday tote Black, UPI','Address: 10 Park Street, Delhi 110001']
 }
 const lines=tests[scenario]
 fail(Array.isArray(lines),'Choose a scenario.')
 if(source==='WooCommerce'||source==='Shopify'){
  const p={id:uid.slice(0,8),currency:'INR',line_items:[{sku:'MS-101',quantity:2,name:'Indigo block print kurta'}]}
  const addr={first_name:'Nila',last_name:'Verma',city:'Bengaluru'}
  if(source==='Shopify')Object.assign(p,{shipping_address:{...addr,address1:'3 Lake Lane',zip:'560001'},total_price:'2998.00'})
  else Object.assign(p,{shipping:{...addr,address_1:'3 Lake Lane',postcode:'560001'},total:'2998.00'})
  const events=checkout(source,'test',p)
  return [...events,...events]
 }
 const messages=lines.map((text,i)=>({id:uid+i,from:sender,text:{body:text},timestamp:Math.floor(Date.now()/1000)+i}))
 if(scenario==='duplicate')messages.push(messages[0])
 const events=source==='Instagram'?social({object:'instagram',entry:[{id:'test',messaging:messages.map(m=>({sender:{id:sender},recipient:{id:'test'},timestamp:m.timestamp*1000,message:{mid:m.id,text:m.text.body}}))}]}):
 social({object:'whatsapp_business_account',entry:[{id:'demo',changes:[{field:'messages',value:{metadata:{phone_number_id:'test'},messages}}]}]})
 return events.map(e=>({...e,name:'Nila Verma'}))
}
async function receive(s,events,env){
 const touched=new Set();let added=false
 let id=s.inbox.reduce((max,r)=>Math.max(max,r.id),0)
 for(const e of events){
  const key=JSON.stringify([e.source,e.account,e.id])
  if(s.inbox.some(r=>r.keys?.includes(key)))continue
  const thread=JSON.stringify([e.source,e.account,e.sender])
  const alias=s.inboxAliases?.[thread]
  let r=s.inbox.find(x=>x.thread===thread&&!x.order&&x.stage==='Open')
  if(!r){
   r={id:++id,channel:e.lines?'Website':e.source,source:e.source,thread,name:(alias?.name||e.name).slice(0,80),handle:(alias?.handle||e.handle||e.source+' · '+e.sender).slice(0,160),stage:'Open',keys:[],lines:[],times:[],at:Date.now()}
  }
  added=true;r.keys.push(key)
  r.at=Date.now()
  const ts=e.ts||r.at
  const pos=r.times.findIndex(t=>t>ts)
  const index=pos<0?r.lines.length:pos
  const directions=r.directions??=Array(r.lines.length).fill('incoming')
  r.times.splice(index,0,ts);r.lines.splice(index,0,e.line.slice(0,4096))
  directions.splice(index,0,'incoming')
  s.inbox=[r,...s.inbox.filter(x=>x!==r)]
  if(e.lines){
   const items=e.lines.map(l=>({product:s.products.find(p=>p.sku===l.sku.toUpperCase())?.id,qty:l.qty}))
   const exact=items.length&&items.every(i=>i.product&&Number.isSafeInteger(i.qty)&&i.qty>0&&i.qty<=100000)
   const sum=exact?items.reduce((a,i)=>a+s.products.find(p=>p.id===i.product).price*i.qty,0):null
   r.analysis={intent:'order',items:exact?items:[],address:e.address,method:'Other',engine:e.source,uncertain:!exact||sum!==e.total||e.currency!=='INR',website:true,expected:e.total}
  }else touched.add(r)
  ;(s.received??={})[e.source]=r.at
 }
 for(const r of touched)r.analysis=await analyse(s,r.lines,env)
 return added
}
