import {build} from 'esbuild'
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises'
const assets={}
assets['/rules']={type:'text/html; charset=utf-8',body:await readFile('web/rules.html','utf8')}
for(const [file,type] of [['index.html','text/html; charset=utf-8'],['style.css','text/css'],['gift.svg','image/svg+xml']]){
 assets[file==='index.html'?'/':'/'+file]={type,body:await readFile('web/'+file,'utf8')}
}
const app=await build({entryPoints:['web/app.js'],bundle:true,write:false,format:'esm',minify:true})
assets['/app.js']={type:'text/javascript',body:app.outputFiles[0].text}
let code='export const assets='+JSON.stringify(assets)+';\n'
for(const [name,path] of [['jersey','jersey-10/files/jersey-10-latin-400-normal.woff2'],['dm','../@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2']]){
 const font=await readFile('node_modules/@fontsource/'+path)
 code+="assets['/"+name+".woff2']={type:'font/woff2',body:Uint8Array.from(atob('"+font.toString('base64')+"'),x=>x.charCodeAt(0))};\n"
}
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true})
await writeFile('dist/assets.mjs',code)
await build({stdin:{contents:"import {handler} from './src/api.mjs';import {assets} from './dist/assets.mjs';export default {fetch:handler(assets)}",resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',outfile:'dist/server/index.js'})
try{await copyFile('.openai/hosting.json','dist/.openai/hosting.json')}catch(e){if(e.code!=='ENOENT')throw e}
