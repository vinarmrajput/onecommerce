export const temporary=false
export async function storeRequest(id,config,revision){
 const res=await fetch('/api/stores/'+Number(id)+(revision?'?revision='+revision:''),{...config,cache:'no-store',redirect:'error'})
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Sign in again to continue.')
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'Could not sync. Refresh to retry.')
 return data
}
// Keep pre-cloud records on their original device. Never auto-upload another account's data.
export async function legacy(){
 if(!globalThis.indexedDB)return []
 return new Promise(resolve=>{
  const req=indexedDB.open('onecommerce.store.v2')
  req.onupgradeneeded=()=>req.transaction.abort()
  req.onerror=req.onblocked=()=>resolve([])
  req.onsuccess=()=>{
   const db=req.result
   const rows=db.transaction('stores').objectStore('stores').getAll()
   rows.onsuccess=()=>resolve(rows.result)
   rows.onerror=()=>resolve([])
   db.close()
  }
 })
}
