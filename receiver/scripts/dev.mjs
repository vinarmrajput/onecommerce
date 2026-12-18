import {createServer} from 'node:http'
import {readdirSync,readFileSync,mkdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import gateway from '../dist/server/index.js'

try{process.loadEnvFile('.env.local')}catch{}
mkdirSync('data',{recursive:true})
const db=new DatabaseSync('data/local.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)')
for(const name of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort()){
 if(db.prepare('SELECT name FROM local_migrations WHERE name=?').get(name))continue
 for(const statement of readFileSync('drizzle/'+name,'utf8').split('--> statement-breakpoint'))db.exec(statement)
 db.prepare('INSERT INTO local_migrations(name) VALUES (?)').run(name)
}
const DB={
 prepare(sql){
  const statement=db.prepare(sql)
  return {bind(...args){return {first:()=>statement.get(...args),all:()=>({results:statement.all(...args)}),run:()=>({meta:statement.run(...args)})}}}
 },
 async batch(queries){return Promise.all(queries.map(query=>query.run()))}
}
const env={
 DB,
 CONTROL_KEY:process.env.CONTROL_KEY,
 ENCRYPTION_KEY:process.env.ENCRYPTION_KEY,
 META_APP_ID:process.env.META_APP_ID,
 META_APP_SECRET:process.env.META_APP_SECRET,
 META_UNIFIED_LOGIN_CONFIG_ID:process.env.META_UNIFIED_LOGIN_CONFIG_ID,
 META_REDIRECT_URI:process.env.META_REDIRECT_URI,
 DASHBOARD_ORIGIN:process.env.DASHBOARD_ORIGIN,
 META_WEBHOOK_VERIFY_TOKEN:process.env.META_WEBHOOK_VERIFY_TOKEN
}
const port=Number(process.env.PORT||3103)
createServer(async(req,res)=>{
 const request=new Request('http://localhost:'+port+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:req,duplex:'half'})
 const response=await gateway.fetch(request,env)
 res.writeHead(response.status,Object.fromEntries(response.headers))
 res.end(Buffer.from(await response.arrayBuffer()))
}).listen(port,'127.0.0.1',()=>console.log('OneCommerce receiver listening on http://127.0.0.1:'+port))
