export const $=q=>document.querySelector(q)
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const money=v=>'₹'+(Math.abs(v)/100).toLocaleString('en-IN',{minimumFractionDigits:v%100?2:0,maximumFractionDigits:2})
export const signed=v=>(v<0?'−':'')+money(v)
export const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0)
export const when=(d,short=false)=>new Date(d).toLocaleDateString('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:short?undefined:'numeric'})
export const icon=(name,size=18,sw=1.8)=>{
 const parts=lucide.icons[name]
 if(!parts){console.warn(name);return ''}
 return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round">'+parts.map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
}
export const button=(action,label,ico='',cls='',extra='')=>`<button type="button" data-act="${action}" class="btn ${cls}" ${extra}>${ico?icon(ico,17):''}${label}</button>`
export const ib=(a,i,title,cls='')=>`<button type="button" class="iconbtn ${cls}" title="${title}" aria-label="${title}" data-act="${a}">${icon(i,19)}</button>`
export const initials=name=>esc(name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())
export const person=(name,n=0)=>`<span class="person"><span class="avatar a${n%6}">${initials(name)}</span>${esc(name)}</span>`
export const pill=text=>`<span class="pill ${text.replaceAll(' ','-')}">${esc(text)}</span>`
export const via=c=>`<span class="via"><span class="channel ${c}">${c==='WhatsApp'?'<svg viewBox="0 0 24 24" width="18" height="18"><path fill="#1fc466" d="M12 1a11 11 0 0 0-9.4 16.7L1 23l5.6-1.5A11 11 0 1 0 12 1"/><path fill="#fff" d="M8 5.8c.5 0 .65.16.86.6l1.1 2.5c.27.7-.5 1.4-1 1.9-.3.32.16 1 1.29 2.18.87.84 2.36 1.66 2.8 1.66.5 0 1.2-1.22 1.45-1.5.25-.28.54-.25.98-.05l2.3 1.14c.72.34.22 1.9-.37 2.52-1.3 1.34-3 1.21-5.2.15-2.2-.93-4.85-3.48-6.02-5.75C4.93 8.74 6.35 5.8 8 5.8"/></svg>':c==='Instagram'?'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="white" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".5"/></svg>':icon(c==='Website'?'Globe':c==='In-store'?'Store':'Layers',16)}</span>${c}</span>`
export const empty=(msg,ico='Inbox')=>`<div class="empty">${icon(ico,27)}${esc(msg)}</div>`
export const options=(list,value)=>list.map(x=>`<option ${x===value?'selected':''}>${esc(x)}</option>`).join('')
export const paise=n=>Math.round(Number(n)*100)
export const csvData=rows=>rows.map(r=>r.map(v=>{let str=String(v??'');if(typeof v==='string'&&/^\s*[=+@-]/.test(str))str="'"+str;return '"'+str.replaceAll('"','""')+'"'}).join(',')).join('\r\n')
export function download(name,data,type='text/csv'){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type}))
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
export function table(headers,rows,none){
 return rows.length?`<div class="scroll"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:empty(none||'No matching records')
}
export const tr=(action,cells)=>`<tr data-act="${action}" tabindex="0">${cells.map(v=>`<td>${v}</td>`).join('')}<td>${icon('ChevronRight',16)}</td></tr>`
