import assert from 'node:assert/strict'
import {prime,handleInbox,readTicket} from '../dashboard/web/inbox.js'
import {seed} from '../dashboard/web/seed.js'
import {payState} from '../dashboard/web/model.js'
import {change} from '../dashboard/web/business.js'
const s=prime(seed())
const [ig,wa,missing,enquiry]=s.inbox
assert.equal(readTicket(s,ig).total,299800)
assert.equal(readTicket(s,wa).total,339800)
assert.equal(readTicket(s,enquiry).status,'Enquiry')
assert.throws(()=>handleInbox(s,'approve',missing))
handleInbox(s,'reply',missing)
assert.equal(readTicket(s,missing).status,'Ready')
for (const ticket of [ig,wa,missing]){
 const n=s.orders.length
 const stock=s.products.reduce((a,b)=>a+b.stock,0)
 const items=readTicket(s,ticket).items
 handleInbox(s,'approve',ticket)
 assert.equal(s.orders.length,n+1)
 assert.equal(s.orders[0].id,ticket.order)
 assert.equal(payState(s.orders[0]),'Pending')
 assert.equal(s.products.reduce((a,b)=>a+b.stock,0),stock-items.reduce((a,b)=>a+b.qty,0))
 assert.throws(()=>handleInbox(s,'approve',ticket))
 change(s,'transition',{id:ticket.order,status:'Cancelled'})
 assert.equal(s.products.reduce((a,b)=>a+b.stock,0),stock)
}
for(const channel of ['Instagram','WhatsApp']){
 handleInbox(s,'sample',{channel})
 const id=s.inbox[0].id
 handleInbox(s,'sample',{channel})
 assert.equal(s.inbox[0].id,id)
 assert.equal(readTicket(s,s.inbox[0]).status,'Ready')
}
console.log('Both channels passed order, deduplication, payment, stock and cancellation checks.')
