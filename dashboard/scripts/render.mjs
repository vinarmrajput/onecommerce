import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {postgresDB,migratePostgres} from '../../scripts/postgres.mjs'
import app from '../dist/server/index.js'

try{process.loadEnvFile('dashboard/.env.local')}catch{try{process.loadEnvFile('.env.local')}catch{}}

const databaseUrl=process.env.DATABASE_URL
const authUser=process.env.DASHBOARD_AUTH_USER
const authPassword=process.env.DASHBOARD_AUTH_PASSWORD
const ownerId=process.env.DASHBOARD_OWNER_ID
if(!databaseUrl)throw Error('DATABASE_URL is required.')
if(!authUser||!authPassword||!ownerId)throw Error('DASHBOARD_AUTH_USER, DASHBOARD_AUTH_PASSWORD and DASHBOARD_OWNER_ID are required.')

const DB=postgresDB(databaseUrl)
await migratePostgres(DB,fileURLToPath(new URL('../drizzle-postgres/',import.meta.url)),'dashboard_migrations')
const port=Number(process.env.PORT||10000)
const host=process.env.HOST||'0.0.0.0'
const expectedAuth='Basic '+Buffer.from(authUser+':'+authPassword).toString('base64')

function unauthorized(res){
 res.writeHead(401,{'WWW-Authenticate':'Basic realm="OneCommerce"','Cache-Control':'no-store'})
 res.end('Authentication required')
}

createServer(async(req,res)=>{
 if(req.url==='/healthz'){
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'})
  return res.end('ok')
 }
 if(req.headers.authorization!==expectedAuth)return unauthorized(res)
 const headers={...req.headers,'oai-authenticated-user-id':ownerId}
 if(process.env.DASHBOARD_OWNER_EMAIL)headers['oai-authenticated-user-email']=process.env.DASHBOARD_OWNER_EMAIL
 const request=new Request('http://localhost'+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?null:req,duplex:'half'})
 const response=await app.fetch(request,{DB,CALLBACK_KEY:process.env.CALLBACK_KEY,RECEIVER_ORIGIN:process.env.RECEIVER_ORIGIN,CHANNELS_JSON:process.env.CHANNELS_JSON,OPENAI_API_KEY:process.env.OPENAI_API_KEY})
 res.writeHead(response.status,Object.fromEntries(response.headers))
 res.end(Buffer.from(await response.arrayBuffer()))
}).listen(port,host,()=>console.log('OneCommerce dashboard listening on '+host+':'+port))
