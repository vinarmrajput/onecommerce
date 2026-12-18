import {shift,dateKey,channels,due,active} from './model.js'
import {$,money,sum,when,icon,button,empty,signed,esc} from './helpers.js'

const tones=['#5059ed','#13b8a0','#9256ed','#ff9c41','#9aa8be']
export function stats(s,days){
 const today=dateKey(),n=+days
 const dates=Array.from({length:2*n},(_,i)=>shift(today,i+1-2*n))
 const daily=Object.fromEntries(dates.map(d=>[d,[0,0,0,0]]))
 const orders=s.orders.filter(o=>active(o)&&daily[o.date])
 for(const o of orders){
   let row=daily[o.date];row[0]+=o.total;row[1]++;row[2]=Math.round(row[0]/row[1]);row[3]+=due(o)
 }
 const series=[0,1,2,3].map(i=>dates.map(d=>daily[d][i]))
 const start=dates[n],current=orders.filter(o=>o.date>=start)
 return {series,current,start,days:n,dates:dates.slice(n),old:dates.slice(0,n)}
}
function path(pts){
 if(pts.length<2)return ''
 let result='M'+pts[0]
 const dy=pts.slice(1).map(([x,y],i)=>y-pts[i][1])
 const slope=pts.map((p,i)=>!i?dy[0]:i===dy.length?dy[i-1]:dy[i]*dy[i-1]<=0?0:2*dy[i]*dy[i-1]/(dy[i]+dy[i-1]))
 for(let i=1;i<pts.length;i++){
   const [x,y]=pts[i], [px,py]=pts[i-1],dx=(x-px)/3
   result+=' C'+[px+dx,py+slope[i-1]/3,x-dx,y-slope[i]/3,x,y]
 }
 return result
}
function line(points,i,h,color,width){
 const p=path(points),last=points.at(-1)[0]
 return `<defs><linearGradient x1="0" y1="0" x2="0" y2="1" id="t${i}"><stop offset="0%" stop-color="${color}" stop-opacity="0.21"/><stop offset="100%" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>
 <path d="${p} L${last},${h} L0,${h} Z" fill="url(#t${i})"/><path d="${p}" stroke="${color}" fill="none" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
}
function spark(row,i){
 const data=row.slice(-Math.min(10,row.length)),min=Math.min(...data),max=Math.max(...data)
 return `<svg class="spark" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 45">${line(data.map((v,j)=>[j*100/(data.length-1),37-(v-min)*32/(max-min||1)]),i,45,tones[i],1.9)}</svg>`
}
function metrics({series,days}){
 const names=['Total sales','Total orders','Avg. order value','Pending payments']
 function total(i,prev=false){
   const sumRow=k=>sum(prev?series[k].slice(0,days):series[k].slice(days),v=>v)
   return i===2?Math.round(sumRow(0)/(sumRow(1)||1)):sumRow(i)
 }
 return '<div class="metrics">'+names.map((name,i)=>{
   const v=total(i),p=total(i,true),delta=p?Math.round((v-p)*1000/p)/10:0
   return `<button data-act="metric:${i}" class="card metric" style="--tone:${tones[i]}"><div class="metric-label"><span class="tile">${icon(['IndianRupee','ShoppingBag','ChartNoAxesCombined','Wallet'][i],18,2)}</span>${name}</div>
   <div class="metric-num ${money(v).length>10?"long":""}">${i===1?v:money(v)}</div><div class="trend"><b class="${(i===3?delta>0:delta<0)?'down':''}">${p?icon(delta>0?'ArrowUpRight':delta<0?'ArrowDownRight':'Minus',14,2.4)+Math.abs(delta)+'%':'—'}</b> vs ${days===1?"yesterday":"prev. "+days+" days"}</div>${spark(series[i],i)}</button>`
 }).join('')+'</div>'
}
function plot(stats,mode){
 const {series,days,dates}=stats
 const count=mode==='Orders'
 const [a,b]=[1,0].map(k=>series[count?1:0].slice(k*days,k*days+days).map((v,j,arr)=>mode==='Cumulative'?sum(arr.slice(0,j+1),x=>x):v))
 const yMax=Math.max(...a,...b,count?4:400)
 const scale=10**Math.floor(Math.log10(yMax/4))
 const step=Math.ceil((yMax)/(4*scale))*scale
 const height=184,width=600
 const points=row=>row.map((v,i)=>[width*i/(days-1),height*(1-v/(4*step))])
 const format=v=>{const val=count?v:v/100;return (count?'':'₹')+(val>=100000?(Math.round(val/1000)/100)+'L':val>=1000?val/1000+'k':val)}
 const labels=Math.min(7,days)
 return `<section class="card plotcard"><div class="cardheading"><h2>${count?'Order':'Sales'} overview</h2><label class="mini-select">${mode}${icon('ChevronDown',14)}<select id="mode" aria-label="Chart mode">${['Daily','Cumulative','Orders'].map(v=>'<option '+(v===mode?'selected':'')+'>'+v+'</option>').join('')}</select></label></div>
 <div class="legend"><span>Last ${days} days</span><span>Previous ${days} days</span></div>
 <div class="plot" id="plot">
 ${[0,1,2,3,4].map(i=>`<div class="gridline" style="bottom:${i*25}%"><span>${format(step*i)}</span></div>`).join('')}
 ${Array.from({length:labels},(_,i)=>{const j=Math.round((days-1)*i/(labels-1));return `<span class="tick" style="left:${100*j/(days-1)}%">${when(dates[j],true)}</span>`}).join('')}
 <svg viewBox="0 0 600 184" preserveAspectRatio="none">
 <path d="${path(points(b))}" fill="none" stroke="#bac2d8" stroke-dasharray="5 5" stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
 ${line(points(a),4,height,tones[0],2.8)}</svg>
 ${a.map((v,i)=>`<button class="hit" aria-label="${when(dates[i])}, ${count?v:money(v)}" style="left:${100*i/(days-1)}%;width:${100/(days-1)}%;--y:${100*points(a)[i][1]/height}%"><span></span><div class="tooltip ${i>=days/2?'lefttip':''}"><strong>${when(dates[i])}</strong><br>${count?v+' orders':money(v)}<br><small>${when(stats.old[i],true)} · ${count?b[i]:money(b[i])}</small></div></button>`).join('')}
 </div></section>`
}
function donut({current},reports=false){
 const n=current.length,rows=channels.map((c,i)=>({c,i,num:current.filter(o=>o.channel===c).length})).filter(r=>r.num||r.i<4)
 let cumulative=0
 return `<section class="card donutcard"><div class="cardheading"><h2>Orders by channel</h2>${reports?'':button('go:Reports',icon('ArrowUpRight',18),'','ghost','aria-label="View channel report"')}</div>
 <div class="donutbody"><div class="donut"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="#f2f4f8" stroke-width="17"/>${rows.map(({i,c,num})=>{
 const part=100*num/(n||1),pos=cumulative;cumulative+=part
 return num?`<circle data-act="channel:${c}" cx="60" cy="60" r="50" pathLength="100" fill="none" stroke="${tones[i]}" stroke-width="17" stroke-dasharray="${part===100?100:Math.max(.15,part-.65)} 100" stroke-dashoffset="${-pos}" transform="rotate(-90 60 60)"><title>${c} · ${num} orders</title></circle>`:''
 }).join('')}</svg><div><strong>${n}</strong>Total orders</div></div>
 <div class="channelList">${rows.map(({i,c,num})=>`<button data-act="channel:${c}"><i style="background:${tones[i]}"></i>${c}<b>${Math.round(num*100/(n||1))}%</b></button>`).join('')}</div></div></section>`
}
function today(s,st){
 const day=st.start
 const transactions=s.orders.flatMap(o=>o.payments).filter(p=>p.date===day)
 const incoming=sum(transactions.filter(p=>p.amount>0),p=>p.amount)
 const refunds=-sum(transactions.filter(p=>p.amount<0),p=>p.amount)
 const expenses=sum(s.expenses.filter(e=>e.date===day),e=>e.amount)
 const rows=[['Payments received',incoming],['Refunds paid',refunds],['Expenses',expenses],['Net cash flow',incoming-refunds-expenses]]
 return `<section class="card daily"><div class="cardheading"><h2>Daily cash summary</h2>${when(day)}</div>
 ${rows.map(([k,value])=>'<div class="detail"><span>'+k+'</span><b>'+signed(value)+'</b></div>').join('')}
 ${button('report','Export daily report','Download','link')}</section>`
}
export function overview(s,st,mode,table){
 return metrics(st)+'<div class="charts">'+(st.days===1?today(s,st):plot(st,mode))+donut(st)+'</div><section class="card recent"><div class="cardheading"><h2>Recent orders</h2>'+button('go:Orders','View all '+icon('ArrowRight',15),'','link')+'</div>'+table+'</section>'
}
export function reports(s,st){
 const {current,start,days}=st
 const receipts=s.orders.flatMap(o=>o.payments).filter(p=>p.date>=start)
 const collected=sum(receipts,p=>p.amount),expenses=sum(s.expenses.filter(e=>e.date>=start),e=>e.amount)
 const products=s.products.map(p=>({p,qty:sum(current.flatMap(o=>o.items).filter(i=>i.product===p.id),i=>i.qty)})).filter(o=>o.qty).sort((a,b)=>b.qty-a.qty)
 return `<div class="summary">${[['Payments received, net',collected],['Expenses',expenses],['Net cash flow',collected-expenses]].map(([k,v])=>`<div class="card">${k}<strong>${signed(v)}</strong></div>`).join('')}</div><div class="charts">${days===1?today(s,st):plot(st,'Cumulative')}${donut(st,true)}</div>
 <section class="card padded"><h2>Top products by units sold</h2>${products.length?products.map(({p,qty})=>`<button class="rank" data-act="product:${p.id}"><span>${esc(p.name)} · ${esc(p.variant)}</span><div><i style="width:${qty/products[0].qty*100}%"></i></div><b>${qty}</b></button>`).join(''):empty('No sales in this period')}</section>`
}
