// Offline release checks. Do not read a user's board or contact a provider.
import { strict as assert } from 'node:assert';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { resolve, join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { seed, templates, validate } from '../lib/model.mjs';
import { mediaLibrary } from '../lib/media.mjs';

const root = resolve(import.meta.dirname,'..');
async function local(name) {
  assert.match(name,/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/);
  let path = root;
  const parts = name.split('/');
  for (const part of parts) {
    assert(part !== '.' && part !== '..');
    path = join(path,part);
    assert(!(await lstat(path)).isSymbolicLink(), 'Unexpected symlink: ' + name);
  }
  const file = await lstat(path);
  assert(file.isFile() && file.nlink === 1, 'Expected a regular file: ' + name);
  return readFile(path);
}
async function json(name) { return JSON.parse((await local(name)).toString('utf8')); }
const sum = data => createHash('sha256').update(data).digest('hex');
const registry = await json('ASSET_SOURCES.json');
assert.equal(registry.schemaVersion,1);
const files = new Map();
for (const entry of registry.assets) {
  for (const key of ['name','author','source','version','license','credit','notice','changes']) {
    assert(typeof entry[key]==='string' && entry[key].trim().length>0, 'Incomplete asset credit');
  }
  assert((await local(entry.notice)).length);
  for (const name of entry.files) {
    assert(!files.has(name), 'Repeated asset: ' + name);
    const data = await local(name);
    if (entry.sha256) assert.equal(sum(data), entry.sha256, 'Asset changed: ' + name);
    files.set(name,entry);
  }
}
assert.equal(files.get('public/vendor/three.module.js')?.notice,'public/vendor/three.LICENSE.txt');
const list = await json('public/music/playlist.json');
const library = await mediaLibrary(join(root,'public'));
assert.equal(library.tracks.length,list.tracks.length);
assert.equal(list.tracks.length,20,'Check the soundtrack count and permissions');
assert.equal(new Set(list.tracks.map(track=>track.sha256)).size,list.tracks.length);
const expected = ['LICENSE.md','playlist.json'];
let seconds = 0;
for (const track of list.tracks) {
  const path = 'public/music/'+track.id+'.mp3';
  const file = await local(path);
  assert.equal(file.length,track.size,path);
  assert(file.subarray(0,3).toString('ascii')==='ID3' || (file[0]===255 && (file[1]&224)===224),path);
  assert.equal(sum(file),track.sha256,path);
  assert.equal(files.get(path)?.sha256,track.sha256,path);
  assert.equal(files.get(path)?.notice,'public/music/LICENSE.md');
  assert.equal(files.get(path)?.name,track.title);
  expected.push(track.id+'.mp3');
  seconds+=track.duration;
}
assert.deepEqual((await readdir(join(root,'public/music'))).sort(),expected.sort());
for (const dir of ['public','public/vendor','docs','examples','lib','test','scripts']) {
  for (const file of await readdir(join(root,dir), {withFileTypes:true})) {
    assert(!file.isSymbolicLink(),'Unexpected symlink');
    assert(!/^(?:\.env|state\.json|previous\.json|board\.lock)|\.(?:log|pem|key|bak|tmp|p12|db|sqlite)$/i.test(file.name),
      'Unexpected local data in ' + dir);
  }
}
for (const config of ['examples/blank.json','examples/arabic.json']) validate(seed(await json(config)));
for (const locale of ['en','ar']) for (const template of templates) validate(seed({locale,template}));
for (const doc of ['README.md','README.ar.md','NOTICE.md','docs/agents.md','docs/voice.md']) {
  const md = (await local(doc)).toString('utf8');
  for (const [,link] of md.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(https?:|#)/.test(link)) continue;
    const path = resolve(root,doc,'..',link.split('#')[0]);
    await local(relative(root,path).split(sep).join('/'));
  }
}
console.log('Verified '+list.tracks.length+' tracks ('+Math.round(seconds)+' seconds), asset credits, documentation, configuration and '+templates.length+' templates in English and Arabic.');
