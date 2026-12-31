import {spawn} from "node:child_process";
import {createServer} from "node:net";
import {mkdtempSync,readFileSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import {setTimeout as sleep} from "node:timers/promises";
import assert from "node:assert/strict";
const require=createRequire(import.meta.url);
const dir=mkdtempSync(join(tmpdir(),"staiger-p3-browser-"));
const port=await new Promise(resolve=>{const s=createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:1",SUPABASE_URL:"http://127.0.0.1:1",
 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"local-build-placeholder",SUPABASE_SERVICE_ROLE_KEY:"local-build-placeholder",
 NEXT_PUBLIC_SITE_URL:"https://staiger.example",M09_IMPORT_SUPABASE_URL:"http://127.0.0.1:1"};
const server=spawn(process.execPath,[require.resolve("next/dist/bin/next"),"start","-H","127.0.0.1","-p",String(port)],{env,stdio:"ignore"});
const chrome=spawn(process.env.CHROME_BIN??"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",[
 "--headless=new","--disable-background-networking","--disable-extensions","--no-first-run",
 "--remote-debugging-port=0","--user-data-dir="+dir,"about:blank"],{stdio:"ignore"});
let ws;
try{
 let debug;
 for(let i=0;i<100;i++){try{debug=Number(readFileSync(join(dir,"DevToolsActivePort"),"utf8").split("\n")[0]);if(debug&&(await fetch("http://127.0.0.1:"+port+"/admin/login")).ok)break;}catch{}await sleep(200);}
 assert.ok(debug,"Chrome did not start");
 const pages=await (await fetch("http://127.0.0.1:"+debug+"/json/list")).json();
 ws=new WebSocket(pages.find(x=>x.type==="page").webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let seq=0;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const [ok,fail]=pending.get(m.id);pending.delete(m.id);if(m.error)fail(Error(m.error.message));else ok(m.result);}};
 function send(method,params={}){return new Promise((ok,fail)=>{const id=++seq;pending.set(id,[ok,fail]);ws.send(JSON.stringify({id,method,params}));});}
 async function evaluate(expression){return (await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true})).result.value;}
 await send("Page.enable");
 for(const [route,width] of [["/admin/login",320],["/admin/login",375],["/admin/login",390],["/admin/login",430],["/admin/unavailable",320],["/bg/service",390],["/bg/service",1280]]){
  await send("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});
  await send("Page.navigate",{url:"http://127.0.0.1:"+port+route});
  let ready=false;
  for(let i=0;i<100;i++){await sleep(150);if(await evaluate("location.pathname==="+JSON.stringify(route)+" && document.readyState==='complete' && !!document.querySelector('h1')")){ready=true;break;}}
  assert.ok(ready,route+" did not render");await sleep(500);
  const info=await evaluate("JSON.stringify({width:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,heading:document.querySelector('h1').innerText,controls:[...document.querySelectorAll('input:not([type=hidden])')].map(e=>({label:e.labels?.[0]?.innerText, left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}))})");
  const data=JSON.parse(info);
  for(const c of data.controls)assert.ok(c.label&&c.left>=0&&c.right<=width,JSON.stringify(c));
  if(route==="/admin/login"){
   await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
   await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
   assert.ok(await evaluate("!!document.activeElement && document.activeElement!==document.body"),"Tab did not focus");
  }
  const shot=await send("Page.captureScreenshot",{format:"png"});
  const file=join(dir,route.replaceAll("/","_")+"_"+width+".png");
  writeFileSync(file,Buffer.from(shot.data,"base64"));
  console.log(JSON.stringify({route,...data,screenshot:file}));
 }
}finally{ws?.close();chrome.kill();server.kill();}
