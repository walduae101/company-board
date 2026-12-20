// A local adapter for trusted operators and project tools. Commands are data, never shell programs.
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const usage = [
  'node board.mjs projects',
  'node board.mjs show --project ID',
  'node board.mjs create --name "Quarterly review" --template blank',
  'node board.mjs add --project ID --owner MEMBER --title "Check the dates"',
  'node board.mjs report --project ID --task TASK --member MEMBER --status doing --progress 30 --note "First call made"',
  'node board.mjs say --project ID --member MEMBER --text "The dates are ready"',
  'node board.mjs command < command.json',
  'Use --port to select a local board. Use --revision to require a specific revision.'
].join('\n');

function problem(code) { throw Object.assign(new Error(code),{code}); }
function parseInteger(value) {
  if (!/^(0|[1-9]\d*)$/.test(value) || !Number.isSafeInteger(Number(value))) problem('INVALID_NUMBER');
  return Number(value);
}
async function readCommand(input) {
  const chunks = [];
  let size = 0;
  for await (const chunk of input) {
    size += chunk.length;
    if (size > 128*1024) problem('BODY_TOO_LARGE');
    chunks.push(Buffer.from(chunk));
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,'')); }
  catch { return problem('INVALID_JSON'); }
}

export async function run(args, input=process.stdin) {
  const options = Object.fromEntries([
    'port','project','member','owner','task','status','progress','text','title','evidence',
    'note','name','template','goal','priority','due','revision'
  ].map(k=>[k,{type:'string'}]));
  options.help = {type:'boolean',short:'h'};
  const {values:v,positionals} = parseArgs({args, options, allowPositionals:true});
  if (v.help || !positionals.length) return usage;
  if (positionals.length!==1) problem('INVALID_ACTION');
  const action = positionals[0];
  const port = parseInteger(v.port ?? process.env.COMPANY_BOARD_PORT ?? '4848');
  if (!port || port > 65535) problem('INVALID_PORT');
  const base = 'http://127.0.0.1:' + port;
  const request = async (path, options={}) => {
    const response = await fetch(base + path, {...options, signal:AbortSignal.timeout(15000), redirect:'error'});
    const json = await response.json();
    if (!response.ok) problem(/^[A-Z_]+$/.test(json?.error ?? '') ? json.error : 'REQUEST_FAILED');
    return json;
  };
  const {state,csrf} = await request('/api/state');
  if (state?.schemaVersion!==1 || !Array.isArray(state?.projects) || typeof csrf!=='string') problem('WRONG_SERVER');
  const revision = v.revision===undefined ? state.revision : parseInteger(v.revision);
  if (revision!==state.revision) problem('REVISION_CONFLICT');
  if (action==='projects') return {revision,projects:state.projects.map(({id,name,paused})=>({id,name,paused}))};
  const projectId=v.project;
  const project=state.projects.find(p=>p.id===projectId);
  if (!project && !['command','create'].includes(action)) problem('PROJECT_NOT_FOUND');
  if (action==='show') return {revision,project};

  let command;
  if (action==='command') command=await readCommand(input);
  else if (action==='create') {
    command={type:'project.create',name:v.name,goal:v.goal,template:v.template};
  } else if (action==='add') {
    command={type:'task.add',projectId,title:v.title,ownerId:v.owner,due:v.due,priority:v.priority};
  } else if (action==='say') {
    if (!v.member) problem('MEMBER_REQUIRED');
    command={type:'chat',projectId,authorId:v.member,text:v.text,taskId:v.task};
  } else if (action==='report') {
    if (!v.member || v.member==='owner') problem('MEMBER_REQUIRED');
    if (!project.tasks.some(t=>t.id===v.task && t.ownerId===v.member)) problem('NOT_ASSIGNED');
    command={type:'task.update',projectId,id:v.task,actorId:v.member,note:v.note,status:v.status,
      progress:v.progress===undefined?undefined:parseInteger(v.progress),evidence:v.evidence};
  } else problem('INVALID_ACTION');

  const {state:next} = await request('/api/command',{
    method:'POST',headers:{'Content-Type':'application/json','X-Board-Token':csrf},
    body:JSON.stringify({revision,command})
  });
  const updated=command.type==='project.create'?next.projects.at(-1):next.projects.find(p=>p.id===command.projectId);
  return {revision:next.revision,projectId:updated?.id,
    id:command.type==='task.add'?updated.tasks.at(-1).id:
      command.type==='member.add'?updated.members.at(-1).id:
      command.type==='question.ask'?updated.questions.at(-1).id:command.id};
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  run(process.argv.slice(2)).then(result=>{
    console.log(typeof result==='string'?result:JSON.stringify(result,null,2));
  }).catch(err=>{
    console.error(/^[A-Z_]+$/.test(err.code ?? '') ? err.code : 'Board unavailable or invalid arguments. Run node board.mjs --help');
    process.exitCode=1;
  });
}
