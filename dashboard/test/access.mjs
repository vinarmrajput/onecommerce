import {test} from 'node:test'
import assert from 'node:assert/strict'
import app from '../dist/server/index.js'
test('Live WhatsApp setup requires an authenticated account before any access',async()=>{
 const result=await app.fetch(new Request('https://localhost/api/whatsapp/2',{method:'POST'}),{})
 assert.equal(result.status,401)
})
