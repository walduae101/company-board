import {open, readFile, realpath, lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {pipeline} from 'node:stream/promises';

const assetTypes = new Map([
  ['html','text/html; charset=utf-8'], ['js','text/javascript; charset=utf-8'],
  ['css','text/css; charset=utf-8'], ['svg','image/svg+xml'],
  ['png','image/png'], ['webp','image/webp'], ['txt','text/plain; charset=utf-8'],
]);
const allowed = new Set([
  'index.html', 'style.css', 'app.js', 'room.js', 'studio3d.js', 'dj.js',
  'arcade-dj.js', 'voice.js', 'mic-worklet.js', 'vendor/three.module.js',
  'vendor/three.LICENSE.txt', 'icon.svg', 'room.css', 'dj.css', 'voice.css'
]);

async function file(root, relative) {
  const name = join(root, relative);
  if (await realpath(name) !== name) throw new Error('Unexpected link');
  const info = await lstat(name);
  if (!info.isFile() || info.nlink !== 1) throw new Error('Unexpected file');
  return name;
}

export function rangeOf(value, size) {
  if (value === undefined) return {start:0, end:size-1};
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || !(match[1] || match[2])) return null;
  const a = Number(match[1]), b = Number(match[2]);
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) return null;
  const start = match[1] ? a : Math.max(0, size-b);
  const end = match[1] && match[2] ? Math.min(size-1,b) : size-1;
  if (start >= size || start > end) return null;
  return {start, end};
}

export async function mediaLibrary(publicDir) {
  const root = await realpath(publicDir);
  const library = new Map();
  let playlist;
  try {
    playlist = JSON.parse(await readFile(await file(root,'music/playlist.json'), 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    playlist = {tracks:[]};
  }
  if (!Array.isArray(playlist.tracks)) throw new Error('Invalid music playlist');
  for (const entry of playlist.tracks) {
    const {id,title,duration,size} = entry;
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id) || library.has(id)
      || typeof title !== 'string' || !title.trim() || title.length > 120 || !(duration > 0)
      || !Number.isFinite(duration) || !Number.isSafeInteger(size) || size < 1)
      throw new Error('Invalid track description');
    const path = await file(root, 'music/' + id + '.mp3');
    if ((await lstat(path)).size !== size) throw new Error('Check the music files');
    library.set(id, {id,title,duration,size});
  }
  const tracks = [...library.values()];

  async function serve(req, res, route) {
    if (route.startsWith('/api/dj/')) {
      const track = library.get(route.slice('/api/dj/'.length));
      if (!track) return false;
      const size = track.size;
      const range = rangeOf(req.headers.range, size);
      if (!range) {
        res.writeHead(416, {'Content-Range':'bytes */'+size});
        res.end();
        return true;
      }
      const stream = await open(await file(root,'music/'+track.id+'.mp3'), 'r');
      try {
        if ((await stream.stat()).size !== size) throw new Error('Track size changed');
        const {start,end} = range;
        const partial = req.headers.range !== undefined;
        if (partial) res.setHeader('Content-Range', 'bytes '+start+'-'+end+'/'+size);
        res.writeHead(partial ? 206 : 200, {'Content-Type':'audio/mpeg',
          'Accept-Ranges':'bytes','Content-Length':end-start+1});
        if (req.method === 'HEAD') res.end();
        else await pipeline(stream.createReadStream({start,end,autoClose:false}), res);
      } finally { await stream.close(); }
      return true;
    }
    const name = route === '/' ? 'index.html' : route.slice(1);
    if (!allowed.has(name) && !/^ui-[a-z-]+\.js$/.test(name)) return false;
    const data = await readFile(await file(root,name));
    res.writeHead(200, { 'Content-Type':assetTypes.get(name.split('.').pop()),
      'Content-Length':data.length });
    res.end(req.method === 'HEAD' ? undefined : data);
    return true;
  }
  return {tracks, serve};
}
