// One board process per data directory. Changes go through the model, never raw file edits.
import { mkdir, lstat, open, readFile, realpath, rename, unlink } from 'node:fs/promises';
import { resolve, join, relative, isAbsolute, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { seed, reduce, validate } from './model.mjs';

const MAX = 16 * 1024 * 1024;
const failure = code => Object.assign(new Error(code), {code});
const inside = (parent, path) => {
  const diff = relative(parent, path);
  return diff !== '..' && !diff.startsWith('..' + sep) && !isAbsolute(diff);
};
async function regular(path) {
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.nlink !== 1) throw failure('UNSAFE_DATA_FILE');
    if (stat.size > MAX) throw failure('BOARD_FULL');
    return true;
  } catch (e) {
    if (e.code === 'ENOENT') return false;
    throw e;
  }
}
async function replace(path, bytes) {
  const temp = path + '.' + randomUUID() + '.tmp';
  const h = await open(temp, 'wx', 0o600);
  try {
    try {
      await h.writeFile(bytes);
      await h.sync();
    } finally {
      await h.close();
    }
    await rename(temp, path);
  } catch (err) {
    await unlink(temp).catch(() => {});
    throw err;
  }
}
function encode(value) {
  const json = JSON.stringify(value) + '\n';
  if (Buffer.byteLength(json) > MAX) throw failure('BOARD_FULL');
  return json;
}

// Refuse ambiguous locks instead of deleting a lock that may belong to a live writer.
async function claim(path) {
  let h;
  try {
    h = await open(path, 'wx', 0o600);
  } catch (err) {
    if (err.code === 'EEXIST') throw failure('BOARD_LOCKED');
    throw err;
  }
  const marker = JSON.stringify({pid: process.pid, nonce: randomUUID()});
  try { await h.writeFile(marker); } finally { await h.close(); }
  return async () => {
    if (await regular(path) && (await readFile(path, 'utf8')) === marker) await unlink(path);
  };
}

export async function openBoard({directory, initial, publicDir}) {
  const home = resolve(directory);
  await mkdir(home, {recursive:true, mode:0o700});
  const info = await lstat(home);
  if (!info.isDirectory() || info.isSymbolicLink()) throw failure('UNSAFE_DATA_DIR');
  const root = await realpath(home);
  if (inside(await realpath(publicDir), root)) throw failure('UNSAFE_DATA_DIR');
  const unlock = await claim(join(root, 'board.lock'));
  const path = join(root, 'state.json');
  const backup = join(root, 'previous.json');
  let current, json;
  try {
    if (await regular(path)) {
      json = await readFile(path, 'utf8');
      current = JSON.parse(json);
      validate(current);
    } else {
      if (await regular(backup)) throw failure('RESTORE_NEEDED');
      current = seed(initial);
      validate(current);
      json = encode(current);
      await replace(path, json);
    }
  } catch (e) {
    await unlock();
    throw e;
  }

  let queue = Promise.resolve();
  let closing = false;
  return {
    get state() { return current; },
    get json() { return json.trimEnd(); },
    change(revision, command) {
      if (closing) return Promise.reject(failure('BOARD_CLOSING'));
      const pending = queue.then(async () => {
        if (revision !== current.revision) throw failure('REVISION_CONFLICT');
        const next = reduce(current, command);
        validate(next);
        const bytes = encode(next);
        if (!await regular(path) || await readFile(path, 'utf8') !== json)
          throw failure('STATE_CHANGED_ON_DISK');
        await regular(backup);
        await replace(backup, json);
        await replace(path, bytes);
        current = next;
        json = bytes;
        return next;
      });
      queue = pending.catch(() => {});
      return pending;
    },
    async close() {
      if (closing) return;
      closing = true;
      await queue;
      await unlock();
    }
  };
}
