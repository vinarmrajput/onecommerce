export const channels=['WhatsApp','Instagram','Website','In-store','Other']
export const methods=['UPI','Cash','Card','Bank transfer','COD','Other']
export const phases=['Processing','Packed','Shipped','Delivered','Cancelled','Returned']
export const categories=['Shipping','Stock purchases','Packaging','Marketing','Rent','Payroll','Other']
export const dateKey=(d=new Date())=>new Date(+d+19800000).toISOString().slice(0,10)
export const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
export const active=o=>!['Cancelled','Returned'].includes(o.status)
export const paid=o=>o.payments.reduce((a,b)=>a+b.amount,0)
export const due=o=>(active(o)?o.total:0)-paid(o)
export const payState=o=>!active(o)?(paid(o)?'Refund due':o.payments.length?'Refunded':'Voided'):!due(o)?'Paid':paid(o)?'Partial':'Pending'
export const ref=n=>'#OC-'+n
export const nameOf=p=>p.name+(p.variant?' · '+p.variant:'')
export const amounts=(items,shipping,discount)=>items.reduce((a,b)=>a+b.qty*b.price,0)+shipping-discount
