import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import app from '../dashboard/dist/server/index.js'
import receiver from '../receiver/dist/server/index.js'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('../receiver/drizzle/0000_trials.sql',import.meta.url),'utf8'))
const env={CALLBACK_KEY:randomBytes(32).toString('hex')}
const other={CONTROL_KEY:env.CALLBACK_KEY,ENCRYPTION_KEY:randomBytes(32).toString('hex'),DB:{prepare(sql){const s=db.prepare(sql);return {bind(...a){return {first:()=>s.get(...a),run:()=>s.run(...a)}}}}}}
const send=(action,source='WhatsApp',fields={})=>app.fetch(new Request('https://example.invalid/api/trial',{method:'POST',headers:{'oai-authenticated-user-id':'qa','x-onecommerce':'trial','content-type':'application/json'},body:JSON.stringify({action,source,...fields})}),env)
globalThis.fetch=async(url,options)=>{
 if(options.redirect!=='manual')throw Error('Expected manual redirect handling')
 return receiver.fetch(new Request(url,options),other)
}
for (const source of ['WhatsApp','Instagram']){
 const res=await send('diagnostic',source),data=await res.json()
 assert.equal(res.status,200,JSON.stringify(data))
 assert.equal(data.lines[0].total,299800)
 assert.equal(data.payment,'COD')
 assert.equal((await (await send('status',source)).json()).active,false)
 const start=await (await send('start',source,{destination:'99887766',secret:randomBytes(16).toString('hex')})).json()
 assert.equal(start.active,true)
 assert.equal((await (await send('status',source)).json()).url,start.url)
 assert.equal((await (await send('end',source)).json()).active,false)
 console.log(source,'passed')
}
globalThis.fetch=async()=>{throw new Error('Network error')}
const res=await send('diagnostic')
assert.equal(res.status,502)
assert.match((await res.json()).error,/during start/)
console.log('Transient failure returns actionable stage')
