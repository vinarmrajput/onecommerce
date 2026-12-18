import {createInterface} from 'node:readline'
import app from '../dashboard/dist/server/index.js'
const reader=createInterface({input:process.stdin})
console.log('Ready')
for await (const key of reader){
 const env={CALLBACK_KEY:key}
 for(const source of ['WhatsApp','Instagram']){
  const req=new Request('https://private.invalid/api/trial',{method:'POST',headers:{'oai-authenticated-user-id':'controlled-test-'+crypto.randomUUID(),'x-onecommerce':'trial','content-type':'application/json'},body:JSON.stringify({action:'diagnostic',source})})
  const r=await app.fetch(req,env)
  const out=await r.json()
  console.log(source,r.status,out.error||'',out.test,!!out.received,out.lines?.[0]?.qty,out.lines?.[0]?.total,out.payment)
 }
 reader.close();break
}
