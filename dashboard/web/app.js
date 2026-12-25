import {storeRequest,temporary} from './storage.js'
import {readTicket,actionable} from './inbox.js'
let account='',pilot='',setups=[],aiAvailable=false
let ticket=0,inboxTab='All'
const reviewMode=typeof document!=='undefined'&&document.body?.dataset?.reviewMode==='instagram'
import {dateKey,channels,methods,phases,categories,due,paid,payState,active,ref,nameOf,amounts} from './model.js'
import {$,esc,money,signed,sum,when,icon,button,ib,person,initials,pill,via,options,empty,table,tr,paise,csvData,download} from './helpers.js'
import {stats,overview,reports} from './dashboard.js'
import {parseMessage,importCSV} from './capture.js'
let s,id,revision,stores,hasDownload,page=reviewMode?'Channels':'Overview',days=7,mode='Daily',query='',tab='All',scope='',limit=40,busy=false,toastTimer
const nav=reviewMode?[['Inbox','MessagesSquare'],['Channels','Cable']]:[['Overview','LayoutDashboard'],['Orders','ShoppingBag'],['Inventory','Package'],['Customers','Users'],['Payments','Wallet'],['Expenses','ReceiptText'],['Reports','ChartNoAxesColumn']]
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
function loading(el,label){
 if(!el)return()=>{}
 const html=el.innerHTML
 el.disabled=true;el.classList.add('loading');el.setAttribute('aria-busy','true')
 el.innerHTML='<span class="loader" aria-hidden="true"></span>'+label
 return()=>{if(!el.isConnected)return;el.disabled=false;el.classList.remove('loading');el.removeAttribute('aria-busy');el.innerHTML=html}
}
async function request(config,storeId){
 const data=await storeRequest(storeId||id||1,config)
 applyState(data)
}
function applyState(data){
 ;({store:s,id,revision,stores,hasDownload,account,pilot,setups,aiAvailable}=data)
 grouped={};for(const o of s.orders)(grouped[o.customer]??=[]).push(o)
 try{localStorage.setItem('oc-cloud-store',id)}catch{}
}
async function load(storeId){
 try{
  await request(undefined,storeId)
  const pageUrl=typeof location.href==='string'?location.href:'https://onecommerce.local/'+(location.hash||'')
  const instagramResult=new URL(pageUrl).searchParams.get('instagram')
  if(instagramResult){
   history.replaceState(null,'',location.pathname+location.hash)
   if(instagramResult==='connected'&&!s.demo){
    await instagramRequest('sync',{},id)
    await request(undefined,id)
    toast('Instagram account connected')
   }else if(instagramResult==='failed')toast('Instagram could not be connected. Try again.')
  }
  go(route())
 }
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
  if(action==='create')go('Channels')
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
 if(p==='Inbox'&&page!=='Inbox'){ticket=0;inboxTab='All'}
 page=p;query='';tab=filter;scope=sc;limit=40
 if(route()!==p)history.pushState(null,'','#'+p.toLowerCase())
 close();render();window.scrollTo(0,0)
}
function navitem(p,i,counter=''){
 return `<button class="navitem ${page===p?'active':''}" data-act="go:${p}">${icon(i,19)}${p}${counter?'<span>'+counter+'</span>':''}</button>`
}
function render(){
 document.title=page+' · '+s.name+' · OneCommerce'
 const tasks=s.orders.filter(o=>o.status==='Processing').length,drafts=s.inbox.filter(r=>actionable(s,r)).length
 const range=`<label class="btn datebtn">${icon('CalendarDays',16)}${days===1?'Today':'Last '+days+' days'}${icon('ChevronDown',14)}<select id="range" aria-label="Date range">${[1,7,14,30,60].map(n=>`<option value="${n}" ${days===n?'selected':''}>${n===1?'Today':'Last '+n+' days'}</option>`).join('')}</select></label>`
 const create=button('newOrder','New order','Plus','primary')
 const reviewNav=reviewMode?nav.map(([p,i])=>navitem(p,i,p==='Inbox'?drafts:'')).join(''):`<h4>Workspace</h4>${navitem(...nav[0])}${navitem('Inbox','MessagesSquare',drafts)}${nav.slice(1,4).map(([p,i])=>navitem(p,i,p==='Orders'?tasks:'')).join('')}${navitem('Channels','Cable')}<h4>Finance & insights</h4>${nav.slice(4).map(([p,i])=>navitem(p,i)).join('')}`
 const reviewAside=reviewMode?`<div class="review-label">Instagram workspace</div><nav><h4>Messaging</h4>${reviewNav}</nav><div class="sidebottom"><a class="navitem" href="/privacy-policy" target="_blank" rel="noreferrer">${icon('ShieldCheck',19)}Privacy policy</a><a class="navitem" href="/data-deletion" target="_blank" rel="noreferrer">${icon('Trash2',19)}Delete my data</a></div>`:`<button class="shop" data-act="switch">${tile('Store')}<span>${esc(s.name)}<small>${s.demo?'Demo store':'My store'}</small></span>${icon('ChevronsUpDown',15)}</button><nav>${reviewNav}</nav><div class="sidebottom"><button class="capture" data-act="go:Channels"><div class="networks">${brandIcon('Instagram')}${brandIcon('WhatsApp')}</div><b>Sales channels</b><small>${s.demo?'Explore sample messages':'Manage connections'}</small></button>${navitem('Settings','Settings2')}<button class="navitem" data-act="help">${icon('CircleHelp',19)}Help center</button></div>`
 const reviewHeader=reviewMode?`<div class="right"><span class="review-status">Instagram messaging</span></div>`:`<button class="search" data-act="search">${icon('Search',18)}<span>Search orders, products, customers...</span><kbd>⌘ K</kbd></button><div class="right">${ib('go:Inbox','MessagesSquare','Inbox','mobile')}${ib('notifications','Bell','Notifications',tasks||low().length?'notify':'')}<span class="sep"></span><button data-act="account" class="account"><span class="avatar">${initials(s.owner)}</span><span class="owner">${esc(s.owner)}<small>Owner</small></span>${icon('ChevronDown',15)}</button></div>`
 const reviewMain=reviewMode?(page==='Inbox'?inboxPage():connections()):page==='Inbox'?inboxPage():page==='Channels'?connections():page==='Overview'?head('Overview',range+create)+workStrip(drafts,tasks)+overview(s,stats(s,days),mode,orderTable(s.orders.slice(0,6),true)):page==='Reports'?head('Reports',range+button('report','Export CSV','Download'))+reports(s,stats(s,days)):page==='Settings'?settings():listPage()
 $('#app').innerHTML=`
 <div class="scrim" data-act="menu"></div>
 <aside><a href="#" class="brand" data-act="go:${reviewMode?'Channels':'Overview'}"><img width="33" height="33" src="logo.svg" alt="">OneCommerce</a>${reviewAside}</aside>
 <div class="main"><header>${ib('menu','Menu','Menu','mobile')}${reviewHeader}</header>
 <main>${temporary?'<p class="hint">Browser storage is unavailable. Changes last until you reload this page.</p>':''}${reviewMain}</main>
 </div>`
 if($('#list'))draw()
}
function orderTable(rows,recent=false){
 return table(['Order ID','Customer','Channel','Payment','Status','Amount',''],rows.map(o=>tr('order:'+o.id,[`<b class="orderno">${ref(o.id)}</b>${recent?'':'<small>'+when(o.date)+'</small>'}`,person(o.buyer,o.customer),via(o.channel),pill(payState(o)),pill(o.status),'<b>'+money(o.total)+'</b>'])),s.orders.length?'No matching orders':'Your first order will appear here.')
}
let csv=[]
function listPage(){
 const actions={
 Orders:button('go:Inbox','Review inbox','MessagesSquare')+button('newOrder','New order','Plus','primary'),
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
 <h2>Data & backups</h2><p>Prices use Indian rupees and dates use India Standard Time. Your stores sync to your signed-in account. Export a copy regularly.</p><p>Signed in as ${esc(account)} · Cloud sync active</p>
 <div class="actions">${button('backup','Export store JSON','Download')+button('legacy','Export pre-cloud records','HardDrive')}</div><hr>
 <h2>Using OneCommerce</h2><p>This workspace is for one owner. Switch between your store and Mira Studio to try sample orders separately.</p>${button('help','Open help center','CircleHelp')}</section>`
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
   const data={ticket:draft?.ticket,customer:+d.customer,buyer:{name:d.buyer,phone:d.phone,address:d.address},date:d.date,address:d.address,items:readItems(),channel:d.channel,shipping:paise(d.shipping),discount:paise(d.discount),method:d.method,amount:paise(d.amount),notes:d.notes}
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
 show(create?'Create a store':'Store profile',input('Store name','name',create?'':s.name,'text','required autofocus maxlength="45"')+input('Owner name','owner',create?'':s.owner,'text','required maxlength="45"')+(create?'<p>Your new store starts empty and syncs across devices on this account. You can set up sales channels next.</p>':area('Contact details for receipts','contact',s.contact)),create?'Create store':'Save changes',d=>save(create?'create':'profile',d,create?'Store created':'Profile saved'))
}
function notify(){
 const tasks=[['Orders','Processing','ShoppingBag','Orders to pack',s.orders.filter(o=>o.status==='Processing').length],['Orders','Packed','Truck','Ready to dispatch',s.orders.filter(o=>o.status==='Packed').length],['Payments','To collect','Wallet','Payments to collect',s.orders.filter(o=>due(o)>0).length],['Payments','Refund due','ReceiptText','Refunds due',s.orders.filter(o=>due(o)<0).length],['Inventory','Low stock','Package','Low or out of stock',low().length]]
 show('Needs attention', (s.inbox.some(x=>actionable(s,x))?actionRow('go:Inbox','MessagesSquare','Review order drafts'):'')+tasks.filter(t=>t[4]).map(([p,f,i,n,v])=>actionRow('filter:'+p+':'+f,i,n,'',v)).join('')||empty('All caught up','CheckCheck'))
}
function help(){
 show('Help center',`<h3>Set up your store</h3><p>Open the store switcher and create a blank store. Add each variant as a separate SKU in Inventory, or import a CSV.</p>
 <h3>Take an order</h3><p>Open Inbox to review sample messages in Mira Studio. Approve a draft or use New order. Live Instagram and WhatsApp access requires Meta authorization. Saving the order deducts stock immediately.</p>
 <h3>Manage the day</h3><p>Open the bell for orders to pack, payments to collect and stock alerts. Select any order to record money, mark packed, ship, deliver, cancel or handle a return. Print a receipt from order details.</p>
 <h3>Read your numbers</h3><p>Sales include delivery fees less discounts, excluding cancelled and returned orders. Pending payments show unpaid balances for orders created in the selected period. Payments shows all outstanding balances. Net cash flow is payments less refunds and expenses.</p>
 <h3>Keep records safe</h3><p>Use Settings to download a backup. Orders and payments are manual records. No external messages, money transfers or shipments are initiated here.</p>${button('go:Settings','Settings','Settings')}`)
}
async function act(value){
 const [a,n,k]=value.split(':')
 const p=find(s.products,n),o=find(s.orders,n)
 switch(a){
 case 'go':return go(n)
 case 'legacy':{
  try{
   const previous=await (await import('./storage.js')).legacy()
   if(!previous.length)return toast('No earlier records on this device.')
   return download('OneCommerce-device-backup.json',JSON.stringify(previous,null,2),'application/json')
  }catch{return toast('Browser storage unavailable.')}
 }
 case 'trial':return trialChoices(n)
 case 'trialResume':return trialAction(n,'status')
 case 'trialRun':return trialAction(n,'diagnostic')
 case 'trialSetup':return trialForm(n)
 case 'trialStop':return trialAction(n,'end')
 case 'scenario':return scenario(n)
 case 'waSetup':return waSetup()
 case 'waStore':await load(+n);if(id===+n)return waSetup();return
 case 'waCloud':return waCloud()
 case 'waMobile':return show('Keep your WhatsApp Business app','<p>To use your current number on both your phone and OneCommerce, you need an eligible WhatsApp Coexistence connection through Meta or a supported provider.</p><p>Check with your provider before making changes. OneCommerce cannot enroll an app-only number directly yet.</p>'+button('waSetup','Back to connection','Cable'))
 case 'waRefresh':return manageWA('info')
 case 'waRemove':return show('Disconnect WhatsApp','<p>Stop new imports for this store and remove the encrypted signing key. Existing inbox records remain. Remove this callback in Meta separately.</p>','Disconnect',()=>manageWA('disconnect',{route:s.whatsapp.route}))
 case 'igSetup':return igSetup()
 case 'igStore':await load(+n);if(id===+n)return igSetup();return
 case 'igConnect':return manageInstagram('start')
 case 'igRefresh':return manageInstagram('info')
 case 'igRemove':return show('Disconnect Instagram account','<p>This removes only this Instagram account from '+esc(s.name)+'. Other connected Instagram accounts and existing inbox records remain.</p>','Disconnect',()=>manageInstagram('disconnect',{account:n}))
 case 'sendInstagram':return sendInstagram(+n)
 case 'syncNow':return s.whatsapp?waSync():s.instagram?.length?igSync():load(id)
 case 'simulate':return simulate(n,k)
 case 'pilot':return save('pilot',{channel:n,on:!s.enabled?.[n]},s.enabled?.[n]?'Import paused':'Ready for new events')
 case 'ai':return show('Message analysis',s.ai?'<p>Use catalog matching only for future messages?</p>':'<p>New customer message text and your product catalog will be sent to OpenAI for analysis. Enable only when you have permission to process these records.</p>',s.ai?'Turn off AI':'Enable AI',()=>save('ai',{on:!s.ai},'Analysis settings updated'))
 case 'openTicket':ticket=+n;return render()
 case 'inboxFilter':inboxTab=n;ticket=0;return render()
 case 'backInbox':ticket=0;return render()
 case 'sample':return save('sample',{channel:n},'Sample received from '+n,()=>{go('Inbox');ticket=s.inbox[0].id;inboxTab='All';render()})
 case 'reply':ticket=+n;return save('reply',{id:+n},'Address matched to this draft')
 case 'dismiss':return save('dismiss',{id:+n},'Conversation updated')
 case 'approve':ticket=+n;return save('approve',{id:+n},'Order created and stock updated',()=>orderDetails(s.orders[0].id))
 case 'alias':{
  const r=find(s.inbox,n)
  return show('Set customer name',input('Customer name','name',r.name,'text','required autofocus')+input('Instagram handle (optional)','handle',r.handle,'text','placeholder="@username"'),'Save name',d=>save('alias',{id:+n,name:d.name,handle:d.handle},'Customer name saved',()=>{ticket=+n;render()}))
 }
 case 'editTicket':{
   const r=find(s.inbox,n),d=readTicket(s,r)
   return newOrder(r.thread?null:s.customers.find(c=>c.name===r.name)?.id,{ticket:r.id,name:r.name,channel:r.channel,text:d.text,items:d.items,method:d.method,address:d.address,missing:[]})
 }
 case 'setup':return setupChannel(n)
 case 'demoInbox':await load(1);return go('Channels')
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
function route(){
 return [...nav.map(x=>x[0]),'Channels','Inbox','Settings'].find(n=>location.hash==='#'+n.toLowerCase())||(reviewMode?'Channels':'Overview')
}
window.addEventListener('hashchange',()=>go(route()))
let stored
try{stored=localStorage.getItem('oc-cloud-store')}catch{}
load(stored)
let refreshing=false,checkedAt=0,waWarning=0
if(typeof window.setInterval==='function')window.setInterval(async()=>{
 if(!id||document.hidden||modal.open||busy||query||s.demo||!['Inbox','Channels','Overview'].includes(page))return
 if(refreshing||Date.now()-checkedAt<(Object.values(s.enabled||{}).some(Boolean)?2500:29000))return
 refreshing=true;checkedAt=Date.now()
 const current=id,seen=revision
 try{
  if(s.whatsapp)await whatsappRequest('sync',{},current)
  else if(s.instagram?.length)await instagramRequest('sync',{},current)
  const newer=await storeRequest(current,undefined,seen)
  if(current!==id||seen!==revision||busy||modal.open||query||newer.revision<=seen||!['Inbox','Overview','Channels'].includes(page))return
  const selected=ticket
  applyState(newer)
  ticket=selected
  render()
 }catch(e){if(current===id&&s.whatsapp&&Date.now()-waWarning>60000){waWarning=Date.now();toast('WhatsApp sync paused. Open Channels to check the connection.')}}finally{refreshing=false}
},3000)
function brandIcon(c){return '<span class="socialIcon">'+via(c).replace('</span>'+c+'</span>','</span></span>')+'</span>'}
function workStrip(drafts,tasks){
 return `<div class="workstrip"><button data-act="go:Inbox"><span class="socials">${brandIcon('Instagram')}${brandIcon('WhatsApp')}</span><span><strong>${drafts?drafts+' order draft'+(drafts===1?'':'s')+' to review':'Open inbox'}</strong><small>${s.demo?'Sample conversations':'Instagram & WhatsApp'}</small></span>${icon('ChevronRight',16)}</button><button data-act="filter:Orders:Processing">${tile('PackageCheck')}<span><strong>${tasks} to pack</strong><small>Processing orders</small></span>${icon('ChevronRight',16)}</button><button data-act="filter:Inventory:Low stock">${tile('PackageOpen')}<span><strong>${low().length} low stock</strong><small>Stock alerts</small></span>${icon('ChevronRight',16)}</button></div>`
}
const networks={
 WhatsApp:['WhatsApp Business','Review orders and follow-up texts from a business number.','A business number registered for the WhatsApp Cloud API and permission to receive messages.'],
 Instagram:['Instagram','Turn direct messages and quantity changes into one draft.','An Instagram professional account with access to messages and a Meta app subscription.'],
 Shopify:['Shopify','Match checkout items to your inventory by SKU.','A Shopify order creation webhook and matching SKUs in your store.'],
 WooCommerce:['WooCommerce','Review new website orders, quantities and delivery details.','A WooCommerce order creation webhook and matching SKUs in your store.']
}
function channelBadge(c){
 if(c==='WhatsApp'||c==='Instagram')return brandIcon(c)
 return '<span class="partner '+c+'">'+(c==='Shopify'?icon('ShoppingBag',25):'Woo')+'</span>'
}
function connections(){
 const intro=reviewMode?'Connect an Instagram Professional account to receive customer messages in the Inbox.':s.demo?'Try sample orders here. Your business records stay separate.':'Only confirmed drafts change your orders and stock.'
 const entries=reviewMode?Object.entries(networks).filter(([c])=>c==='Instagram'):Object.entries(networks)
 return head(reviewMode?'Instagram setup':'Sales channels',(s.demo?button('addStore','Create store','Store'):button('syncNow','Refresh','RefreshCw'))+button('go:Inbox','Open inbox','MessagesSquare','primary'),intro)+
 (!reviewMode&&!s.demo&&!s.products.length?'<section class="card onboard"><div><h2>Start with your catalog</h2><p>Add a product or import a CSV so OneCommerce can match each order to the right SKU.</p></div><div class="actions">'+button('editProduct','Add product','Plus','primary')+button('import','Import CSV','Upload')+'</div></section>':'')+
 '<div class="connectgrid">'+entries.map(([c,[name,copy]])=>{
 if(c==='WhatsApp'&&!setups.includes(c)){
  const w=s.whatsapp
  const label=w?(w.received?'Receiving':w.verified?'Awaiting message':'Finish setup'):'Not connected'
  const detail=w?esc(w.number)+' · '+esc(w.name||s.name):'Bring new WhatsApp messages into your private store for review.'
  return `<section class="card networkcard"><div class="spread">${channelBadge(c)}<span class="tag ${w?.received?'Ready':''}">${label}</span></div><h2>WhatsApp Business</h2><p>${detail}</p>
  <div class="actions">${button('waSetup',w?'Manage connection':'Connect WhatsApp','Cable','primary')}${s.demo?button('scenario:WhatsApp','Test a message','Play')+button('trial:WhatsApp','Check connection','Activity','link'):w?button('syncNow','Sync inbox','RefreshCw'):''}</div></section>`
 }
 if(c==='Instagram'&&!s.demo){
  const accounts=Array.isArray(s.instagram)?s.instagram:[]
  const summary=accounts.length?accounts.map(account=>`<div class="igaccount">${account.profilePictureUrl?'<img src="'+esc(account.profilePictureUrl)+'" alt="" referrerpolicy="no-referrer">':brandIcon('Instagram')}<span><b>${esc(account.name)}</b><small>@${esc(account.username)}</small></span>${button('igRemove:'+account.id,'Disconnect','Unplug','link')}</div>`).join(''):'Connect a professional Instagram account to bring its profile into this private store.'
  return `<section class="card networkcard"><div class="spread">${channelBadge(c)}<span class="tag ${accounts.length?'Ready':''}">${accounts.length?accounts.length+' connected':'Not connected'}</span></div><h2>Instagram</h2><p>${accounts.length?'Connected profiles for this store:':''}</p>${summary}<div class="actions">${button('igSetup',accounts.length?'Manage accounts':'Connect Instagram','Cable','primary')}${accounts.length?button('igRefresh','Refresh profiles','RefreshCw','link'):''}</div></section>`
 }
 const active=setups.includes(c)&&s.enabled?.[c]
 const recent=s.received?.[c]
 const state=s.demo?'Demo only':active?(recent?'Receiving':'Awaiting first event'):setups.includes(c)?'Paused':'Not connected'
 const site=['Shopify','WooCommerce'].includes(c)
 return `<section class="card networkcard">
 <div class="spread">${channelBadge(c)}<span class="tag ${active?'Ready':''}">${state}</span></div>
 <h2>${name}</h2><p>${copy}</p>
 ${recent?'<small class="fresh">'+(s.demo?'Last sample':'Last received')+' · '+when(recent,true)+' · '+new Date(recent).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST</small>':''}
 <div class="actions">${s.demo?button('scenario:'+c,site?'Test an order':'Test a message','Play','primary'):setups.includes(c)?button('pilot:'+c,active?'Pause imports':'Enable imports',active?'Pause':'Play','primary'):button('setup:'+c,'Set up channel','Cable','primary')}${s.demo||setups.includes(c)?button('setup:'+c,'Setup details','Info'):button('demoInbox','Try in demo','Play')}${site?'':button('trial:'+c,'Check connection','Activity','link')}</div></section>`
 }).join('')+'</div>'+(reviewMode?'':
 `<section class="card onboard"><div><h2>Message analysis</h2><p>${aiAvailable&&s.ai?'AI extraction is enabled. Check every draft before confirming.':'Catalog matching is active. '+(aiAvailable?'AI extraction is optional.':'AI extraction has not been configured.')}</p></div>${aiAvailable?button('ai',s.ai?'Turn off AI':'Enable AI','Sparkles'):''}</section>`)
}
function setupChannel(c){
 const [name,,need]=networks[c]
 show(name+' setup',`<div class="spread">${channelBadge(c)}<span class="tag">${s.demo?'Demo store':setups.includes(c)?'Configured':'Setup required'}</span></div>
 <h3>What you need</h3><p>${need}</p>
 ${s.demo?'<p>Create a separate store for real orders, or stay in the demo to try this channel.</p>'+button('addStore','Create a store','Plus','primary stretch'):'<h3>Store reference</h3><p class="pilotref">'+esc(pilot)+'</p><p>'+ (setups.includes(c)?'Use the channel card to control imports. Pausing stops new deliveries.':'Share this reference with the OneCommerce operator to link your authorized account. Never send passwords or access tokens in chat. Once linked, enable imports here.')+'</p>'}
 <p>Incoming orders need review. Nothing is sent to customers.</p>`)
}
function scenario(c){
 const site=['Shopify','WooCommerce'].includes(c)
 if(site)return show('Test '+c,'<p>Receive the same fictional checkout twice. The inbox should show one draft for two kurtas, worth ₹2,998. No payment is recorded.</p>', 'Run test',()=>simulate(c,'order'))
 show('Test '+networks[c][0],'<p>Choose a sample conversation. Only your demo store will change.</p>'+
 [['order','New order','Two kurtas, COD and a delivery address'],['change','Quantity change','One kurta, then “Actually make it 3”'],['enquiry','Price enquiry','A Hinglish question about price'],['duplicate','Duplicate message','Receive the same message twice'],['cancellation','Cancellation','Customer changes their mind'],['payment','Payment claim','Payment stays unverified'],['return','Return request','Review before restocking']].map(([key,name,desc])=>actionRow('simulate:'+c+':'+key,'MessagesSquare',name,desc)).join(''))
}
function simulate(channel,scenario){
 return save('simulate',{channel,scenario},'Sample received from '+channel,()=>{go('Inbox');ticket=s.inbox[0].id;inboxTab='All';render()})
}
function inboxPage(){
 const tabs=['All','To review','Confirmed','Closed']
 const rows=s.inbox.filter(r=>inboxTab==='All'||(inboxTab==='To review'?actionable(s,r):inboxTab==='Confirmed'?r.order:r.stage==='Closed'))
 let current=rows.find(r=>r.id===ticket)||rows[0]
 const title=head('Inbox',button('syncNow','Refresh','RefreshCw')+button('go:Channels','Sales channels','Cable'))
 if(!s.inbox.length)return title+`<section class="card padded">${empty('No messages yet','MessagesSquare')}<div class="center">${button('go:Channels','Set up channels','Cable','primary')}</div></section>`
 const list=rows.map(r=>{
   const d=readTicket(s,r)
   return `<button data-act="openTicket:${r.id}" class="thread ${current===r?'picked':''}"><span class="msgavatar">${person(r.name,r.id)}${brandIcon(r.channel)}</span><span class="threadbody"><strong>${esc(r.name)}</strong><small>${esc(r.lines.at(-1))}</small><span class="tag ${d.status.split(' ')[0]}">${d.status}</span></span></button>`
 }).join('')
 return title+`<div class="card mail ${ticket&&current?'opened':''}"><div class="threads"><div class="mailfilters">${tabs.map(x=>`<button data-act="inboxFilter:${x}" class="${inboxTab===x?'chosen':''}">${x}</button>`).join('')}</div>${list||empty('No conversations in this view')}</div>
 <div class="threadDetail">${current?conversation(current):empty('Choose another view or test a message in Sales channels.','MessageCircle')}</div></div>`
}
function conversation(r){
 const d=readTicket(s,r)
 const customer=`<div class="chatname">${ib('backInbox','ChevronLeft','Back to inbox','phoneback')}${person(r.name,r.id)}${via(r.channel)}<span class="tag">${s.demo?'Sample':esc(r.source)}</span></div>`
 const msgs=`<div class="chat"><small>${esc(r.handle)} · ${when(r.at,true)} · ${new Date(r.at).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'})} IST</small>${r.lines.map((t,i)=>`<div class="bubble ${r.directions?.[i]==='outgoing'?'outgoing':''}">${esc(t)}</div>`).join('')}</div>`
 const lineItems=d.matches.map(p=>`<div class="prodline">${tile('Package')}<div><b>${esc(p.name)}</b><small>${esc(p.variant)} · Qty ${p.qty} · ${p.stock} available</small></div><strong>${money(p.qty*p.price)}</strong></div>`).join('')
 const saved=r.order||r.stage==='Closed'
 const service=['Cancellation','Return','Support','Payment check'].includes(d.status)
 const inner=saved?'<h2>'+(r.order?'Order '+ref(r.order)+' confirmed':'Conversation dismissed')+'</h2>':service?'<h2>'+d.status+'</h2><p>Review this request against your existing orders. No order, payment or stock changes have been made.</p>':d.status==='Enquiry'?'<h2>Product enquiry</h2><p>This question has no purchase commitment. No stock has been deducted.</p>':`
 <div class="draftheading">${icon('Sparkles',19)}<h2>Order draft</h2><span class="tag ${d.status.split(' ')[0]}">${d.status}</span></div>
 ${lineItems}
 ${row('Delivery',esc(d.address)||'Awaiting address')}${row('Payment',esc(d.method)+' · Unpaid')}<hr>${row('Order total',money(d.total))}`
 const rename=r.thread?button('alias:'+r.id,'Set customer name','UserRoundPen','link'):''
 const controls=r.order?button('order:'+r.order,'View order','ShoppingBag','primary')+rename:saved?button('dismiss:'+r.id,'Reopen','Undo2')+rename:((d.status==='Ready'?button('approve:'+r.id,'Confirm order','Check','primary'):s.demo&&!r.analysis&&d.status==='Needs address'?button('reply:'+r.id,'Simulate address reply','Reply','primary'):'')+(service?'':button('editTicket:'+r.id,d.status==='Enquiry'?'Create draft':'Edit draft','Pencil'))+rename+button('dismiss:'+r.id,'Dismiss','','link'))
 const composer=!s.demo&&r.source==='Instagram'&&r.thread?'<div class="replybox"><textarea id="instagram-reply-'+r.id+'" maxlength="1000" placeholder="Write a reply to this Instagram customer" aria-label="Instagram reply"></textarea>'+button('sendInstagram:'+r.id,'Send message','Send','primary')+'</div>':''
 return customer+msgs+composer+'<div class="draft">'+(r.analysis?'<p class="origin">'+esc(r.analysis.engine)+(d.status==='Review'?' · Verify products, quantities and totals':'')+'</p>':'')+inner+'<div class="actions">'+controls+'</div></div>'
}

let trialSeq=0
async function trialCall(action,source,fields={}){
 const response=await fetch('/api/trial',{method:'POST',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json','X-OneCommerce':'trial'},body:JSON.stringify({action,source,...fields})})
 const x=await response.json()
 if(!response.ok)throw Error(x.error||'Connection check failed.')
 return x
}
function trialChoices(c){
 const label=networks[c][0]
 show(label+' connection test',
 '<p>Check delivery without creating an order or changing stock.</p>'+
 actionRow('trialRun:'+c,'Activity','Run connection check','Send a signed sample through the hosted callback. No Meta account needed.')+
 actionRow('trialSetup:'+c,'Radio','Test with Meta','Receive one test phrase from another account. Requires a Meta developer app.')+
 actionRow('trialResume:'+c,'History','Resume a test','Check an existing 30-minute Meta test.')+
 (c==='WhatsApp'?'<h3>Using the WhatsApp Business app?</h3><p>Start with Meta’s Cloud API test number. Your daily business number stays unchanged. Connecting the phone app separately requires eligible coexistence onboarding.</p>':'<p>Use a professional Instagram account authorized for messaging in your Meta app.</p>'))
}
function trialForm(c){
 const wa=c==='WhatsApp'
 show(c+' · Developer test',
 '<p>Use a dedicated test app only. Don’t replace a production callback. The test accepts one exact message for 30 minutes.</p>'+
 input(wa?'Meta phone number ID (not your phone number)':'Instagram professional account ID','destination','','text','inputmode="numeric" pattern="[0-9]{5,30}" required autocomplete="off"')+
 input('Test app secret from Meta','secret','','password','autocomplete="off" pattern="[a-fA-F0-9]{32}" required')+
 '<p>OneCommerce sends the test app secret to its receiver over HTTPS and encrypts it for signature checks. Success or stopping removes the key. Expired sessions are disabled and cleared on the next check or test. Never enter a login password here.</p>',
 'Start 30-minute test',fields=>trialAction(c,'start',fields))
}
async function trialAction(c,action,fields={}){
 const seq=++trialSeq
 show(c+' test','<p role="status" data-request="'+seq+'">'+(action==='diagnostic'?'Checking signed message delivery…':'Checking test session…')+'</p>')
 try{
  let result=await trialCall(action,c,fields)
  if(!modal.open||seq!==trialSeq||!modal.querySelector('[data-request="'+seq+'"]'))return
  if(action==='end'){close();toast('Test stopped');return}
  if(!result.active){trialChoices(c);return error('No active Meta test. Choose a test above to begin.')}
  trialResult(result,seq)
 }catch(e){
  if(seq!==trialSeq||!modal.open||!modal.querySelector('[data-request="'+seq+'"]'))return
  const retry=action==='diagnostic'?'trialRun:':action==='end'?'trialStop:':'trialResume:'
  const message=e.message==='Failed to fetch'?'Unable to reach OneCommerce. Check your connection.':e.message
  show('Connection check incomplete','<p>'+esc(message)+'</p><div class="actions">'+button(retry+c,action==='start'?'Check session':'Retry','RefreshCw','primary')+button('trial:'+c,'Test options','List')+'</div>')
 }
}
function trialResult(x,seq){
 const c=x.source
 const end=button('trialStop:'+c,'End test','Square')
 if(x.received){
  return show(x.test?'Connection check passed':'Test message received',
   '<div class="hint">'+(x.test?'Signed sample · No live Meta account used':'Signed callback · Matched your test phrase')+'</div><p>'+esc(x.matched||x.phrase)+'</p>'+
   (x.lines||[]).map(l=>row(esc(l.title)+' × '+l.qty,money(l.total))).join('')+
   row('Payment preference',esc(x.payment))+
   '<p>Demo catalog only. No order, payment or stock changes were made.</p>'+
   (x.test?button('trialSetup:'+c,'Test with Meta','Radio','primary'):end))
 }
 const display=(label,v)=>input(label,'v',v,'text','readonly' )
 const note=x.verified?'<p>Send this exact text from a second account to your test '+(c==='WhatsApp'?'number':'profile')+'. Leave this window open to see the result.</p>'+display('Test message',x.phrase):
  '<p>In your test app’s Meta webhook settings, use these values and subscribe to <b>messages</b>. Avoid changing a production subscription.</p>'+display('Callback URL',x.url)+display('Verification token',x.token)
 show(c+' · Waiting for '+(x.verified?'message':'verification'),'<div data-check="'+seq+'">'+note+'<p>Expires at '+new Date(x.expires).toLocaleTimeString('en-IN')+' local time. Other messages are ignored.</p>'+end+'</div>')
 const waiting=()=>modal.open&&trialSeq===seq&&modal.querySelector('[data-check="'+seq+'"]')
 const poll=async()=>{
  if(!waiting())return
  try{
   const next=await trialCall('status',c)
   if(!waiting())return
   if(!next.active){close();toast('Test session ended.');return}
   if(next.received||next.verified!==x.verified||next.url!==x.url)return trialResult(next,seq)
   setTimeout(poll,3000)
  }catch{if(waiting())error('Connection lost. Reopen the test to check again.')}
 }
 setTimeout(poll,3000)
}

// A real WhatsApp connection belongs to a private store. Never pair the demo.
async function whatsappRequest(action,fields={},store=id){
 const res=await fetch('/api/whatsapp/'+Number(store),{method:'POST',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json','X-OneCommerce':'whatsapp'},body:JSON.stringify({action,...fields})})
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Sign in again to manage WhatsApp.')
 const result=await res.json()
 if(!res.ok)throw Error(result.error||'Could not reach WhatsApp.')
 return result
}
function waSetup(){
 if(s.demo)return show('Connect WhatsApp Business','<p>Choose a private store for incoming customer messages. Demo orders and products stay separate.</p>'+
 stores.filter(x=>!x.demo).map(x=>actionRow('waStore:'+x.id,'Store',x.name,'Open store and connect WhatsApp')).join('')+button('addStore','Create a private store','Plus','primary stretch'))
 if(s.whatsapp)return manageWA('info')
 show('Connect WhatsApp Business','<p>Choose how your business number is registered.</p>'+
 actionRow('waCloud','Cloud','WhatsApp Cloud API','My number is already registered with a Meta developer app.')+
 actionRow('waMobile','Smartphone','WhatsApp Business phone app','Keep using the same number on your phone.')+
 '<p>Unsure? Check your WhatsApp API Setup in Meta for Developers. Do not delete your mobile account or replace an active provider connection.</p>')
}
function waCloud(){
 const numeric='inputmode="numeric" pattern="[0-9]{5,30}" required autocomplete="off"'
 const confidential='required autocomplete="off" spellcheck="false"'
 show('Link a Cloud API number','<p>Use your own Meta business app with WhatsApp management access. Only continue if you administer it and can configure its webhook.</p>'+
 input('WhatsApp Business Account ID','business','','text',numeric)+
 input('Phone number ID','destination','','text',numeric)+
 input('Meta access token','access','','password',confidential)+
 input('Meta app secret','secret','','password',confidential+' pattern="[0-9a-fA-F]{32}"')+
 '<p>The token is used once to verify your number with Meta. OneCommerce encrypts the app secret to check incoming signatures until you disconnect.</p>'+
 '<label class="waConsent"><input type="checkbox" name="authorized" required><span>I am authorized to receive and store new WhatsApp customer messages in '+esc(s.name)+'.</span></label>',
 'Verify with Meta',d=>manageWA('pair',{business:d.business.trim(),destination:d.destination.trim(),access:d.access.trim(),secret:d.secret.trim(),authorized:d.authorized==='on'}))
}
async function manageWA(action,fields={}){
 if(busy)return
 busy=true
 const current=id
 show('WhatsApp Business','<p role="status">Checking your connection…</p>')
 try{
  const info=await whatsappRequest(action,fields,current)
  if(id!==current)return
  await request(undefined,current)
  render()
  if(action==='disconnect'){close();return toast('WhatsApp imports stopped. Messages already imported were kept.')}
  if(!info.paired){close();return waSetup()}
  const copy=(label,v)=>input(label,'copy',v,'text','readonly')
  const state=info.received?'Message received':info.verified?'Callback verified · Waiting for a message':'Finish setup in Meta'
  show('WhatsApp Business','<h3>'+esc(info.name||s.name)+'</h3><p>'+esc(info.number)+' · '+state+'</p>'+
   (!info.verified?'<p>In your dedicated Meta app, go to WhatsApp webhook configuration. Use these values to verify the callback, subscribe to <b>messages</b> and confirm the app is subscribed to your business account. Leave existing production integrations untouched.</p>'+
    copy('Callback URL',info.url)+copy('Verify token',info.verify):
    '<p>New supported texts and captions are collected while the dashboard is closed. Open the inbox to sync them. No replies or payments are sent.</p>')+
   '<div class="actions">'+button('waRefresh','Refresh status','RefreshCw','primary')+button('go:Inbox','Open inbox','MessagesSquare')+button('waRemove','Disconnect','Unplug','link')+'</div>')
 }catch(err){
  show('WhatsApp connection','<p>'+esc(err.message)+'</p>'+button('waSetup','Back to connection','Cable','primary'))
 }finally{busy=false}
}
async function waSync(){
 try{await whatsappRequest('sync');await load(id)}catch(e){error(e.message)}
}
async function instagramRequest(action,fields={},store=id){
 const res=await fetch('/api/instagram/'+Number(store),{method:'POST',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json','X-OneCommerce':'instagram'},body:JSON.stringify({action,...fields})})
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Sign in again to manage Instagram.')
 const result=await res.json()
 if(!res.ok)throw Error(result.error||'Could not reach Instagram.')
 return result
}
function igSetup(){
 if(s.demo)return show('Connect Instagram','<p>Choose a private store before connecting an organizer Instagram account. Demo orders and products stay separate.</p>'+stores.filter(x=>!x.demo).map(x=>actionRow('igStore:'+x.id,'Store',x.name,'Open store and connect Instagram')).join('')+button('addStore','Create a private store','Plus','primary stretch'))
 const accounts=Array.isArray(s.instagram)?s.instagram:[]
 if(accounts.length)return show('Instagram accounts',accounts.map(account=>actionRow('igRemove:'+account.id,'Instagram',account.name,'@'+account.username+' · Disconnect this account')).join('')+button('igConnect','Add another account','Plus','primary stretch'))
 show('Connect Instagram','<p>Sign in with Meta to authorize one or more professional Instagram accounts. OneCommerce never asks for your Instagram password.</p><p>After Meta confirms access, we save only the profile details needed to identify each account in this store.</p>','Continue to Instagram',()=>manageInstagram('start'))
}
async function manageInstagram(action,fields={}){
 if(busy)return
 busy=true
 const current=id
 const stopLoading=loading(modal.querySelector('button[type="submit"]')||document.querySelector('[data-act="igConnect"]'),action==='start'?'Connecting…':'Working…')
 try{
  if(action==='start'){
   const result=await instagramRequest(action,fields,current)
   const authorizeUrl=new URL(result.authorizeUrl)
   if(authorizeUrl.protocol!=='https:'||!['www.facebook.com','business.facebook.com'].includes(authorizeUrl.hostname))throw Error('Instagram returned an invalid login address.')
   location.assign(authorizeUrl.toString())
   return
  }
  await instagramRequest(action,fields,current)
  if(id!==current)return
  await request(undefined,current)
  render()
  if(action==='disconnect')toast('Instagram account disconnected')
 }catch(error){
  show('Instagram connection','<p>'+esc(error.message)+'</p>'+button('igSetup','Back to Instagram','Cable','primary'))
 }finally{busy=false;stopLoading()}
}
async function igSync(){
 try{await instagramRequest('sync');await load(id)}catch(error){if(error instanceof Error)toast(error.message)}
}
async function sendInstagram(ticketId){
 if(busy)return
 const r=find(s.inbox,ticketId),field=document.querySelector('#instagram-reply-'+ticketId),text=field?.value.trim()||''
 if(!text)return toast('Write a message first.')
 busy=true
 const stopLoading=loading(document.querySelector('[data-act="sendInstagram:'+ticketId+'"]'),'Sending…')
 if(field)field.disabled=true
 try{
  await instagramRequest('send',{ticket:ticketId,text,revision},id)
  await request(undefined,id)
  ticket=ticketId
  render()
  toast('Instagram message sent')
 }catch(error){toast(error.message)}finally{busy=false;if(field?.isConnected)field.disabled=false;stopLoading()}
}
