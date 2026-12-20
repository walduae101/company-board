import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {templates, voicePresets, hats, limits} from './lib/model.mjs';
import {openBoard} from './lib/store.mjs';
import {mediaLibrary} from './lib/media.mjs';
import {createVoice} from './lib/voice.mjs';

const host = '127.0.0.1';
const publicDir = join(import.meta.dirname, 'public');
const fail = (status,code) => { throw Object.assign(new Error(code), {status,code}); };
const headers = {
  'Cache-Control':'no-store',
  'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; " +
    "script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
    "font-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; " +
    "connect-src 'self' wss://generativelanguage.googleapis.com",
  'Cross-Origin-Resource-Policy':'same-origin',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), geolocation=(), microphone=(self)'
};

async function body(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    fail(415,'JSON_REQUIRED');
  const chunks = [];
  let size = 0;
  for await (const part of req.iterator({destroyOnReturn:false})) {
    size += part.length;
    if (size > 128 * 1024) fail(413,'BODY_TOO_LARGE');
    chunks.push(part);
  }
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))); }
  catch { fail(400,'INVALID_JSON'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400,'INVALID_INPUT');
  return value;
}

function eventStream(board) {
  const clients = new Set();
  const blocked = new WeakSet();
  const missed = new WeakSet();
  function write(client, data) {
    if (client.destroyed || client.writableEnded) return;
    if (blocked.has(client)) {
      if (data.startsWith('event: state')) missed.add(client);
      return;
    }
    if (client.write(data)) return;
    // A large snapshot can exceed the socket high water mark even on a fast tab.
    // Coalesce later changes and send only the latest revision when it drains.
    blocked.add(client);
    client.once('drain',()=>{
      blocked.delete(client);
      if (missed.delete(client) && clients.has(client)) write(client,frame(board.state));
    });
  }
  function broadcast(data) { for (const client of clients) write(client, data); }
  const pulse = setInterval(() => {
    if (clients.size) broadcast('event: pulse\ndata: '+JSON.stringify({revision:board.state.revision})+'\n\n');
  }, 6000);
  pulse.unref();
  // Serializing the object escapes newlines, including data restored from formatted JSON.
  const frame = state => 'event: state\ndata: '+JSON.stringify(state)+'\n\n';
  return {
    add(res) {
      if (clients.size >= 48) fail(429,'STREAM_LIMIT');
      res.writeHead(200, {'Content-Type':'text/event-stream; charset=utf-8', 'X-Accel-Buffering':'no'});
      clients.add(res);
      res.setTimeout(30000,()=>res.destroy());
      res.once('close', () => clients.delete(res));
      write(res, 'retry: 1500\n\n'+frame(board.state));
    },
    publish(state) { if (clients.size) broadcast(frame(state)); },
    close() {
      clearInterval(pulse);
      for (const client of clients) client.end();
      clients.clear();
    }
  };
}

export async function startBoard({
  directory = join(homedir(),'.company-board'), port = 4848, initial = {},
  apiKey, model, voiceFactory = createVoice
} = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) fail(400,'INVALID_PORT');
  const media = await mediaLibrary(publicDir);
  const voice = voiceFactory({apiKey,model});
  const board = await openBoard({directory,initial,publicDir});
  const stream = eventStream(board);
  const csrf = randomBytes(32).toString('hex');
  const calls = [];
  let pendingVoice = 0;
  let stopped = false;
  const server = http.createServer({headersTimeout:10000, requestTimeout:20000}, async (req,res) => {
    for (const [name,value] of Object.entries(headers)) res.setHeader(name,value);
    function send(status,value) {
      const json = JSON.stringify(value);
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(json)});
      res.end(req.method === 'HEAD' ? undefined : json);
    }
    try {
      const authority = req.headers.host;
      const localPort = req.socket.localPort;
      if (authority !== host+':'+localPort && authority !== 'localhost:'+localPort) fail(403,'LOCAL_ONLY');
      if (req.headers.origin !== undefined && req.headers.origin !== 'http://'+authority) fail(403,'ORIGIN');
      const route = req.url.split('?')[0];
      if (!route.startsWith('/') || route.startsWith('//')) fail(400,'INVALID_PATH');
      const site = req.headers['sec-fetch-site'];
      if (site && site !== 'same-origin' && site !== 'none' && !(route==='/' && req.method==='GET')) fail(403,'ORIGIN');
      if (stopped) fail(503,'BOARD_CLOSING');
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (route === '/api/health') return send(200, {app:'company-board',schemaVersion:1,revision:board.state.revision});
        if (route === '/api/state') {
          return send(200,{state:board.state,templates,voicePresets,hats,limits,
            tracks:media.tracks,voice:voice.status,csrf});
        }
        if (route === '/api/dj') return send(200,{tracks:media.tracks});
        if (route === '/events' && req.method==='GET') return stream.add(res);
        if (await media.serve(req,res,route)) return;
        return send(404,{error:'NOT_FOUND'});
      }
      if (req.method !== 'POST') fail(405,'METHOD_NOT_ALLOWED');
      if (req.headers['x-board-token'] !== csrf) fail(403,'TOKEN_INVALID');
      if (route === '/api/command') {
        const {revision,command} = await body(req);
        if (!Number.isSafeInteger(revision)) fail(400,'INVALID_REVISION');
        const state = await board.change(revision,command);
        stream.publish(state);
        return send(200,{state});
      }
      if (route === '/api/voice-token') {
        const {projectId, memberId, mode} = await body(req);
        const project = board.state.projects.find(p=>p.id===projectId);
        const member = project?.members.find(m=>m.id===memberId && m.status!=='archived');
        if (!member || !['chat','speak'].includes(mode)) fail(400,'VOICE_INVALID');
        if (!voice.status.available) fail(503,'VOICE_DISABLED');
        const now = Date.now();
        while (calls.length && calls[0] < now-3600000) calls.shift();
        if (pendingVoice>=2 || calls.length>=48 || calls.filter(t=>t>now-60000).length>=8) fail(429,'VOICE_LIMIT');
        calls.push(now);
        pendingVoice++;
        try {
          const response = await voice.token({project,member,locale:board.state.locale,mode});
          return send(200,response);
        } finally { pendingVoice--; }
      }
      fail(404,'NOT_FOUND');
    } catch (err) {
      if (res.headersSent || res.destroyed) return res.destroy();
      if (!req.complete) { res.setHeader('Connection','close'); req.resume(); }
      // Never include system paths, upstream errors, authorization data or user input.
      if (typeof err.code === 'string' && err.message === err.code && /^[A-Z_]{3,48}$/.test(err.code)) {
        const status = err.status || (['REVISION_CONFLICT','STATE_CHANGED_ON_DISK'].includes(err.code) ? 409 :
          err.code==='BOARD_FULL' ? 413 : err.code==='VOICE_UNAVAILABLE' ? 503 : 400);
        return send(status,{error:err.code});
      }
      send(500,{error:'REQUEST_FAILED'});
    }
  });
  async function close() {
    if (stopped) return;
    stopped = true;
    stream.close();
    if (server.listening) {
      await new Promise(resolveClose => { server.close(resolveClose); server.closeAllConnections(); });
    }
    try { await voice.close?.(); } finally { await board.close(); }
  }
  try {
    await new Promise((ok,no) => {
      server.once('error',no);
      server.listen(port,host,()=>{server.off('error',no);ok();});
    });
    return {url:'http://'+host+':'+server.address().port, close};
  } catch (err) { await close(); throw err; }
}

async function main() {
  const {values} = parseArgs({options:{
    port:{type:'string'}, data:{type:'string'}, config:{type:'string'}, template:{type:'string'},
    locale:{type:'string'}, help:{type:'boolean',short:'h'}
  }});
  if (values.help) {
    console.log('node server.mjs [--port 4848] [--data DIR] [--config FILE] [--locale en|ar] [--template '+templates.join('|')+']');
    return;
  }
  const env = process.env;
  const port = Number(values.port ?? env.COMPANY_BOARD_PORT ?? '4848');
  const directory = resolve(values.data ?? env.COMPANY_BOARD_HOME ?? join(homedir(),'.company-board'));
  const initial = values.config ? JSON.parse(await readFile(values.config,'utf8')) : {};
  if (values.template) initial.template = values.template;
  if (values.locale) initial.locale = values.locale;
  const board = await startBoard({directory,port,initial,apiKey:env.COMPANY_BOARD_GEMINI_KEY,model:env.COMPANY_BOARD_GEMINI_MODEL || undefined});
  console.log('Company Board  '+board.url+'/');
  console.log('Press Ctrl+C to stop. Data stays in the selected local folder.');
  const stop = () => { board.close().catch(()=>{ process.exitCode=1; }); };
  process.once('SIGINT',stop);
  process.once('SIGTERM',stop);
  process.once('SIGHUP',stop);
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(err=>{
    const messages = {
      BOARD_LOCKED:'This data directory is in use. Check for a running board. See the recovery notes in README.md.',
      EADDRINUSE:'This port is busy. Select another with --port and use a separate data directory.',
      RESTORE_NEEDED:'The saved project file is missing. Check the previous copy before starting.',
      ENOENT:'Check the configuration path and ensure that the full package is present.',
      EACCES:'The selected directory or port is not accessible.'
    };
    console.error(messages[err.code] ?? 'Could not start. Check the options, configuration and saved data. No saved state was overwritten.');
    process.exitCode=1;
  });
}
