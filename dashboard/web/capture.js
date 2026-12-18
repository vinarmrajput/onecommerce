import {paise} from './helpers.js'
const clean=s=>' '+s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' '
export function parseMessage(text,products){
 const phone=text.match(/(?:\+?91[ -]?)?\b[6-9]\d{9}\b/)?.[0]||''
 const name=text.match(/(?:name|customer)\s*[:=-]\s*([^,;\n]+)/i)?.[1]?.trim()||''
 const address=text.match(/address\s*[:=-]\s*([^;\n]+)/i)?.[1]?.trim()||''
 const items=[],missing=[]
 const pieces=text.replace(/^(?:address|name|customer|phone)\s*[:=-].*$/gim,'').split(/[;\n,]|\band\b|\baur\b/i)
 for(let part of pieces){
   if(/^\s*(customer|name|phone|address)\s*[:=-]/i.test(part))continue
   const line=clean(part)
   const match=products.map(p=>{
    const tokens=clean(p.name).trim().split(' ')
    const variant=clean(p.variant).trim().split(' ').filter(Boolean)
    const has=t=>line.includes(' '+t+' ')
    const hits=tokens.filter(has).length
    const exact=line.includes(clean(p.sku))
    return {p,score:exact?1000:hits>=Math.min(2,tokens.length)?hits*3+variant.filter(has).length:0}
   }).filter(x=>x.score).sort((a,b)=>b.score-a.score)
   if(!match[0]||match[0].score===match[1]?.score){
     if(part.trim()&&!/^(cod|upi|cash|please|thanks)$/i.test(part.trim()))missing.push(part.trim())
     continue
   }
   const p=match[0].p
   const quantity=part.toLowerCase().replace(p.sku.toLowerCase(),'').replace(phone,'').match(/(?:qty\s*[:=]?\s*|\bx\s*|\b)(\d{1,3}|one|two|three|four|five)\b/)
   const word=quantity?.[1]
   const qty=Number(word)||['','one','two','three','four','five'].indexOf(word)
   items.push({product:p.id,qty:qty>0?qty:1})
 }
 return {name,address,phone,method:/\bcod\b|cash on delivery/i.test(text)?'COD':'UPI',items,missing}
}
export function importCSV(raw){
 const rows=[]
 let row=[],field='',quoted=false
 for(let i=0;i<=raw.length;i++){
   const c=raw[i]??'\n'
   if(c==='"'){
     if(quoted&&raw[i+1]==='"'){field+='"';i++}else quoted=!quoted
   }else if(!quoted&&(c===','||c==='\n')){
     row.push(field.trim());field=''
     if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
   }else field+=c
 }
 if(quoted||rows.shift()?.join(',').toLowerCase()!=='name,variant,sku,price,stock,low')throw Error('Use the template headers in the same order.')
 return rows.map((cells,i)=>{
   const [name,variant,sku,price,stock,low]=cells
   if(cells.length!==6||!price||!stock||!low)throw Error('Missing data in row '+(i+2)+'.')
   return {name,variant,sku,price:paise(price),stock:+stock,low:+low}
 })
}
