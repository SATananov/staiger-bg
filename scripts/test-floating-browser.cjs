// Standalone browser check using synthetic content and the actual window code.
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS test runner */
const { spawn } = require('node:child_process');
const { readFileSync, mkdtempSync, existsSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
if (!existsSync(chrome)) throw Error('Chrome executable unavailable');
const profile = mkdtempSync(join(tmpdir(), 'staiger-window-check-'));
const child = spawn(chrome, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], {stdio:['ignore','ignore','pipe']});
const source = ts.transpileModule(readFileSync(join(__dirname,'../src/lib/admin/floating-dialog.ts'),'utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const session = ts.transpileModule(readFileSync(join(__dirname,"../src/lib/admin/window-session.ts"),"utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const css = readFileSync(join(__dirname,'../src/app/globals.css'),'utf8').split(/\r?\n/)
  .filter(line=>line.startsWith('.machine-gallery-lightbox')).join('\n');
let socket;
async function main() {
  const endpoint = await new Promise((resolve,reject)=>{
    let output=''; const timeout=setTimeout(()=>reject(Error('Chrome startup timed out')),15000);
    child.stderr.on('data',chunk=>{output+=chunk;const match=output.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timeout);resolve(match[1]);}});
    child.on('error',reject);child.on('exit',code=>reject(Error('Chrome exited '+code)));
  });
  const port = new URL(endpoint).port;
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let seq=0; const pending=new Map();
  socket.onmessage=event=>{const message=JSON.parse(event.data);const p=pending.get(message.id);if(!p)return;pending.delete(message.id);if(message.error)p.reject(Error(message.error.message));else p.resolve(message.result);};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;};
  const resize=async(width,height)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');};
  await resize(1440,900);
  const html=`<style>body{margin:0}header{position:fixed;top:0;height:72px;width:100%}aside{position:fixed;bottom:0;height:34px;width:100%}${css}</style>
    <header data-admin-window-boundary="top"></header><aside aria-label="Минимизирани прозорци"></aside>
    <dialog id="gallery" data-admin-window-id="gallery:test" data-admin-window-scroll="true" class="machine-gallery-lightbox" aria-label="Gallery"><div class="admin-window-content machine-gallery-lightbox__content"><div class="machine-gallery-lightbox__image"><img alt="sample" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain"></div><p>Caption</p><nav class="machine-gallery-lightbox__navigation"><button>Previous</button><span>1 / 3</span><button>Next</button></nav><details><summary>Details</summary></details></div></dialog>
    <dialog id="form" data-admin-window-id="form:test" data-admin-window-scroll="true" aria-label="Form"><div class="admin-window-content"><div style="height:2000px">Long form</div></div></dialog>`;
  await evaluate(`document.open();document.write(${JSON.stringify(html)});document.close();`);
  await evaluate(`(()=>{const exports={};const windows={};const sessionStorage=new Map();sessionStorage.getItem=sessionStorage.get;sessionStorage.setItem=sessionStorage.set;sessionStorage.removeItem=sessionStorage.delete;((exports)=>{
${session}
})(windows);window.sessions=windows;const require=()=>windows;${source}\nwindow.openWindow=exports.openFloatingDialog;openWindow(document.querySelector('#gallery'));})()`);
  const minimizeAndRestore = async () => {
    await evaluate("document.querySelector('#gallery .admin-floating-toolbar button:first-of-type').click()");
    assert.equal(await evaluate("document.querySelector('#gallery').getClientRects().length"),0);
    assert.equal(await evaluate("sessions.readWindows().length"),1);
    assert.equal(await evaluate("sessions.restoreLocal(sessions.readWindows()[0].id)"),true);
    assert.equal(await evaluate("sessions.readWindows().length"),0);
    assert.equal(await evaluate("document.querySelector('#gallery').getClientRects().length"),1);
  };
  await minimizeAndRestore();
  const measure=()=>evaluate(`(()=>{const d=document.querySelector('#gallery'),r=d.getBoundingClientRect(),bar=d.querySelector('.admin-floating-toolbar').getBoundingClientRect(),nav=d.querySelector('nav').getBoundingClientRect(),img=d.querySelector('.machine-gallery-lightbox__image').getBoundingClientRect();return {top:r.top,bottom:r.bottom,barTop:bar.top,barBottom:bar.bottom,navBottom:nav.bottom,imageHeight:img.height,dockTop:document.querySelector('aside').getBoundingClientRect().top,headerBottom:document.querySelector('header').getBoundingClientRect().bottom,scroll:d.querySelector('.admin-window-content').scrollHeight>d.querySelector('.admin-window-content').clientHeight}})()`);
  await evaluate(`document.querySelector('#gallery .admin-floating-toolbar button:nth-of-type(2)').click()`);
  for(const [w,h] of [[1440,900],[800,600],[390,700]]){
    await resize(w,h);const m=await measure();
    assert.ok(m.top>=m.headerBottom && m.bottom<=m.dockTop && m.barTop>=m.headerBottom && m.navBottom<=m.bottom && m.imageHeight>0 && !m.scroll,JSON.stringify(m));
    console.log(`Gallery ${w}x${h}: PASS`);
  }
  await minimizeAndRestore();
  console.log('Minimize and restore, normal and maximized: PASS');
  await evaluate(`document.querySelector('#gallery .admin-floating-toolbar button:nth-of-type(2)').click(); openWindow(document.querySelector('#form')); document.querySelector('#form .admin-floating-toolbar button:nth-of-type(2)').click()`);
  const form=await evaluate(`(()=>{const d=document.querySelector('#form'),c=d.querySelector('.admin-window-content'),b=d.querySelector('.admin-floating-toolbar');const before=b.getBoundingClientRect().top;c.scrollTop=500;return {scroll:c.scrollTop,stable:before===b.getBoundingClientRect().top}})()`);
  assert.ok(form.scroll>0 && form.stable);console.log('Long form internal scroll: PASS');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>{socket?.close();child.kill();});
