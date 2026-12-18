import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {writeFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {dateKey} from '../public/model.js'
test('Writes are atomic, stale updates are rejected and backups preserve stores',async t=>{
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,DB:':memory:',HOST:'127.0.0.1',PORT:'0'}})
 t.after(()=>child.kill())
 const [out]=await once(child.stdout,'data')
 const root='http://127.0.0.1:'+String(out).trim().split(' ').at(-1)
 const send=(action,data,revision)=>fetch(root+'/api',{method:'POST',headers:{'Content-Type':'application/json','X-OneCommerce':'store'},body:JSON.stringify({id:2,revision,action,data})})
 const initial=await send('create',{name:'Test',owner:'Office'})
 assert.equal((await initial.json()).id,2)
 const product={name:'Tee',sku:'TEE',price:25000,stock:2,low:1}
 assert.equal((await send('product',product,1)).status,200)
 const data={customer:0,buyer:{name:'New buyer'},date:dateKey(),shipping:0,amount:0,discount:0,method:'Cash',channel:'In-store',items:[{product:1,qty:1},{product:1,qty:2}]}
 assert.equal((await send('order',data,2)).status,400)
 const snapshot=await (await fetch(root+'/api?id=2')).json()
 assert.equal(snapshot.store.products[0].stock,2)
 assert.equal(snapshot.store.orders.length,0)
 assert.equal(snapshot.revision,2)
 data.items=[{product:1,qty:2}]
 const responses=await Promise.all([send('order',data,2),send('order',data,2)])
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
 const dir=mkdtempSync(join(tmpdir(),'oc-test-')),file=join(dir,'backup.sqlite')
 const copy=await fetch(root+'/snapshot')
 writeFileSync(file,Buffer.from(await copy.arrayBuffer()))
 const db=new DatabaseSync(file,{readOnly:true})
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
 const restored=JSON.parse(db.prepare('SELECT body FROM stores WHERE id=2').get().body)
 assert.equal(restored.products[0].stock,0)
 assert.equal(restored.orders.length,1)
 assert.equal(restored.orders[0].total,50000)
 db.close()
 unlinkSync(file);rmdirSync(dir)
})
