import {spawn} from "node:child_process";
import {mkdtemp,readFile,rm,access} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert/strict";
import {getDocument} from "pdfjs-dist/legacy/build/pdf.mjs";
import {getQuoteLabels} from "../src/lib/admin/quote-labels.ts";
import {rentalWords} from "../src/lib/admin/rental-document-labels.ts";
import {serviceDocumentLabel} from "../src/lib/admin/service-document-labels.ts";

const chrome=process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe";
await access(chrome);
const profile=await mkdtemp(join(tmpdir(),"staiger-print-test-"));
const child=spawn(chrome,["--headless=new","--disable-gpu","--disable-background-networking","--no-first-run","--no-default-browser-check","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{windowsHide:true,stdio:["ignore","ignore","pipe"]});
let socket;
try{
 const endpoint=await new Promise((resolve,reject)=>{
  let log=""; const timer=setTimeout(()=>reject(Error("Chrome startup timeout")),15000);
  child.stderr.on("data",b=>{log+=b;const marker="DevTools listening on ";const at=log.indexOf(marker);if(at>=0){clearTimeout(timer);resolve(log.slice(at+marker.length).split(" ")[0].trim());}});
  child.on("error",reject);
 });
 const port=new URL(endpoint).port;
 const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
 socket=new WebSocket(pages.find(p=>p.type==="page").webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 let seq=0;const pending=new Map();
 socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;pending.delete(m.id);if(m.error){p.reject(Error(m.error.message));}else{p.resolve(m.result);}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 const css=await readFile(new URL("../src/app/admin/workspace/client-quotes/quote-document.module.css",import.meta.url),"utf8");
 const worksheet=await readFile(new URL("../src/app/admin/workspace/services/[orderId]/work-sheet/work-sheet.module.css",import.meta.url),"utf8");
 await send("Page.enable");
 for(const lang of ["bg-BG","en-GB","el-GR","sr-Latn-RS"]){
  const q=getQuoteLabels(lang),r=rentalWords(lang),service=serviceDocumentLabel("Сервизен работен лист",lang);
  for(const [title,cssText] of [[q.title,css],[r.types.contract,css],[service,worksheet]]){
   const rows=Array.from({length:85},(_,i)=>'<tr><th>'+q.quantity+' '+i+'</th><td>'+q.notes+'</td></tr>').join("");
   const html='<html><head><meta charset="utf-8"><style>'+cssText+'</style></head><body><main class="page"><article class="sheet paper"><header class="header"><h1>'+title+'</h1></header><section class="section"><h2>'+q.notes+'</h2><table class="prices table"><thead><tr><th>'+q.number+'</th><th>'+q.notes+'</th></tr></thead><tbody>'+rows+'</tbody></table></section></article></main></body></html>';
   const frame=await send("Page.getFrameTree");
   await send("Page.setDocumentContent",{frameId:frame.frameTree.frame.id,html});
   await send("Runtime.evaluate",{expression:"document.fonts.ready",awaitPromise:true});
   const pdf=await send("Page.printToPDF",{printBackground:true,preferCSSPageSize:true});
   const loading=getDocument({data:new Uint8Array(Buffer.from(pdf.data,"base64")),useSystemFonts:true}); const doc=await loading.promise;
   assert.ok(doc.numPages>1,lang+" "+title+" should span pages");
   let text="";for(let n=1;n<=doc.numPages;n++){const content=await (await doc.getPage(n)).getTextContent();text+=content.items.map(i=>i.str??"").join(" ");}
   assert.ok(text.normalize("NFC").includes(title.normalize("NFC")),lang+" title missing in PDF text: "+title);
   await loading.destroy();
   console.log(lang,title,"PASS");
  }
 }
}finally{
 socket?.close();child.kill();
 await new Promise(resolve=>{if(child.exitCode!==null)resolve();else{child.once("exit",resolve);setTimeout(resolve,3000).unref();}});
 await rm(profile,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
}
