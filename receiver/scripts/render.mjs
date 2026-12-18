import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {postgresDB,migratePostgres} from '../../scripts/postgres.mjs'
import gateway from '../dist/server/index.js'

try{process.loadEnvFile('receiver/.env.local')}catch{try{process.loadEnvFile('.env.local')}catch{}}

const databaseUrl=process.env.DATABASE_URL
if(!databaseUrl)throw Error('DATABASE_URL is required.')
const DB=postgresDB(databaseUrl)
await migratePostgres(DB,fileURLToPath(new URL('../drizzle-postgres/',import.meta.url)),'receiver_migrations')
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
const port=Number(process.env.PORT||10000)
const host=process.env.HOST||'0.0.0.0'

createServer(async(req,res)=>{
 if(req.url==='/healthz'){
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'})
  return res.end('ok')
 }
 const request=new Request('http://localhost:'+port+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:req,duplex:'half'})
 const response=await gateway.fetch(request,env)
 res.writeHead(response.status,Object.fromEntries(response.headers))
 res.end(Buffer.from(await response.arrayBuffer()))
}).listen(port,host,()=>console.log('OneCommerce receiver listening on '+host+':'+port))
