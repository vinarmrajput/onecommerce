import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import vm from 'node:vm'
const social=vm.runInNewContext(read(new URL('../dashboard/worker/events.js',import.meta.url),'utf8')+'\nsocial')
const wa={
  "object": "whatsapp_business_account",
  "entry": [
    {
      "id": "11111",
      "changes": [
        {
          "value": {
            "messaging_product": "whatsapp",
            "metadata": {
              "phone_number_id": "22222"
            },
            "contacts": [
              {
                "profile": {
                  "name": "Sample buyer"
                },
                "wa_id": "55555",
                "user_id": "US.fixture"
              }
            ],
            "messages": [
              {
                "from": "55555",
                "from_user_id": "US.fixture",
                "id": "wamid.fixture",
                "timestamp": "1749416383",
                "type": "text",
                "text": {
                  "body": "Does it come in another color?"
                }
              }
            ]
          },
          "field": "messages"
        }
      ]
    }
  ]
}
console.log('WhatsApp documented example:',social(wa).length)
const v=wa.entry[0].changes[0].value
delete v.contacts[0].wa_id
delete v.messages[0].from
console.log('WhatsApp with business-scoped user ID only:',social(wa).length)
const ig={object:'instagram',entry:[{id:'111',messaging:[{sender:{id:'222'},recipient:{id:'111'},timestamp:Date.now(),message:{mid:'example',text:'Does it come in another color?'}}]}]}
console.log('Instagram single text notification:',social(ig).length)
console.log('Instagram wrapped example:',social([ig]).length)
for (const input of [wa,ig,[ig]]) assert.equal(social(input).length,1)
