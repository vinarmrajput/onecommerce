import {createServer} from 'node:http'
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {postgresDB,migratePostgres} from '../../scripts/postgres.mjs'
import app from '../dist/server/index.js'

try{process.loadEnvFile('dashboard/.env.local')}catch{try{process.loadEnvFile('.env.local')}catch{}}

const databaseUrl=process.env.DATABASE_URL
const authUser=process.env.DASHBOARD_AUTH_USER
const authPassword=process.env.DASHBOARD_AUTH_PASSWORD
if(!databaseUrl)throw Error('DATABASE_URL is required.')

const DB=postgresDB(databaseUrl)
await migratePostgres(DB,fileURLToPath(new URL('../drizzle-postgres/',import.meta.url)),'dashboard_migrations')
const port=Number(process.env.PORT||10000)
const host=process.env.HOST||'0.0.0.0'
const expectedAuth=authUser&&authPassword?'Basic '+Buffer.from(authUser+':'+authPassword).toString('base64'):null
const sessionCookie='onecommerce_session'
const sessionSecret=process.env.DASHBOARD_SESSION_SECRET||process.env.CALLBACK_KEY||randomBytes(32).toString('hex')

function unauthorized(res){
 res.writeHead(401,{'WWW-Authenticate':'Basic realm="OneCommerce"','Cache-Control':'no-store'})
 res.end('Authentication required')
}

function signSession(id){
 return createHmac('sha256',sessionSecret).update(id).digest('hex')
}

function sessionId(req){
 const header=req.headers.cookie||''
 const value=header.split(';').map(x=>x.trim()).find(x=>x.startsWith(sessionCookie+'='))?.slice(sessionCookie.length+1)
 if(!value)return null
 const [id,signature]=value.split('.')
 if(!id||!signature||signature.length!==64)return null
 const expected=Buffer.from(signSession(id),'hex'),actual=Buffer.from(signature,'hex')
 return actual.length===expected.length&&timingSafeEqual(actual,expected)?id:null
}

function newSession(res){
 const id=randomBytes(24).toString('base64url')
 const value=id+'.'+signSession(id)
 res.setHeader('Set-Cookie',`${sessionCookie}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`)
 return id
}

createServer(async(req,res)=>{
 if(req.url==='/healthz'){
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'})
  return res.end('ok')
 }
 if(expectedAuth&&req.headers.authorization!==expectedAuth)return unauthorized(res)
 const headers={...req.headers,'oai-authenticated-user-id':sessionId(req)||newSession(res)}
 const request=new Request('http://localhost'+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?null:req,duplex:'half'})
 const response=await app.fetch(request,{DB,CALLBACK_KEY:process.env.CALLBACK_KEY,RECEIVER_ORIGIN:process.env.RECEIVER_ORIGIN,CHANNELS_JSON:process.env.CHANNELS_JSON,OPENAI_API_KEY:process.env.OPENAI_API_KEY,REVIEW_MODE:process.env.REVIEW_MODE!=='false'})
 res.writeHead(response.status,Object.fromEntries(response.headers))
 res.end(Buffer.from(await response.arrayBuffer()))
}).listen(port,host,()=>console.log('OneCommerce dashboard listening on '+host+':'+port))
