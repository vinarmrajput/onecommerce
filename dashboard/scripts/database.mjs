import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
export function localDB(){
 const db=new DatabaseSync(':memory:')
 db.exec(readFileSync('drizzle/0000_merchant.sql','utf8'))
 return {prepare(sql){
  const stmt=db.prepare(sql)
  return {bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})}}}
 }}
}
