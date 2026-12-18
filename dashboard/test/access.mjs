import {test} from 'node:test'
import assert from 'node:assert/strict'
import app from '../dist/server/index.js'
import {localDB} from '../scripts/database.mjs'
test('Live WhatsApp setup requires an authenticated account before any access',async()=>{
 const result=await app.fetch(new Request('https://localhost/api/whatsapp/2',{method:'POST'}),{})
 assert.equal(result.status,401)
})
test('Instagram review mode serves the focused entry point and a private store',async()=>{
 const env={DB:localDB(),REVIEW_MODE:true,RECEIVER_ORIGIN:'https://receiver.example'}
 const page=await app.fetch(new Request('https://localhost/'),env)
 assert.equal(page.status,200)
 assert.match(await page.text(),/data-review-mode="instagram"/)
 const response=await app.fetch(new Request('https://localhost/api/stores/1',{headers:{'oai-authenticated-user-id':'review-owner'}}),env)
 assert.equal(response.status,200)
 const body=await response.json()
 assert.equal(body.store.demo,false)
 assert.equal(body.store.name,'Instagram Review Store')
 assert.equal(body.stores.some(row=>row.demo),false)
})
