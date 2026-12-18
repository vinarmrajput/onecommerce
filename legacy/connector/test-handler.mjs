import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
const src=readFileSync(new URL('./connector.mjs',import.meta.url),'utf8').split(' if(testing){await selftest()')[0]
process.env.DEMO='0'
process.env.PUBLIC_URL='https://example.invalid'
process.env.META_APP_SECRET='local-test-value'
process.env.MERCHANT_KEYS=JSON.stringify({Example:'0'.repeat(40)})
process.env.VERIFY_TOKEN='test'.repeat(10)
process.env.GRAPH_VERSION='v23.0'
for (const k of ['META_APP_ID','WA_CONFIG_ID','IG_APP_ID','IG_APP_SECRET','OPENAI_API_KEY'])process.env[k]='fixture'
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'onecommerce-hook-'))
const test=`
const {Readable}=await import('node:stream')
bind('Example','WhatsApp','55')
bind('Example','Instagram','77')
const invoke=async (event,signed=true)=>{
 const raw=Buffer.from(JSON.stringify(event))
 const req=Readable.from([raw]);req.method='POST';req.url='/webhook'
 req.headers={'x-hub-signature-256':'sha256='+createHmac('sha256',signed?'local-test-value':'wrong-key').update(raw).digest('hex')}
 let code
 await route(req,{setHeader(){},writeHead(status){code=status},end(){}})
 return code
}
for(const evt of fixtures('55','77')){
 assert.equal(await invoke(evt,false),403)
 assert.equal(await invoke(evt),200)
 assert.equal(await invoke(evt),200)
}
assert.equal(feed('Example',0).records.length,2)
globalThis.fetch=async(url,opt)=>{
 const input=JSON.parse(opt.body).input
 const wa=input.includes('Indigo')
 const data={intent:'order',payment:wa?'COD':'',address:wa?'Sample Lane':'',uncertain:false,customer:'',items:[wa?{product:'Indigo kurta',quantity:2,evidence:'2 Indigo kurta M',variant:'M'}:{product:'Sage co-ord',quantity:1,evidence:'1 Sage co-ord L',variant:'L'}]}
 return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(data)}]}]})}
}
run('UPDATE inbox SET due=0')
while(await job()){}
assert.deepEqual(feed('Example',0).records.map(r=>r.status).sort(),['Draft','Review'])
assert.equal(feed('Other',0).records.length,0)
console.log('Signed events accepted, invalid signatures rejected, replays ignored. Two synthetic AI replies validated. Merchant access scoped.')
db.close()
`
try {
 await import('data:text/javascript;base64,'+Buffer.from(src+test).toString('base64'))
} finally {
 rmSync(process.env.DATA_DIR,{recursive:true,force:true})
}
