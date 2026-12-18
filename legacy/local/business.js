import {dateKey,shift,channels,methods,phases,categories,due,ref,amounts} from './public/model.js'
export function check(condition,message){
  if(!condition) throw Object.assign(new Error(message),{status:400})
}
function str(v,max=120,required=false){
  const s=String(v??'').trim()
  check(!required||s,'Fill in the required fields.')
  check(s.length<=max,'Please shorten the text to '+max+' characters.')
  return s
}
function int(n,low=0,max=1e11){
  check(Number.isSafeInteger(n)&&n>=low&&n<=max,'Check prices, quantities and amounts.')
  return n
}
function pick(v,list){check(list.includes(v),'Choose a valid option.');return v}
function find(list,id){const record=list.find(r=>r.id===id);check(record,'Record no longer available.');return record}
function day(value){
  check(/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&shift(value,0)===value&&value<=dateKey(),'Choose a valid date up to today.')
  return value
}
export function blank(name,owner){
  return {name:str(name,45,true),owner:str(owner,45,true),contact:'',products:[],customers:[],orders:[],expenses:[],moves:[],demo:false}
}
function customer(s,d){
  const name=str(d.name,80,true),phone=str(d.phone,24),address=str(d.address,500)
  const key=phone.replace(/\D/g,'').slice(-10)
  if(phone){
    check(/^[\d +()-]{7,24}$/.test(phone)&&key.length>=7,'Enter a valid phone number.')
    check(!s.customers.some(c=>c.id!==d.id&&c.phone.replace(/\D/g,'').slice(-10)===key),'This phone belongs to an existing customer. Select their profile.')
  }
  let c
  if(d.id) c=find(s.customers,d.id)
  else { c={id:s.customers.length+1,date:dateKey()};s.customers.unshift(c) }
  return Object.assign(c,{name,phone,address})
}
function move(s,p,qty,reason){
  int(p.stock+qty,0,1e8)
  p.stock+=qty
  s.moves.unshift({product:p.id,qty,stock:p.stock,reason,time:Date.now()})
}
function product(s,d){
  const sku=str(d.sku,50,true).toUpperCase()
  check(!s.products.some(p=>p.id!==d.id&&p.sku===sku),'This SKU already exists. Use a unique SKU for each variant.')
  let p
  if(d.id) p=find(s.products,d.id)
  else {p={id:s.products.length+1,stock:0};s.products.unshift(p)}
  Object.assign(p,{name:str(d.name,100,true),variant:str(d.variant,90),sku,price:int(d.price,1),low:int(d.low,0,1e7)})
  const qty=int(d.stock,0,1e8)-p.stock
  if(qty) move(s,p,qty,d.id?str(d.reason,160)||'Stock adjustment':'Opening stock')
}
function payment(o,d){
  const balance=due(o)
  check(balance,'No balance outstanding.')
  const amount=int(d.amount,1,Math.abs(balance))*(balance<0?-1:1)
  const date=day(d.date||dateKey())
  check(date>=o.date&&date>=(o.payments.at(-1)?.date||o.date),'Payment date must be on or after the order and previous payments.')
  o.payments.push({amount,method:pick(d.method,methods),date,note:str(d.note,140)})
}
function order(s,d){
  check(Array.isArray(d.items)&&d.items.length&&d.items.length<=100,'Add between 1 and 100 items.')
  const id=(s.orders[0]?.id||1000)+1
  const items=d.items.map(i=>{
    const p=find(s.products,i.product)
    const qty=int(i.qty,1,100000)
    check(p.stock>=qty,'Insufficient stock for '+p.sku+'. Only '+p.stock+' available.')
    move(s,p,-qty,ref(id))
    const {sku,price,name,variant}=p
    return {product:p.id,sku,price,name,variant,qty}
  })
  const cust=d.customer?find(s.customers,d.customer):customer(s,{...d.buyer,id:undefined})
  const shipping=int(d.shipping),discount=int(d.discount),total=int(amounts(items,shipping,discount),1)
  const o={id,date:day(d.date),time:Date.now(),channel:pick(d.channel,channels),customer:cust.id,buyer:cust.name,phone:cust.phone,address:str(d.address,500),
    items,shipping,discount,total,status:'Processing',notes:str(d.notes,700),method:pick(d.method,methods),payments:[],events:[{name:'Order created',time:Date.now()}]}
  if(int(d.amount))payment(o,{amount:d.amount,method:d.method,date:d.date})
  s.orders.unshift(o)
}
function transition(s,d){
  const o=find(s.orders,d.id),status=pick(d.status,phases)
  const next={Processing:['Packed','Cancelled'],Packed:['Shipped','Delivered','Cancelled'],Shipped:['Delivered','Returned'],Delivered:['Returned']}
  check(next[o.status]?.includes(status),'Invalid order transition.')
  if(status==='Shipped'){o.carrier=str(d.carrier);o.tracking=str(d.tracking)}
  if(status==='Cancelled'||(status==='Returned'&&d.restock===true)){
    o.items.forEach(i=>move(s,find(s.products,i.product),i.qty,status+' '+ref(o.id)))
    o.restocked=true
  }
  o.status=status
  o.events.push({name:status+(o.restocked?' · Restocked':'')+(d.reason?' · '+str(d.reason,140):''),time:Date.now()})
}
export function change(s,a,d){
  switch(a){
    case 'profile':Object.assign(s,{name:str(d.name,45,true),owner:str(d.owner,45,true),contact:str(d.contact,250)});break
    case 'customer':customer(s,d);break
    case 'product':product(s,d);break
    case 'import':
      check(Array.isArray(d.rows)&&d.rows.length>0&&d.rows.length<=1000,'Import 1 to 1,000 rows.')
      for(const row of d.rows)product(s,{...row,id:null})
      break
    case 'adjust':move(s,find(s.products,d.id),int(d.qty,-1e8,1e8),str(d.reason,140,true));break
    case 'order':order(s,d);break
    case 'transition':transition(s,d);break
    case 'payment':payment(find(s.orders,d.id),d);break
    case 'notes':{let o=find(s.orders,d.id);o.notes=str(d.notes,700);o.address=str(d.address,500);break}
    case 'expense':{
      const entry={date:day(d.date),amount:int(d.amount,1),category:pick(d.category,categories),name:str(d.name,100,true),method:pick(d.method,methods),note:str(d.note,300)}
      if(d.id) Object.assign(find(s.expenses,d.id),entry)
      else s.expenses.unshift({...entry,id:(s.expenses[0]?.id||0)+1})
      break
    }
    case 'removeExpense':find(s.expenses,d.id);s.expenses=s.expenses.filter(x=>x.id!==d.id);break
    default:check(false,'Invalid action.')
  }
}
