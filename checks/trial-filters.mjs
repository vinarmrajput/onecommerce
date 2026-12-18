// Recovery smoke checks for the two trial message filters.
// Expose the internal helpers only in this test module.
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const source = readFileSync(new URL('../receiver/dist/server/index.js', import.meta.url), 'utf8')
const moduleText = source + '\nexport { phrase, matches }\n'
const { phrase, matches } = await import('data:text/javascript;base64,' + Buffer.from(moduleText).toString('base64'))

test('Trial phrases must arrive from the expected account and channel', () => {
  const row={id:'aaabbbccc',destination:'123456',source:'WhatsApp'}
  const phraseText=phrase(row.id)
  const wa=(dest,msg)=>({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:dest},messages:[{id:'test-id',from:'67890',text:{body:msg}}]}}]}]})
  const ig=(opts={})=>({object:'instagram',entry:[{id:'123456',messaging:[{sender:{id:'99999'},recipient:{id:'123456'},message:{mid:'example',text:phraseText,...opts}}]}]})
  const check = (msg, expected) => assert.equal(matches(msg, row), expected)
  check(wa('123456',phraseText),phraseText)
  check(wa('123455',phraseText),false)
  check(wa('123456','unrelated'),false)
  check(ig(),false)
  row.source='Instagram'
  check([ig()],phraseText)
  check(ig({is_echo:true}),false)
  check(ig({is_deleted:true}),false)
  check(ig({text:'hello'}),false)
  check(wa('123456',phraseText),false)
})
