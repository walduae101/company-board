import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Readable} from 'node:stream';
import {startBoard} from '../server.mjs';
import {run} from '../board.mjs';
import {rangeOf} from '../lib/media.mjs';
import {roomState} from '../public/room.js';
import {clockTime} from '../public/dj.js';

async function start(t, options={}) {
  const directory=await mkdtemp(join(tmpdir(),'company-board-test-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const instance=await startBoard({directory,port:0,initial:{template:'blank'},...options});
  t.after(()=>instance.close());
  const get=async(path, options={})=>fetch(instance.url+path,{signal:AbortSignal.timeout(8000),...options});
  const read=async()=> (await get('/api/state')).json();
  const {csrf,state}=await read();
  const post=(path,data,headers={})=>get(path,{method:'POST',body:JSON.stringify(data),
    headers:{'Content-Type':'application/json','X-Board-Token':csrf,...headers}});
  const write=(revision,command)=>post('/api/command',{revision,command});
  return {directory,...instance,get,read,post,write,state,project:state.projects[0]};
}
test('a clean board serves all modules locally without a key',async t=>{
  const {get,read,state,project}=await start(t);
  const view=await read();
  assert.equal(view.voice.available,false);
  assert.equal(view.tracks.length,20);
  assert.equal(new Set(view.tracks.map(x=>x.id)).size,20);
  assert.equal(state.projects.length,1);
  assert.equal(project.members.length,1);
  assert.equal(project.tasks.length,0);
  const paths=['/','/style.css','/app.js','/ui-forms.js','/ui-text.js','/ui-connection.js',
    '/ui-lists.js','/voice.js','/mic-worklet.js','/studio3d.js','/room.js','/room.css',
    '/arcade-dj.js','/dj.js','/dj.css','/vendor/three.module.js'];
  for (const p of paths) {
    const r=await get(p);
    assert.equal(r.status,200,p);
    assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
    assert.ok((await r.text()).length>100);
  }
  assert.equal((await get('/state.json')).status,404);
  assert.equal((await get('/server.mjs')).status,404);
  assert.equal((await get('/api/state',{headers:{Origin:'https://example.org'}})).status,403);
});
test('writes require the paired origin, session and a current revision',async t=>{
  const {state,post,read}=await start(t);
  const payload={revision:state.revision,command:{type:'settings',company:'Updated'}};
  for (const [headers,status] of [[{'X-Board-Token':''},403],[{Origin:'https://example.org'},403],
    [{'Content-Type':'text/plain'},415]]) {
    assert.equal((await post('/api/command',payload,headers)).status,status);
  }
  const r=await Promise.all([post('/api/command',payload),post('/api/command',payload)]);
  assert.deepEqual(r.map(r=>r.status).sort(),[200,409]);
  const next=await read();
  assert.equal(next.state.revision,state.revision+1);
  assert.equal(next.state.company,'Updated');
  assert.deepEqual((await Promise.all(r.map(r=>r.json()))).find(v=>v.error),{error:'REVISION_CONFLICT'});
});
test('SSE sends the stored result and the second tab sees the same revision',async t=>{
  const {project,get,write,read,state}=await start(t);
  const client=await get('/events');
  const reader=client.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    let pending='';
    async function frame() {
      while(!pending.includes('\n\n')){
        const part=await reader.read();
        assert.equal(part.done,false);
        pending+=part.value;
      }
      const n=pending.indexOf('\n\n');
      const raw=pending.slice(0,n);
      pending=pending.slice(n+2);
      if (!raw.startsWith('event: state\n')) return frame();
      return JSON.parse(raw.split('\ndata: ')[1]);
    }
    assert.equal((await frame()).revision,state.revision);
    const res=await write(state.revision,{type:'chat',text:'What should we do next?',projectId:project.id});
    assert.equal(res.status,200);
    const pushed=await frame();
    assert.deepEqual(pushed,(await read()).state);
    assert.deepEqual(pushed.projects[0].messages.map(m=>m.authorId),['owner','gm']);
  } finally {await reader.cancel();}
});
test('an independent directory persists the project and keeps one recoverable copy',async t=>{
  const b=await start(t);
  await assert.rejects(startBoard({port:0,directory:b.directory}),{code:'BOARD_LOCKED'});
  const result=await b.write(0,{type:'project.create',template:'research',name:'Water study'});
  assert.equal(result.status,200);
  assert.deepEqual(JSON.parse(await readFile(join(b.directory,'previous.json'),'utf8')),b.state);
  const current=(await b.read()).state;
  await b.close();
  const fresh=await startBoard({directory:b.directory,port:0,initial:{template:'events'}});
  try {
    const next=await (await fetch(fresh.url+'/api/state')).json();
    assert.deepEqual(next.state,current);
    assert.equal(next.state.projects[1].name,'Water study');
  } finally {await fresh.close();}
  await writeFile(join(b.directory,'state.json'),'invalid project');
  await assert.rejects(startBoard({directory:b.directory,port:0}));
  assert.equal(await readFile(join(b.directory,'state.json'),'utf8'),'invalid project');
});
test('a local command can report work, submit evidence and leave sign-off to the operator',async t=>{
  const b=await start(t);
  const cli=(args,cmd)=>run([...args,'--port',new URL(b.url).port],cmd && Readable.from([JSON.stringify(cmd)]));
  const id=b.project.id;
  const member=await cli(['command'],{type:'member.add',projectId:id,name:'Ali',role:'Field coordinator'});
  const task=await cli(['add','--project',id,'--owner',member.id,'--title','Measure the site']);
  const base=['report','--project',id,'--task',task.id,'--member',member.id];
  await assert.rejects(cli([...base,'--status','done','--evidence','Field log']),{code:'OWNER_APPROVAL_REQUIRED'});
  await cli([...base,'--status','review','--evidence','Survey log, page 14','--progress','90']);
  const {project}=await cli(['show','--project',id]);
  assert.equal(project.tasks[0].evidence,'Survey log, page 14');
  assert.equal(project.tasks[0].status,'review');
  assert.equal(roomState(project).employees[0].status,'TESTING');
  await cli(['command'],{type:'task.update',projectId:id,id:task.id,status:'done'});
  const signed=(await b.read()).state.projects[0];
  assert.equal(signed.tasks[0].progress,100);
  assert.equal(roomState(signed).employees[0].status,'IDLE');
  await assert.rejects(cli(['show','--project',id,'--revision','0']),{code:'REVISION_CONFLICT'});
});
test('voice only requests tokens when enabled and asks for a member of the current project',async t=>{
  const b=await start(t);
  const ask={projectId:b.project.id,memberId:'gm',mode:'chat'};
  assert.equal((await b.post('/api/voice-token',ask)).status,503);
  assert.equal((await b.post('/api/voice-token',{...ask,memberId:'missing'})).status,400);
  let calls=0;
  const other=await start(t,{voiceFactory:()=>({
    status:{available:true,model:'test'},token:async()=>{calls++;return {ok:true};}
  })});
  for(let i=0;i<9;i++){
    const response=await other.post('/api/voice-token',{...ask,projectId:other.project.id});
    assert.equal(response.status,i===8?429:200);
    assert.equal(response.headers.get('cache-control'),'no-store');
  }
  assert.equal(calls,8);
});
test('the playlist serves all original tracks with seek and end-of-file handling',async t=>{
  const {get,read}=await start(t);
  const {tracks}=await read();
  assert.equal(clockTime(98.7),'1:38');
  assert.equal(rangeOf('bytes=4-2',100),null);
  assert.equal(rangeOf('bytes=-0',100),null);
  assert.deepEqual(rangeOf('bytes=-23',100),{start:77,end:99});
  for (const track of tracks) {
    const route='/api/dj/'+track.id;
    const file=await get(route,{method:'HEAD'});
    assert.equal(file.status,200);
    assert.equal(Number(file.headers.get('content-length')),track.size);
    const chunk=await get(route,{headers:{Range:'bytes=0-127'}});
    assert.equal(chunk.status,206);
    assert.equal((await chunk.arrayBuffer()).byteLength,128);
    assert.equal(chunk.headers.get('content-range'),'bytes 0-127/'+track.size);
  }
  assert.equal((await get('/api/dj/'+tracks[0].id,{headers:{range:'bytes=-0'}})).status,416);
  assert.equal((await get('/api/dj/bad-id')).status,404);
});

test('a board larger than the socket buffer stays connected after the first frame',async t=>{
  const b=await start(t);
  const id=b.project.id;
  for (let n=0;n<22;n++) {
    const r=await b.write(n,{type:'chat',projectId:id,authorId:'gm',text:String(n)+'x'.repeat(3900)});
    assert.equal(r.status,200);
    await r.arrayBuffer();
  }
  const slow=await b.get('/events');
  const prompt=await b.get('/events');
  const first=slow.body.pipeThrough(new TextDecoderStream()).getReader();
  const second=prompt.body.pipeThrough(new TextDecoderStream()).getReader();
  async function until(reader,word) {
    let result='';
    do {
      const part=await reader.read();
      assert.equal(part.done,false);
      result+=part.value;
    } while (!result.includes(word));
  }
  try {
    await until(second,'"revision":22,');
    for(let n=22;n<25;n++){
      const result=await b.write(n,{type:'settings',company:'Large '+n});
      assert.equal(result.status,200);
      await result.arrayBuffer();
    }
    await until(second,'"revision":25,');
    await until(first,'"revision":25,');
  } finally { await Promise.all([first.cancel(),second.cancel()]); }
});
test('an agent report is limited to its own task and cannot reassign it',async t=>{
  const b=await start(t);
  const p=b.project.id;
  const add=await b.write(0,{type:'member.add',projectId:p,name:'Nora',role:'Reader'});
  const person=(await add.json()).state.projects[0].members.at(-1).id;
  const task=(await (await b.write(1,{type:'task.add',ownerId:person,title:'Review plan',projectId:p})).json()).state.projects[0].tasks[0];
  const cmd={type:'task.update',projectId:p,id:task.id,note:'report'};
  assert.equal((await (await b.write(2,{...cmd,actorId:'gm'})).json()).error,'NOT_ASSIGNED');
  assert.equal((await (await b.write(2,{...cmd,actorId:person,ownerId:'gm'})).json()).error,'OWNER_APPROVAL_REQUIRED');
  assert.equal((await b.read()).state.revision,2);
});
