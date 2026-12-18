import {gzipSync} from 'node:zlib'
import {DatabaseSync,backup} from 'node:sqlite'
import {createServer} from 'node:http'
import {mkdirSync,readFileSync,unlinkSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {blank,check,change} from './business.js'
import {seed} from './seed.js'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
mkdirSync('data',{recursive:true,mode:0o700})
const db=new DatabaseSync(process.env.DB||'data/stores.sqlite')
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS stores (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL)')
const add=s=>Number(db.prepare('INSERT INTO stores (revision,body) VALUES (1,?)').run(JSON.stringify(s)).lastInsertRowid)
if(!db.prepare('SELECT 1 FROM stores LIMIT 1').get())add(seed())
function load(id){
  const row=db.prepare('SELECT revision,body FROM stores WHERE id=?').get(id)
  check(row,'Store not found.')
  return {id,revision:row.revision,store:JSON.parse(row.body)}
}
function view(id){
 return {...load(id),hasDownload:existsSync("public/OneCommerce.zip"),stores:db.prepare("SELECT id, json_extract(body,'$.name') name, json_extract(body,'$.demo') demo FROM stores ORDER BY id DESC").all()}
}
function apply({id,revision,action,data}){
 db.exec('BEGIN IMMEDIATE')
 try{
   if(action==='create')id=add(blank(data.name,data.owner))
   else {
     const current=load(id)
     if(current.revision!==revision)throw Object.assign(new Error('This store changed in another tab. Reload to see the latest data before editing.'),{status:409})
     change(current.store,action,data)
     db.prepare('UPDATE stores SET body=?,revision=revision+1 WHERE id=?').run(JSON.stringify(current.store),id)
   }
   db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 return view(id)
}
const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',woff2:'font/woff2',svg:'image/svg+xml',txt:'text/plain',zip:'application/zip'}
const server=createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'")
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control','no-store')
 const json=obj=>{
   res.setHeader('Content-Type','application/json')
   const data=JSON.stringify(obj)
   if(data.length>4000&&req.headers['accept-encoding']?.includes('gzip')){
     res.setHeader('Content-Encoding','gzip');res.end(gzipSync(data,{level:2}))
   }else res.end(data)
 }
 try{
   const url=new URL(req.url,'http://localhost')
   if(url.pathname==='/snapshot'&&req.method==='GET'){
     const temp='data/'+crypto.randomUUID()+'.sqlite'
     try{
       await backup(db,temp)
       res.setHeader('Content-Type','application/octet-stream')
       res.setHeader('Content-Disposition','attachment; filename="OneCommerce.sqlite"')
       res.end(readFileSync(temp))
     }finally{try{unlinkSync(temp)}catch{}}
     return
   }
   if(url.pathname==='/api'){
     if(req.method==='GET')return json(view(Number(url.searchParams.get('id')||1)))
     check(req.method==='POST'&&req.headers['content-type']==='application/json'&&req.headers['x-onecommerce']==='store'&&req.headers['sec-fetch-site']!=='cross-site','Request rejected.')
     let raw=''
     req.setEncoding('utf8')
     for await(const chunk of req){raw+=chunk;check(raw.length<2e6,'Import is too large.')}
     return json(apply(JSON.parse(raw)))
   }
   const file=url.pathname==='/'?'index.html':url.pathname.slice(1)
   if(!/^[a-z0-9.-]+$/i.test(file)||!types[file.split('.').pop()]||req.method!=='GET'){res.writeHead(404).end();return}
   const body=readFileSync('public/'+file)
   res.setHeader('Content-Type',types[file.split('.').pop()])
   res.end(body)
 }catch(e){
   if(e.code==='ENOENT'){res.writeHead(404).end();return}
   if(!e.status)console.error(e)
   res.statusCode=e.status||400
   json({error:e.status?e.message:'Unable to process this request. Check the data and try again.'})
 }
}).listen(process.env.PORT||3000,process.env.HOST||'127.0.0.1',()=>console.log('OneCommerce ready on port '+server.address().port))
