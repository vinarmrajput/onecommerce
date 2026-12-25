import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
export function localDB(filename=':memory:'){
 const db=new DatabaseSync(filename)
 db.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)')
 const migration='0000_merchant.sql'
 if(!db.prepare('SELECT name FROM local_migrations WHERE name=?').get(migration)){
  db.exec(readFileSync('drizzle/'+migration,'utf8'))
  db.prepare('INSERT INTO local_migrations(name) VALUES (?)').run(migration)
 }
 return {prepare(sql){
  const stmt=db.prepare(sql)
  return {bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})}}}
 }}
}
