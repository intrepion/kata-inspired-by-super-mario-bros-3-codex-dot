import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

test('exact local preview serves root HTML and static assets and reports missing files', {timeout:7000}, async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lantern-vale-preview-'));
 const root=process.cwd();
 fs.mkdirSync(path.join(dir,'dist'));
 fs.copyFileSync(path.join(root,'index.html'),path.join(dir,'dist/index.html'));
 fs.writeFileSync(path.join(dir,'dist/style.css'),'body{margin:0}');
 fs.writeFileSync(path.join(dir,'dist/sample.bin'),Buffer.from([1,2,3]));
 const args=[];
 if (process.env.LANTERN_VALE_COVERAGE_DIR) args.push('--import',fileURLToPath(new URL('../../tools/coverage/run.mjs',import.meta.url)));
 const child=spawn(process.execPath,[...args,'--input-type=module','-e',
  "import {Server} from 'node:http';const listen=Server.prototype.listen;Server.prototype.listen=function(...args){this.once('listening',()=>process.send(this.address().port));process.once('message',()=>this.close(()=>process.exit(0)));return listen.apply(this,args);};process.chdir(process.env.LANTERN_VALE_TEST_DIST);await import(process.argv[1]).finally(()=>Server.prototype.listen=listen);",
  path.join(root,'serve.mjs')],{cwd:root,env:{...process.env,PORT:'0',LANTERN_VALE_TEST_DIST:dir},stdio:['ignore','ignore','inherit','ipc']});
 const done=once(child,'exit');
 t.after(async()=>{if(child.connected)child.send('stop');const kill=setTimeout(()=>child.kill(),1500);try{await done;}finally{clearTimeout(kill);}fs.rmSync(dir,{recursive:true,force:true});});
 const [port]=await Promise.race([once(child,'message'),done.then(x=>{throw Error('Preview exited '+x);})]);
 const req=p=>fetch('http://127.0.0.1:'+port+p,{signal:AbortSignal.timeout(1500)});
 const rootRes=await req('/');assert.equal(rootRes.status,200);assert.match(rootRes.headers.get('content-type'),/text\/html/);assert.equal(rootRes.headers.get('cache-control'),'no-cache');
 assert.match(await rootRes.text(),/Lantern Vale/i);
 const css=await req('/style.css');assert.equal(css.headers.get('content-type'),'text/css; charset=utf-8');assert.equal(await css.text(),'body{margin:0}');
 const bin=await req('/sample.bin');assert.equal(bin.headers.get('content-type'),'application/octet-stream');assert.deepEqual(new Uint8Array(await bin.arrayBuffer()),new Uint8Array([1,2,3]));
 const missing=await req('/missing');assert.equal(missing.status,404);assert.equal(await missing.text(),'Not found');
});
