import {blank} from './business.js'
import {dateKey,shift,channels,phases,ref} from './public/model.js'
export function seed(){
 const s=blank('Mira Studio','Ananya Rao')
 let n=4311
 const rand=limit=>{n=(n*16807)%2147483647;return Math.floor(n/2147483647*limit)}
 s.demo=true
 const today=dateKey()
 s.products=[
 ['Indigo block print kurta','Indigo / M',1499,22],['Linen co-ord set','Sage / L',2499,4],
 ['Pearl drop earrings','Gold',899,46],['Cotton midi dress','Ivory / S',1899,13],['Floral wrap top','Blush / M',1199,16],
 ['Everyday tote','Olive',799,2],['Chanderi dupatta','Rose',1299,15],['Ribbed tank top','Black / S',599,33],
 ['Linen co-ord set','Sage / M',2499,17],['Floral wrap top','Blush / L',1199,0],['Cotton midi dress','Ivory / M',1899,24],
 ['Everyday tote','Black',799,20],['Indigo block print kurta','Indigo / L',1499,29],['Chanderi dupatta','Teal',1299,8]
 ].map(([name,variant,price,stock],i)=>({name,variant,price:100*price,stock,low:5,sku:'MS-'+(101+i),id:i+1}))
 const first='Aarohi Naina Saanvi Leena Divya Dia Riya Simran Avni Sana Pooja Jasleen Neha Aisha Anika Ishita Siya Rashi Kavya Kritika Anjali Megha Tanvi Juhi Shreya Sneha Aditi Meera Akshara Deepa'.split(' ')
 const last='Verma Shah Kapoor Iyer Jain Agarwal Das Sharma Rao Mehta Patel Roy Desai Malhotra Khanna Singh Bhat Sen Gupta Nair'.split(' ')
 const names=['Priya Sharma','Rohan Mehta','Aisha Khan','Neha Gupta','Arjun Patel','Isha Singh','Kavya Rao','Ananya Joshi']
 s.customers=Array.from({length:190},(_,i)=>({id:i+1,name:names[i]||first[i%30]+' '+last[(i*7+Math.floor(i/30))%20],phone:'',address:'',date:shift(today,-(i%50))}))
 const counts=[11,16,10,18,13,19,20, 10,19,14,24,16,22,27]
 const recent=[0,1,2,0,3,1,0,2], products=[1,3,2,4,6,7,5,2]
 for(let day=0;day<60;day++){
  const date=shift(today,-day)
  const count=counts[13-day]||5+rand(12)
  for(let i=0;i<count;i++){
    const j=s.orders.length,id=1846-j
    const time=Date.parse(date+'T17:00:00+05:30')-i*1000*60*23
    const customer=s.customers[j<8?j:8+rand(182)]
    const p=s.products[products[j]?products[j]-1:rand(s.products.length)]
    const {sku,price,name,variant}=p
    const total=price
    const r=rand(100)
    const channel=channels[recent[j]??(r<44?0:r<71?1:r<90?2:3)]
    const pending=[1,4,7,9,13,18,23,26,30,34,38,40,44].includes(j)||(j>=132&&j<149)
    const status=phases[[0,2,3,1,0,2,0,1][j]??(j<17?0:j<22?1:j<44?2:3)]
    const method=pending?'COD':['UPI','Card','Cash'][rand(3)]
    const events=phases.slice(0,phases.indexOf(status)+1).map((name,k)=>({name:k?name:'Order created',time:time+k*60000}))
    s.orders.push({id,date,time,customer:customer.id,buyer:customer.name,phone:'',address:'',channel,status,notes:'',method,items:[{product:p.id,sku,name,variant,price,qty:1}],shipping:0,discount:0,total,payments:pending?[]:[{date,method,amount:total,note:''}],events})
    if(!customer.seen){customer.date=date;customer.seen=true}
    else customer.date=date
  }
 }
 const remaining=s.products.map(p=>p.stock)
 for(const o of s.orders){
   let product=o.items[0].product
   s.moves.push({product,qty:-1,stock:remaining[product-1]++,reason:ref(o.id),time:o.time})
 }
 s.expenses=['Courier invoices','Kraft mailers','Instagram promotion','Fabric purchase','Store rent','Courier invoices','Packaging labels'].map((name,i)=>({id:7-i,name,category:['Shipping','Packaging','Marketing','Stock purchases','Rent','Shipping','Packaging'][i],method:'UPI',date:shift(today,-[0,1,2,4,6,9,11][i]),amount:[1620,800,3500,9200,15000,1530,540][i]*100,note:''}))
 return s
}
