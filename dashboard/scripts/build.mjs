import {readdirSync,readFileSync,mkdirSync,writeFileSync,copyFileSync,cpSync} from 'node:fs'
const files={}
for (const name of readdirSync('web')){
 const b=readFileSync('web/'+name)
 files['/'+name]=name.endsWith('.woff2')?b.toString('base64'):b.toString()
}
// The Worker is self-contained. All included modules use named imports without aliases.
let source='const assets='+JSON.stringify(files)+';\n'
for (const f of ['web/model','web/helpers','web/business','web/capture','web/inbox','web/seed','worker/events','worker/analysis','worker/trial','worker/whatsapp','worker/instagram','worker/index']){
 source+=readFileSync(f+'.js','utf8').replace(/^import .*$/gm,'').replace(/^export (?!default)/gm,'')+'\n'
}
mkdirSync('dist/server',{recursive:true})
mkdirSync('dist/.openai',{recursive:true})
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
cpSync('drizzle','dist/drizzle',{recursive:true})
writeFileSync('dist/server/index.js',source)
