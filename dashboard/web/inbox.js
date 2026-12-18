import {parseMessage} from './capture.js'
import {dateKey,amounts,nameOf} from './model.js'
import {change,check} from './business.js'
const samples=[
 ['Instagram','Tara Verma','@tara.v','2 Indigo block print kurta M, COD','Address: 42 Lotus Lane, Pune 411001','Thanks!'],
 ['WhatsApp','Nisha Shah','Nisha Shah','1 Linen co-ord set Sage L, 1 Pearl drop earrings Gold','Address: 15 Rose Park, Mumbai 400001','UPI please'],
 ['WhatsApp','Manya Joshi','Manya Joshi','1 Cotton midi dress Ivory S','COD please'],
 ['Instagram','Aarav Sen','@aarav.s','Are there any Everyday totes left?'],
 ['WhatsApp','Mira Das','Mira Das','1 Chanderi dupatta Teal, COD','Address: 9 Garden Road, Chennai 600001'],
 ['Instagram','Sonia Kapoor','@sonia.k','2 Everyday tote Black, UPI','Address: 2 Park Avenue, Bengaluru 560001']
]
export function sampleTicket(index,id=index+1){
 const [channel,name,handle,...lines]=samples[index]
 return {id,name,handle,channel,lines,at:Date.now()-index*510000-95000,stage:'Open'}
}
export function prime(s){
 s.inbox=s.demo?[0,1,2,3].map(i=>sampleTicket(i)):[]
 return s
}
export function readTicket(s,r){
 const text=r.lines.join('\n')
 const {items}=r.analysis||parseMessage(text,s.products)
 const method=r.analysis?.method||(/\bcod\b|cash on delivery/i.test(text)?'COD':/\bupi\b/i.test(text)?'UPI':'Other')
 const address=r.analysis?.address||text.match(/address:\s*([^\n]+)/i)?.[1]||''
 const matches=items.map(i=>({...i,...s.products.find(p=>p.id===i.product)}))
 const total=amounts(matches,0,0)
 const stock=matches.every(p=>p.stock>=matches.filter(i=>p.id===i.id).reduce((a,b)=>a+b.qty,0))
 const status=r.order?'Confirmed':r.stage==='Closed'?'Dismissed':r.analysis&&r.analysis.intent!=='order'?r.analysis.intent:!r.analysis&&text.includes('?')?'Enquiry':r.analysis?.uncertain||r.analysis?.website&&r.analysis.expected!==total?'Review':!matches.length?'Check item':!stock?'Low stock':!address?'Needs address':method==='Other'&&!r.analysis?.website?'Needs payment':'Ready'
 return {status,total,matches,items,method,address,stock,text}
}
export const actionable=(s,r)=>!r.order&&r.stage!=='Closed'&&readTicket(s,r).status!=='Enquiry'
export function handleInbox(s,action,d){
 check(s.demo||!['sample','reply'].includes(action),'This test is only available in the demo store.')
 const r=s.inbox.find(x=>x.id===d.id)
 if(action==='sample'){
   const i=d.channel==='Instagram'?5:4
   const open=s.inbox.find(x=>x.name===samples[i][1]&&!x.order&&x.stage==='Open')
   if(open){open.at=Date.now();s.inbox=[open,...s.inbox.filter(x=>x!==open)];return}
   const fresh=sampleTicket(i,Math.max(0,...s.inbox.map(x=>x.id))+1)
   fresh.at=Date.now();s.inbox.unshift(fresh);return
 }
 if(action==='alias'){
  check(r&&r.thread,'This customer conversation is no longer available.')
  const name=String(d.name??'').trim(),handle=String(d.handle??'').trim()
  check(name&&name.length<=80,'Enter a customer name up to 80 characters.')
  check(handle.length<=160,'Please shorten the Instagram handle.')
  ;(s.inboxAliases??={})[r.thread]={name,handle}
  r.name=name
  if(handle)r.handle=handle
  return
 }
 check(r&&!r.order,'Order already processed.')
 if(action==='dismiss'){r.stage=r.stage==='Closed'?'Open':'Closed';return}
 const draft=readTicket(s,r)
 if(action==='reply'){
   check(draft.status==='Needs address','This draft has changed.')
   r.lines.push('Address: 11 Jasmine Street, Delhi 110001');r.at=Date.now();return
 }
 check(action==='approve'&&draft.status==='Ready','Resolve the missing details first.')
 const customer=r.thread?null:s.customers.find(c=>c.name===r.name)
 change(s,'order',{date:dateKey(),buyer:{name:r.name,address:draft.address},customer:customer?.id,channel:r.channel,address:draft.address,items:draft.items,method:draft.method,shipping:0,discount:0,amount:0,notes:'Reviewed from '+r.channel+' conversation · '+r.handle})
 r.order=s.orders[0].id
}
