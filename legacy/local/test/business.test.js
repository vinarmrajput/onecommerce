import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,change} from '../business.js'
import {dateKey,due,payState} from '../public/model.js'
import {parseMessage,importCSV} from '../public/capture.js'
import {stats} from '../public/dashboard.js'
const product={name:'Everyday tote',variant:'Black',sku:'TOTE-1',price:79900,stock:3,low:1}
const order={items:[{product:1,qty:2}],buyer:{name:'Asha'},shipping:10000,discount:2000,date:dateKey(),method:'UPI',amount:20000,channel:'WhatsApp'}
function fixture(){
 const s=blank('Store','Owner')
 change(s,'product',product)
 change(s,'order',order)
 return s
}
test('Stock and money use fixed order prices and integer paise',()=>{
 const s=fixture(),o=s.orders[0]
 assert.equal(s.products[0].stock,1)
 assert.equal(o.total,167800)
 assert.equal(due(o),147800)
 assert.equal(payState(o),'Partial')
 assert.throws(()=>change(s,'payment',{id:o.id,amount:147801,method:'Cash'}))
 change(s,'payment',{id:o.id,amount:147800,method:'UPI'})
 assert.equal(payState(o),'Paid')
 assert.throws(()=>change(s,'payment',{id:o.id,amount:1,method:'Cash'}))
 change(s,'product',{...s.products[0],price:100})
 assert.equal(o.items[0].price,79900)
})
test('Cancelled order restores units only once and creates a refund balance',()=>{
 const s=fixture(),o=s.orders[0]
 change(s,'transition',{id:o.id,status:'Cancelled'})
 assert.equal(s.products[0].stock,3)
 assert.throws(()=>change(s,'transition',{id:o.id,status:'Cancelled'}))
 assert.equal(payState(o),'Refund due')
 assert.equal(stats(s,7).current.length,0)
 change(s,'payment',{id:o.id,method:'UPI',amount:20000})
 assert.equal(payState(o),'Refunded')
})
test('Returned stock is only restored on explicit inspection',()=>{
 for(const restock of [true,false]){
   const s=fixture(),o=s.orders[0]
   assert.throws(()=>change(s,'transition',{id:o.id,status:'Shipped'}))
   for(const status of ['Packed','Shipped','Delivered','Returned'])change(s,'transition',{id:o.id,status,restock})
   assert.equal(s.products[0].stock,restock?3:1)
 }
})
test('Variant ambiguity is left for the merchant',()=>{
 const products=[{...product,id:1},{...product,sku:'TOTE-2',variant:'Olive',id:2}]
 assert.deepEqual(parseMessage('2 everyday tote',products).items,[])
 const d=parseMessage('Name: Asha\n2 everyday tote black\nTOTE-2 x 3\nCOD',products)
 assert.equal(d.name,'Asha')
 assert.equal(d.method,'COD')
 assert.deepEqual(d.items,[{product:1,qty:2},{product:2,qty:3}])
})
test('Catalogue import keeps decimal prices and quoted commas',()=>{
 const [p]=importCSV('name,variant,sku,price,stock,low\r\n"Gold, brass",Blue,SKU,18.99,2,0')
 assert.equal(p.price,1899)
 assert.equal(p.name,'Gold, brass')
 assert.throws(()=>importCSV('quantity,sku\n1,TOTE-1'))
})
