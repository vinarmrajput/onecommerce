import {dateKey,channels,methods,phases,categories,due,paid,payState,active,ref,nameOf,amounts} from './model.js'
import {$,esc,money,signed,sum,when,icon,button,ib,person,initials,pill,via,options,empty,table,tr,paise,csvData,download} from './helpers.js'
import {stats,overview,reports} from './dashboard.js'
import {parseMessage,importCSV} from './capture.js'
let s,id,revision,stores,hasDownload,page='Overview',days=7,mode='Daily',query='',tab='All',scope='',limit=40,busy=false,toastTimer
const nav=[['Overview','LayoutDashboard'],['Orders','ShoppingBag'],['Inventory','Package'],['Customers','Users'],['Payments','Wallet'],['Expenses','ReceiptText'],['Reports','ChartNoAxesColumn']]
const modal=$('#modal')
let grouped={}
const ordersFor=c=>grouped[c.id]||[]
const low=()=>s.products.filter(p=>p.stock<=p.low)
const find=(list,id)=>list.find(r=>r.id===+id)
const tile=(i,cls='')=>`<span class="tile ${cls}">${icon(i,18)}</span>`
const head=(title,actions='',subtitle='')=>`<div class="pagehead"><div><h1>${title}</h1>${subtitle?'<p>'+subtitle+'</p>':''}</div><div class="actions">${actions}</div></div>`
function toast(msg){
 $('#toast').textContent=msg;$('#toast').classList.add('visible')
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3500)
}
async function request(config,storeId){
 const r=await fetch('/api?id='+(storeId||id||1),config)
 const data=await r.json()
 if(!r.ok)throw Error(data.error||'Could not save. Please try again.')
 ;({store:s,id,revision,stores,hasDownload}=data)
 grouped=Object.groupBy(s.orders,o=>o.customer)
 localStorage.setItem('oc-store',id)
}
async function load(storeId){
 try{await request(undefined,storeId);go('Overview')}
 catch(e){
   if(+storeId>1&&e.message==='Store not found.')return load(1)
   $('#app').innerHTML='<div class="empty">Unable to load your store.'+button('refresh','Retry','RefreshCw')+'</div>'
 }
}
async function save(action,data,message,next){
 if(busy)return
 busy=true
 const btn=modal.querySelector('[type=submit]')
 if(btn)btn.disabled=true
 try{
  await request({method:'POST',headers:{'Content-Type':'application/json','X-OneCommerce':'store'},body:JSON.stringify({action,data,id,revision})})
  close()
  if(action==='create')go('Overview')
  else render()
  toast(message||'Changes saved')
  if(next)next()
 }catch(e){error(e.message)}
 finally{busy=false;if(btn)btn.disabled=false}
}
function error(msg){
 if(!modal.open)return toast(msg)
 $('#error').textContent=msg;$('#error').scrollIntoView({block:'nearest'})
}
function close(){modal.close();modal.innerHTML='';modal.onsubmit=null;document.body.classList.remove('menu')}
function go(p,filter='All',sc=''){
 page=p;query='';tab=filter;scope=sc;limit=40
 close();render();window.scrollTo(0,0)
}
function navitem(p,i,counter=''){
 return `<button class="navitem ${page===p?'active':''}" data-act="go:${p}">${icon(i,19)}${p}${counter?'<span>'+counter+'</span>':''}</button>`
}
function render(){
 document.title=page+' · '+s.name+' · OneCommerce'
 const tasks=s.orders.filter(o=>o.status==='Processing').length
 const range=`<label class="btn datebtn">${icon('CalendarDays',16)}${days===1?'Today':'Last '+days+' days'}${icon('ChevronDown',14)}<select id="range" aria-label="Date range">${[1,7,14,30,60].map(n=>`<option value="${n}" ${days===n?'selected':''}>${n===1?'Today':'Last '+n+' days'}</option>`).join('')}</select></label>`
 const create=button('newOrder','New order','Plus','primary')
 $('#app').innerHTML=`
 <div class="scrim" data-act="menu"></div>
 <aside><a href="#" class="brand" data-act="go:Overview"><img width="33" height="33" src="logo.svg" alt="">OneCommerce</a>
 <button class="shop" data-act="switch">${tile('Store')}<span>${esc(s.name)}<small>${s.demo?'Demo store':'My store'}</small></span>${icon('ChevronsUpDown',15)}</button>
 <nav><h4>Workspace</h4>${nav.slice(0,4).map(([p,i])=>navitem(p,i,p==='Orders'?tasks:'')).join('')}<h4>Finance & insights</h4>${nav.slice(4).map(([p,i])=>navitem(p,i)).join('')}</nav>
 <div class="sidebottom"><button class="capture" data-act="capture"><span>${icon('Sparkles',18)} Smart capture</span><small>Turn a customer message into an order.</small><b>Paste message ${icon('ArrowUpRight',14)}</b></button>
 ${navitem('Settings','Settings2')}<button class="navitem" data-act="help">${icon('CircleHelp',19)}Help center</button></div></aside>
 <div class="main"><header>${ib('menu','Menu','Menu','mobile')}<button class="search" data-act="search">${icon('Search',18)}<span>Search orders, products, customers...</span><kbd>⌘ K</kbd></button><div class="right">${ib('capture','Sparkles','Smart capture','mobile')}${ib('notifications','Bell','Notifications',tasks||low().length?'notify':'')}<span class="sep"></span><button data-act="account" class="account"><span class="avatar">${initials(s.owner)}</span><span class="owner">${esc(s.owner)}<small>Owner</small></span>${icon('ChevronDown',15)}</button></div></header>
 <main>${page==='Overview'?head('Overview',range+create)+overview(s,stats(s,days),mode,orderTable(s.orders.slice(0,6),true)):page==='Reports'?head('Reports',range+button('report','Export CSV','Download'))+reports(s,stats(s,days)):page==='Settings'?settings():listPage()}</main>
 </div>`
 if($('#list'))draw()
}
function orderTable(rows,recent=false){
 return table(['Order ID','Customer','Channel','Payment','Status','Amount',''],rows.map(o=>tr('order:'+o.id,[`<b class="orderno">${ref(o.id)}</b>${recent?'':'<small>'+when(o.date)+'</small>'}`,person(o.buyer,o.customer),via(o.channel),pill(payState(o)),pill(o.status),'<b>'+money(o.total)+'</b>'])),s.orders.length?'No matching orders':'Your first order will appear here.')
}
let csv=[]
function listPage(){
 const actions={
 Orders:button('capture','Smart capture','Sparkles')+button('newOrder','New order','Plus','primary'),
 Inventory:button('import','Import CSV','Upload')+button('editProduct','Add product','Plus','primary'),
 Customers:button('editCustomer','Add customer','UserPlus','primary'),
 Payments:button('choose','Record payment','Plus','primary'),
 Expenses:button('expense','Add expense','Plus','primary')
 }
 const sums={
 Inventory:[['Products',s.products.length],['Units available',sum(s.products,p=>p.stock)],['Low or out of stock',low().length]],
 Customers:[['Customers',s.customers.length],['Repeat customers',s.customers.filter(c=>ordersFor(c).filter(active).length>1).length],['With balance due',s.customers.filter(c=>ordersFor(c).some(o=>due(o)>0)).length]],
 Payments:[['Collected, net',money(sum(s.orders,paid))],['To collect',money(sum(s.orders,o=>Math.max(0,due(o))))],['Refunds due',money(sum(s.orders,o=>Math.min(0,due(o))))]],
 Expenses:[['Total expenses',money(sum(s.expenses,x=>x.amount))],['This month',money(sum(s.expenses.filter(x=>x.date.startsWith(dateKey().slice(0,7))),x=>x.amount))],['Entries',s.expenses.length]]
 }[page]
 const filters={Orders:['All',...phases,'Unpaid',...channels],Inventory:['All','In stock','Low stock','Out of stock'],Customers:['All','Repeat','Balance due'],Payments:['All','To collect','Paid','Refund due','Refunded','Transactions'],Expenses:['All',...categories]}[page]
 return head(page,actions[page])+(sums?'<div class="summary">'+sums.map(([k,v])=>'<div class="card">'+k+'<strong>'+v+'</strong></div>').join('')+'</div>':'')+`
 <section class="card"><div class="toolbar"><label>${icon('Search',17)}<input type="search" id="filter" placeholder="Search ${page.toLowerCase()}..." value="${esc(query)}" aria-label="Search ${page}"></label>
 <label class="btn select">${icon('ListFilter',16)}${tab==='All'?'All '+(page==='Orders'?'orders':page.toLowerCase()):tab}${icon('ChevronDown',14)}<select id="tabs" aria-label="Filter ${page}">${options(filters,tab)}</select></label>
 ${button('export','Export','Download','export')}</div>
 ${scope?'<div class="scope">'+button('clear',(days===1?'Today':'Last '+days+' days')+' · active orders '+icon('X',14),'','subtle')+'</div>':''}
 <div id="list" class="list-${page}"></div></section>`
}
function draw(){
 const match=(...data)=>data.join(' ').toLowerCase().includes(query.trim().toLowerCase())
 let rows,html
 if(page==='Orders'||page==='Payments'){
  const base=scope?stats(s,days).current:s.orders
  rows=base.filter(o=>match(ref(o.id),o.buyer,o.phone,o.channel,o.method,o.date,o.items.map(x=>nameOf(x)+' '+x.sku))&&
   (['All','Transactions'].includes(tab)||tab===o.status||tab===o.channel||tab===payState(o)||(['Unpaid','To collect'].includes(tab)&&due(o)>0)))
  if(page==='Orders'){
   html=orderTable(rows.slice(0,limit))
   csv=[['Order','Date','Name','Phone','Address','Channel','Items','Amount INR','Outstanding INR','Payment','Status','Carrier','Tracking','Notes'],...rows.map(o=>[ref(o.id),o.date,o.buyer,o.phone,o.address,o.channel,o.items.map(i=>i.qty+' × '+i.sku).join(' / '),o.total/100,due(o)/100,payState(o),o.status,o.carrier,o.tracking,o.notes])]
  }else if(tab==='Transactions'){
   rows=rows.flatMap(o=>o.payments.map(p=>({...p,o}))).sort((a,b)=>b.date.localeCompare(a.date))
   html=table(['Date','Order','Customer','Method','Note','Amount',''],rows.slice(0,limit).map(p=>tr('order:'+p.o.id,[when(p.date),ref(p.o.id),esc(p.o.buyer),p.method,esc(p.note),signed(p.amount)])))
   csv=[['Date','Order','Customer','Method','Note','Amount INR'],...rows.map(p=>[p.date,ref(p.o.id),p.o.buyer,p.method,p.note,p.amount/100])]
  }else{
   rows=rows.filter(o=>payState(o)!=='Voided').sort((a,b)=>Boolean(due(b))-Boolean(due(a)))
   html=table(['Order','Customer','Method','Status','Net paid','Balance',''],rows.slice(0,limit).map(o=>tr(due(o)?'pay:'+o.id:'order:'+o.id,[ref(o.id),esc(o.buyer),o.payments.at(-1)?.method||o.method,pill(payState(o)),money(paid(o)),signed(due(o))])))
   csv=[['Order','Customer','Status','Net INR','Balance INR'],...rows.map(o=>[ref(o.id),o.buyer,payState(o),paid(o)/100,due(o)/100])]
  }
 }else if(page==='Inventory'){
  rows=s.products.filter(p=>match(nameOf(p),p.sku)&&(tab==='All'||(tab==='In stock'?p.stock>p.low:tab==='Low stock'?p.stock<=p.low:p.stock===0)))
  html=table(['Product','Variant','SKU','Unit price','Available','Status',''],rows.slice(0,limit).map(p=>tr('product:'+p.id,['<b>'+esc(p.name)+'</b>',esc(p.variant)||'—',esc(p.sku),money(p.price),p.stock,pill(!p.stock?'Out of stock':p.stock<=p.low?'Low stock':'In stock')])))
  csv=[['name','variant','sku','price','stock','low'],...rows.map(p=>[p.name,p.variant,p.sku,p.price/100,p.stock,p.low])]
 }else if(page==='Customers'){
  rows=s.customers.filter(c=>match(c.name,c.phone,c.address)).map(c=>({...c,os:ordersFor(c).filter(active)})).filter(c=>tab==='All'||(tab==='Repeat'?c.os.length>1:c.os.some(o=>due(o)>0)))
  html=table(['Customer','Phone','Orders','Sales','Balance due',''],rows.slice(0,limit).map(c=>tr('customer:'+c.id,[person(c.name,c.id),esc(c.phone)||'—',c.os.length,money(sum(c.os,o=>o.total)),money(sum(c.os,due))])))
  csv=[['Name','Phone','Address','Orders','Sales INR','Due INR'],...rows.map(c=>[c.name,c.phone,c.address,c.os.length,sum(c.os,o=>o.total)/100,sum(c.os,due)/100])]
 }else{
  rows=s.expenses.filter(e=>match(e.name,e.date,e.category,e.method,e.note)&&(tab==='All'||tab===e.category))
  html=table(['Expense','Date','Category','Method','Amount',''],rows.slice(0,limit).map(e=>tr('expense:'+e.id,[esc(e.name),when(e.date),e.category,e.method,money(e.amount)])))
  csv=[['Expense','Date','Category','Method','Amount INR','Note'],...rows.map(e=>[e.name,e.date,e.category,e.method,e.amount/100,e.note])]
 }
 $('#list').innerHTML=html+'<div class="listfoot">'+Math.min(limit,rows.length)+' of '+rows.length+' records'+(limit<rows.length?button('more','Show more','ChevronDown','link'):'')+'</div>'
}
function settings(){
 return head('Settings')+`<section class="card padded settings"><h2>Store profile</h2><p>${esc(s.name)} · ${esc(s.owner)} · ${s.demo?'Sample data':'Private store'}</p>
 <div class="actions">${button('profile','Edit profile','Pencil')}${button('switch','Switch store','Store')}${button('addStore','Create store','Plus','primary')}</div><hr>
 <h2>Data & backups</h2><p>Prices use Indian rupees and dates use India Standard Time. Your records are stored on this server. Keep regular backups in a safe place.</p>
 <div class="actions">${button('backup','Export store JSON','Download')}<a href="snapshot" class="btn" download>${icon('DatabaseBackup',17)}Back up all stores</a>${hasDownload?'<a href="OneCommerce.zip" class="btn" download>'+icon('Laptop',17)+'Download local app</a>':''}</div><p>To restore, copy the SQLite backup to a fresh local installation as data/stores.sqlite before starting. See the included README.</p><hr>
 <h2>Using OneCommerce</h2><p>This is a single-owner workspace. Stores here share the same access. Only use it on your own device or private preview.</p>${button('help','Open help center','CircleHelp')}</section>`
}
function show(title,html,submit,fn,cls=''){
 modal.className=cls
 modal.innerHTML=`<form><div class="modalhead"><h2>${esc(title)}</h2>${ib('close','X','Close')}</div><div class="content">${html}<div id="error" role="alert"></div></div>${submit?`<footer>${button('close','Cancel')}<button type="submit" class="btn primary">${submit}</button></footer>`:''}</form>`
 modal.onsubmit=e=>{e.preventDefault();try{fn?.(Object.fromEntries(new FormData(e.target)))}catch(err){error(err.message)}}
 if(!modal.open)modal.showModal()
 modal.querySelector('.content').scrollTop=0
 modal.querySelector('[autofocus]')?.focus()
}
const input=(label,name,value='',type='text',attrs='')=>`<label class="field">${label}<input type="${type}" name="${name}" value="${esc(value)}" ${attrs}></label>`
const num=(label,name,v,min=0,step='.01',attr='')=>input(label,name,v,'number',`required min="${min}" step="${step}" ${attr}`)
const select=(label,name,list,value)=>`<label class="field">${label}<select name="${name}">${options(list,value)}</select></label>`
const area=(label,name,value='',attr='')=>`<label class="field">${label}<textarea name="${name}" ${attr}>${esc(value)}</textarea></label>`
const date=(val=dateKey())=>input('Date','date',val,'date','required max="'+dateKey()+'"')
const pair=(...arr)=>'<div class="pair">'+arr.join('')+'</div>'
const row=(label,value)=>'<div class="detail"><span>'+label+'</span><b>'+value+'</b></div>'
const actionRow=(act,ico,title,desc='',badge='')=>`<button type="button" class="actionrow" data-act="${act}">${tile(ico)}<span>${esc(title)}${desc?'<small>'+esc(desc)+'</small>':''}</span>${badge}${icon('ChevronRight',16)}</button>`
function details(o){
 const done=!active(o)
 const next={Processing:['Packed'],Packed:['Shipped','Delivered'],Shipped:['Delivered']}[o.status]||[]
 const balance=due(o)
 return `<div class="spread">${via(o.channel)} ${when(o.date)}</div>
 <div class="spread">${pill(o.status)} ${pill(payState(o))}</div>
 <h3>Customer</h3><strong>${esc(o.buyer)}</strong><p class="wrap">${esc([o.phone,o.address].filter(Boolean).join(' · '))}</p>
 <h3>Items</h3>${o.items.map(i=>row(esc(nameOf(i))+' × '+i.qty,money(i.qty*i.price))).join('')}
 ${o.discount?row('Discount','−'+money(o.discount)):''}${o.shipping?row('Shipping',money(o.shipping)):''}
 <hr>${row('Order total',money(o.total))}
 <h3>Payments · ${o.method}</h3>
 ${o.payments.map(p=>row(when(p.date)+' · '+p.method+' '+esc(p.note),signed(p.amount))).join('')}
 ${row(balance<0?'Refund due':'Outstanding',money(balance))}
 ${balance?button('pay:'+o.id,balance<0?'Record refund':'Record payment','Wallet','stretch'):''}
 ${o.carrier||o.tracking?row('Shipment',esc([o.carrier,o.tracking].join(' '))):''}
 ${o.notes?'<p class="wrap">'+esc(o.notes)+'</p>':''}
 <h3>Order history</h3>${o.events.map(e=>row(esc(e.name),when(e.time,true)+' · '+new Date(e.time).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'}))).join('')}
 <div class="actions">${button('print:'+o.id,'Print receipt','Printer')}${button('notes:'+o.id,'Edit details','Pencil')}</div>
 ${done?'':'<hr><div class="actions">'+next.map((status,i)=>button('transition:'+o.id+':'+status,'Mark '+status.toLowerCase(),status==='Shipped'?'Truck':'Check',i?'':'primary')).join('')+(['Shipped','Delivered'].includes(o.status)?button('transition:'+o.id+':Returned','Return order','','danger'):button('transition:'+o.id+':Cancelled','Cancel order','','danger'))+'</div>'}`
}
function orderDetails(n){
 const o=find(s.orders,n)
 show('Order '+ref(o.id),details(o))
}
function transition(n,status){
 const o=find(s.orders,n)
 const extra=status==='Shipped'?pair(input('Courier','carrier'),input('Tracking number','tracking')):status==='Cancelled'||status==='Returned'?input('Reason','reason')+(status==='Returned'?'<label class="check"><input name="restock" type="checkbox"> Items inspected and ready to restock</label>':'<p>All items will return to available stock.</p>')+(paid(o)?'<p>Record any refund separately after returning the funds.</p>':''):''
 show('Mark order '+status.toLowerCase()+'?',row(ref(n)+' · '+esc(o.buyer),money(o.total))+extra,'Confirm',d=>save('transition',{...d,id:+n,status,restock:!!d.restock},'Order updated',()=>orderDetails(n)))
}
function pay(n){
 const o=find(s.orders,n),bal=due(o)
 show(bal<0?'Record refund':'Record payment',row(ref(n)+' · '+esc(o.buyer),money(bal))+
 pair(num('Amount (₹)','amount',Math.abs(bal)/100,.01,'.01','max="'+Math.abs(bal)/100+'"'),select('Method','method',methods,o.method))+
 date()+input('Reference or note','note')+'<p>Only record money already exchanged. This does not transfer funds.</p>',bal<0?'Record refund':'Record payment',d=>save('payment',{...d,id:+n,amount:paise(d.amount)},'Transaction recorded',()=>orderDetails(n)))
}
function product(n){
 const p=find(s.products,n)
 show(p.name,row(esc(p.sku)+' · '+esc(p.variant),money(p.price))+row('Available stock',p.stock)+row('Alert at or below',p.low)+
 '<div class="actions">'+button('adjust:'+n,'Adjust stock','PackagePlus','primary')+button('editProduct:'+n,'Edit product','Pencil')+'</div><h3>Stock history</h3>'+
 (s.moves.filter(m=>m.product===+n).map(m=>row(when(m.time,true)+' · '+esc(m.reason),signedQuantity(m.qty)+' → '+m.stock)).join('')||empty('No stock movements')))
}
const signedQuantity=n=>(n>0?'+':'')+n
function editProduct(n){
 const p=find(s.products,n)||{}
 show(n?'Edit product':'Add product',input('Product name','name',p.name,'text','required autofocus')+
 pair(input('Variant','variant',p.variant,'text','placeholder="Colour / Size"'),input('SKU','sku',p.sku,'text','required'))+
 num('Unit price (₹)','price',p.price?p.price/100:'',.01)+pair(num('Available stock','stock',p.stock??0,0,1),num('Low stock alert','low',p.low??5,0,1))+(n?input('Adjustment note','reason'):''),
 'Save product',d=>save('product',{...d,id:p.id,stock:+d.stock,low:+d.low,price:paise(d.price)},'Product saved'))
}
function customer(n){
 const c=find(s.customers,n),orders=ordersFor(c)
 show(c.name,'<p>'+esc(c.phone)+'</p><p class="wrap">'+esc(c.address)+'</p>'+row('Total sales',money(sum(orders.filter(active),o=>o.total)))+row('Balance due',money(sum(orders.filter(active),due)))+'<div class="actions">'+button('newOrder:'+n,'New order','Plus','primary')+button('editCustomer:'+n,'Edit customer','Pencil')+'</div><h3>Order history</h3>'+ (orders.map(o=>actionRow('order:'+o.id,'ShoppingBag',ref(o.id)+' · '+money(o.total),when(o.date)+' · '+o.status,pill(payState(o)))).join('')||empty('No orders yet')))
}
function editCustomer(n){
 const c=find(s.customers,n)||{}
 show(n?'Edit customer':'Add customer',input('Customer name','name',c.name,'text','required autofocus')+input('Phone','phone',c.phone,'tel')+area('Address','address',c.address),'Save customer',d=>save('customer',{...d,id:c.id},'Customer saved'))
}
function expense(n){
 const e=find(s.expenses,n)||{}
 show(n?'Edit expense':'Add expense',input('Expense name','name',e.name,'text','required autofocus')+pair(num('Amount (₹)','amount',e.amount?e.amount/100:'',.01),date(e.date))+pair(select('Category','category',categories,e.category),select('Method','method',methods,e.method))+area('Note','note',e.note)+(n?button('deleteExpense:'+n,'Delete expense','Trash2','danger'):''),'Save expense',d=>save('expense',{...d,id:e.id,amount:paise(d.amount)},'Expense saved'))
}
function capture(){
 show('Smart capture','<p>Paste a WhatsApp or Instagram message. Local matching looks for product names, variants and SKUs. Review the draft before saving.</p>'+
 select('Channel','channel',channels)+area('Customer message','text','','required autofocus rows="6" placeholder="Name: Priya Sharma&#10;2 Indigo block print kurta M&#10;1 Everyday tote Black&#10;COD"')+
 (s.demo?button('example','Use sample message','Sparkles','link'):'')+'<p>Use one item per line. Include “Name:” and “Address:” for contact details.</p>','Review draft',d=>newOrder(null,{...d,...parseMessage(d.text,s.products)}))
}
function newOrder(customerId,draft){
 if(!s.products.length)return show('Add your first product','<p>Orders use the price and available units from your catalogue. Add a product or import your catalogue to get started.</p>'+button('editProduct','Add product','Plus','primary')+button('import','Import CSV','Upload'))
 const items=draft?.items||[]
 const buyer=find(s.customers,customerId)||s.customers.find(c=>draft?.phone&&c.phone&&c.phone.slice(-10)===draft.phone.slice(-10))
 show(draft?'Review captured order':'New order',
 (draft?'<div class="hint">'+(items.length?items.length+(items.length===1?' item matched':' items matched')+'. Check every item and quantity. Missing quantities default to 1.':'No unique product match. Add the items below.')+(draft.missing.length?'<br>Review unmatched text · '+esc(draft.missing.join(', ')):'')+'<p>'+esc(draft.text)+'</p></div>':'')+
 pair(select('Channel','channel',channels,draft?.channel),date())+
 `<label class="field">Customer<select name="customer"><option value="">+ New customer</option>${s.customers.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(c=>`<option value="${c.id}" ${buyer===c?'selected':''}>${esc(c.name)} ${esc(c.phone)}</option>`).join('')}</select></label>`+
 '<div id="buyer">'+pair(input('Name','buyer',draft?.name,'text','required'),input('Phone','phone',draft?.phone,'tel'))+'</div>'+
 input('Delivery address','address',draft?.address||buyer?.address)+
 '<h3>Order items</h3><div id="items"></div>'+button('addItem','Add item','Plus','link')+
 pair(num('Shipping (₹)','shipping',0),num('Discount (₹)','discount',0))+
 '<div id="total"></div>'+pair(select('Payment method','method',methods,draft?.method),num('Already received (₹)','amount',0))+
 button('paidFull','Set full amount','Check','link')+input('Order notes','notes'),
 'Create order',d=>{
   const data={customer:+d.customer,buyer:{name:d.buyer,phone:d.phone,address:d.address},date:d.date,address:d.address,items:readItems(),channel:d.channel,shipping:paise(d.shipping),discount:paise(d.discount),method:d.method,amount:paise(d.amount),notes:d.notes}
   if(data.items.some(i=>!i.product))return error('Select a product.')
   save('order',data,'Order created',()=>orderDetails(s.orders[0].id))
 },'wide')
 const field=name=>modal.querySelector('[name="'+name+'"]')
 function buyerChange(update){
   const c=find(s.customers,field('customer').value)
   $('#buyer').hidden=!!c
   field('buyer').required=!c
   if(update)field('address').value=c?.address||''
 }
 function readItems(){
   return [...modal.querySelectorAll('.item')].map(el=>({product:+el.querySelector('select').value,qty:+el.querySelector('input').value}))
 }
 function calc(){
  const rows=readItems().map((i,k)=>{
    const p=find(s.products,i.product)
    modal.querySelectorAll('.item small')[k].textContent=p?p.sku+' · '+money(p.price)+' each · '+p.stock+' available':''
    return {...i,price:p?.price||0}
  })
  const total=amounts(rows,paise(field('shipping').value),paise(field('discount').value))
  $('#total').innerHTML=row('Order total',signed(total))
  field('amount').max=Math.max(0,total/100)
  return total
 }
 function addItem(item={}){
   $('#items').insertAdjacentHTML('beforeend',`<div class="item"><div><select required aria-label="Product"><option value="">Select product</option>${s.products.map(p=>`<option value="${p.id}" ${p.id===item.product?'selected':''} ${p.stock||item.product===p.id?'':'disabled'}>${esc(nameOf(p))} (${esc(p.sku)})${p.stock?'':' · Sold out'}</option>`).join('')}</select><small></small></div><input aria-label="Quantity" type="number" min="1" required value="${item.qty||1}">${ib('removeItem','X','Remove item')}</div>`)
   calc()
 }
 buyerChange(false)
 if(items.length)items.forEach(addItem);else addItem()
 const form=modal.querySelector('form')
 form.oninput=()=>calc()
 field('customer').onchange=()=>buyerChange(true)
 form.onclick=e=>{
  const action=e.target.closest('button')?.dataset.act
  if(action==='addItem')addItem()
  if(action==='removeItem'){e.target.closest('.item').remove();calc()}
  if(action==='paidFull')field('amount').value=Math.max(0,calc()/100)
 }
}
function search(payments=false){
 show(payments?'Select order':'Search',input(payments?'Find unpaid orders':'Search your store','search','','search','autofocus placeholder="Order ID, customer, product or SKU"')+'<div id="results"></div>')
 const box=modal.querySelector('input')
 box.oninput=()=>{
   const match=(...v)=>v.join(' ').toLowerCase().includes(box.value.toLowerCase().trim())
   const orders=s.orders.filter(o=>(!payments||due(o))&&match(ref(o.id),o.buyer,o.phone)).slice(0,payments?100:6)
   $('#results').innerHTML=(orders.map(o=>actionRow((payments?'pay:':'order:')+o.id,'ShoppingBag',ref(o.id)+' · '+o.buyer,when(o.date),signed(payments?due(o):o.total))).join('')+
    (payments?'':s.products.filter(p=>match(nameOf(p),p.sku)).slice(0,5).map(p=>actionRow('product:'+p.id,'Package',nameOf(p),p.sku)).join('')+
    s.customers.filter(c=>match(c.name,c.phone)).slice(0,5).map(c=>actionRow('customer:'+c.id,'User',c.name,c.phone)).join('')))||empty('No matches')
 }
 box.oninput()
}
function settingsForm(create){
 show(create?'Create a store':'Store profile',input('Store name','name',create?'':s.name,'text','required autofocus maxlength="45"')+input('Owner name','owner',create?'':s.owner,'text','required maxlength="45"')+(create?'<p>This creates a blank store, separate from the current records.</p>':area('Contact details for receipts','contact',s.contact)),create?'Create store':'Save changes',d=>save(create?'create':'profile',d,create?'Store created':'Profile saved'))
}
function notify(){
 const tasks=[['Orders','Processing','ShoppingBag','Orders to pack',s.orders.filter(o=>o.status==='Processing').length],['Orders','Packed','Truck','Ready to dispatch',s.orders.filter(o=>o.status==='Packed').length],['Payments','To collect','Wallet','Payments to collect',s.orders.filter(o=>due(o)>0).length],['Payments','Refund due','ReceiptText','Refunds due',s.orders.filter(o=>due(o)<0).length],['Inventory','Low stock','Package','Low or out of stock',low().length]]
 show('Needs attention',tasks.filter(t=>t[4]).map(([p,f,i,n,v])=>actionRow('filter:'+p+':'+f,i,n,'',v)).join('')||empty('All caught up','CheckCheck'))
}
function help(){
 show('Help center',`<h3>Set up your store</h3><p>Open the store switcher and create a blank store. Add each variant as a separate SKU in Inventory, or import a CSV.</p>
 <h3>Take an order</h3><p>Use New order or paste a customer message with Smart capture. Confirm the match yourself. Channel labels are manual. Saving the order deducts stock immediately.</p>
 <h3>Manage the day</h3><p>Open the bell for orders to pack, payments to collect and stock alerts. Select any order to record money, mark packed, ship, deliver, cancel or handle a return. Print a receipt from order details.</p>
 <h3>Read your numbers</h3><p>Sales include delivery fees less discounts, excluding cancelled and returned orders. Pending payments show unpaid balances for orders created in the selected period. Payments shows all outstanding balances. Net cash flow is payments less refunds and expenses.</p>
 <h3>Keep records safe</h3><p>Use Settings to download a backup. Orders and payments are manual records. No external messages, money transfers or shipments are initiated here.</p>${button('go:Settings','Settings','Settings')}`)
}
async function act(value){
 const [a,n,k]=value.split(':')
 const p=find(s.products,n),o=find(s.orders,n)
 switch(a){
 case 'go':return go(n)
 case 'filter':return go(n,k)
 case 'refresh':return location.reload()
 case 'menu':return document.body.classList.toggle('menu')
 case 'close':return close()
 case 'store':return load(n)
 case 'switch':return show('Switch store',stores.map(x=>actionRow('store:'+x.id,'Store',x.name,x.demo?'Demo store':'My store',x.id===id?icon('Check'):'' )).join('')+button('addStore','Create store','Plus','primary stretch'))
 case 'account':return show(s.owner,actionRow('profile','User','Store profile',s.name)+actionRow('switch','Store','Switch store')+actionRow('addStore','Plus','Create store','Start with empty records')+actionRow('go:Settings','Settings','Settings and backups'))
 case 'profile':case 'addStore':return settingsForm(a==='addStore')
 case 'metric':return go(n==='3'?'Payments':'Orders',n==='3'?'To collect':'All','period')
 case 'channel':return go('Orders',n,'period')
 case 'clear':return go(page,tab)
 case 'more':limit+=40;return draw()
 case 'example':modal.querySelector('textarea').value='Name: Priya Sharma\n2 Indigo block print kurta M\n1 Everyday tote Black\nCOD';return
 case 'capture':return capture()
 case 'order':return orderDetails(n)
 case 'newOrder':return newOrder(n)
 case 'transition':return transition(n,k)
 case 'notes':return show('Edit details',area('Delivery address','address',o.address)+area('Order notes','notes',o.notes),'Save changes',d=>save('notes',{...d,id:+n},'Details updated',()=>orderDetails(n)))
 case 'print':{
  $('#print').innerHTML='<h1>'+esc(s.name)+'</h1><p class="wrap">'+esc(s.contact)+'</p><h2>Order receipt · '+ref(n)+'</h2>'+details(o).split('<h3>Order history')[0]
  window.print();return
 }
 case 'product':return product(n)
 case 'editProduct':return editProduct(n)
 case 'adjust':return show('Adjust stock',row(esc(nameOf(p)),p.stock+' available')+num('Units to add or remove','qty','',-p.stock,1,'placeholder="e.g. 10 or -2"')+input('Reason','reason','','text','required'),'Update stock',d=>save('adjust',{...d,id:+n,qty:+d.qty},'Stock adjusted',()=>product(n)))
 case 'customer':return customer(n)
 case 'editCustomer':return editCustomer(n)
 case 'expense':return expense(n)
 case 'deleteExpense':return show('Delete expense?','<p>This permanently removes the expense from your records.</p>','Delete expense',()=>save('removeExpense',{id:+n},'Expense removed'))
 case 'pay':return pay(n)
 case 'help':return help()
 case 'notifications':return notify()
 case 'search':case 'choose':return search(a==='choose')
 case 'export':return download(page+'-'+dateKey()+'.csv',csvData(csv))
 case 'backup':return download('Store-'+id+'-'+dateKey()+'.json',JSON.stringify(s,null,2),'application/json')
 case 'import':return show('Import products','<p>Add up to 1,000 new products. Use a unique SKU per variant. Existing SKUs will stop the import.</p>'+button('template','Download CSV template','Download','link')+input('Catalogue CSV','file','','file','required accept=".csv"'),'Import products',async d=>{
   try{const rows=importCSV(await d.file.text());save('import',{rows},rows.length+(rows.length===1?' product imported':' products imported'))}catch(e){error(e.message)}
 })
 case 'template':return download('catalogue.csv',csvData([['name','variant','sku','price','stock','low'],['Cotton shirt','Blue / M','SH-01',799,10,3]]))
 case 'report':{
   const st=stats(s,days)
   return download('Daily-report.csv',csvData([['Date','Sales INR','Orders','Average order INR','Unpaid INR','Net payments INR','Expenses INR'],...st.dates.map((d,i)=>[d,...st.series.map((r,k)=>r[days+i]/(k===1?1:100)),sum(s.orders.flatMap(o=>o.payments).filter(p=>p.date===d),p=>p.amount)/100,sum(s.expenses.filter(e=>e.date===d),e=>e.amount)/100])]))
 }
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]')
 if(el){e.preventDefault();if(!busy)act(el.dataset.act)}
 if(e.target===modal&&!busy){const rect=modal.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)close()}
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')document.body.classList.remove('menu')
 if(e.key==='Enter'&&e.target.matches('tr[data-act]'))act(e.target.dataset.act)
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!modal.open)search()}
})
document.addEventListener('input',e=>{if(e.target.id==='filter'){query=e.target.value;limit=40;draw()}})
document.addEventListener('change',e=>{
 if(e.target.id==='range'){days=+e.target.value;render()}
 if(e.target.id==='mode'){mode=e.target.value;render()}
 if(e.target.id==='tabs'){tab=e.target.value;limit=40;render()}
})
load(localStorage.getItem('oc-store'))
