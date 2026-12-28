import {build} from "esbuild"
import {writeFileSync,mkdirSync} from "node:fs"
import {pathToFileURL} from "node:url"
import {resolve} from "node:path"
mkdirSync(".wrangler",{recursive:true})
const target=resolve(".wrangler/bench.mjs")
await build({stdin:{contents:"export {monthDays} from './src/shared';export {imageReport} from './src/server/image';export {spreadsheet} from './src/server/spreadsheet'",resolveDir:process.cwd()},platform:"node",format:"esm",bundle:true,outfile:target})
const {monthDays,spreadsheet,imageReport}=await import(pathToFileURL(target).href)
const days=monthDays("2027-05")
for(const [name,fn] of [["png",imageReport],["xlsx",spreadsheet]]){
 const sample=await fn(days)
 writeFileSync(".wrangler/sample."+name,new Uint8Array(await sample.arrayBuffer()))
 let peak=0
 const start=process.cpuUsage()
 for(let i=0;i<100;i++){
 await fn(days)
 peak=Math.max(peak,process.memoryUsage().arrayBuffers)
 }
 const cpu=process.cpuUsage(start)
 console.log(name,{bytes:sample.size,meanCpuMs:(cpu.user+cpu.system)/100000,processArrayBuffersPeakMiB:peak/1048576})
}
