import {createServer} from 'node:http'
import {localDB} from './database.mjs'
import app from '../dist/server/index.js'
const DB=localDB()
createServer(async(req,res)=>{
 const request=new Request('http://localhost'+req.url,{method:req.method,headers:{...req.headers,'oai-authenticated-user-id':'preview'},body:['GET','HEAD'].includes(req.method)?null:req,duplex:'half'})
 const response=await app.fetch(request,{DB})
 res.writeHead(response.status,Object.fromEntries(response.headers))
 res.end(Buffer.from(await response.arrayBuffer()))
}).listen(Number((process.argv.includes('--port')&&process.argv[process.argv.indexOf('--port')+1])||process.env.PORT||3000),'127.0.0.1')
