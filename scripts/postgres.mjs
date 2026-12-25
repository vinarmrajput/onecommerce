import {readdirSync,readFileSync} from 'node:fs'
import {Pool,types} from 'pg'

// Keep BIGINT timestamps and sequence values numeric, matching the SQLite adapter.
types.setTypeParser(20,value=>Number(value))

const placeholders=sql=>{
 let index=0
 return sql.replace(/\?/g,()=>'$'+(++index))
}

export function postgresDB(connectionString){
 const pool=new Pool({connectionString,max:Number(process.env.PGPOOL_MAX||10),connectionTimeoutMillis:10000})
 const prepare=sql=>{
  const text=placeholders(sql)
  return {bind(...args){
   const query=()=>pool.query(text,args)
   return {
    async first(){return (await query()).rows[0]},
    async all(){return {results:(await query()).rows}},
    async run(){const result=await query();return {meta:{changes:result.rowCount||0}}}
   }
  }}
 }
 return {
  prepare,
  async exec(sql){await pool.query(sql)},
  async close(){await pool.end()},
  async batch(queries){return Promise.all(queries.map(query=>query.run()))}
 }
}

export async function migratePostgres(db,directory,table){
 await db.exec(`CREATE TABLE IF NOT EXISTS ${table} (name TEXT PRIMARY KEY)`)
 for(const name of readdirSync(directory).filter(file=>file.endsWith('.sql')).sort()){
  if(await db.prepare(`SELECT name FROM ${table} WHERE name=?`).bind(name).first())continue
  await db.exec(readFileSync(directory+'/'+name,'utf8'))
  await db.prepare(`INSERT INTO ${table}(name) VALUES (?)`).bind(name).run()
 }
}
