import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { mountVoice } from '../public/voice.js';
import { createVoice } from '../lib/voice.mjs';
import { seed, reduce } from '../lib/model.mjs';

const turn = () => new Promise(resolve => setImmediate(resolve));
const defer = () => {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { resolve, promise };
};

function emit(target, name, fields = {}) {
  target.dispatchEvent(Object.assign(new Event(name, { cancelable: true }), fields));
}

class Element extends EventTarget {
  children = [];
  style = {};
  attrs = {};
  isConnected = true;
  append(...children) {
    for (const child of children) { this.children.push(child); child.parent = this; }
  }
  remove() {
    this.isConnected = false;
    if (this.parent) this.parent.children = this.parent.children.filter(kid => kid !== this);
  }
  setAttribute(name, value) { this.attrs[name] = value; }
  setPointerCapture() {}
  showModal() { this.open = true; }
  close() { this.open = false; emit(this, 'close'); }
}

function fixture(t, { key = true, permission, tokenGate } = {}) {
  const log = { tokens: [], connections: [], stops: 0, captures: 0, words: [], notices: [], duck: [], played: 0, local: [] };
  const host = new EventTarget();
  host.document = Object.assign(new EventTarget(), {
    hasFocus: () => true, hidden: false, body: new Element(), createElement: () => new Element()
  });
  host.CustomEvent = CustomEvent;
  host.addEventListener('board:speaking', e => log.duck.push(e.detail));
  log.speakers = [];
  host.addEventListener('board:speaker', e => log.speakers.push(e.detail));
  const track = Object.assign(new EventTarget(), { readyState: 'live', stop() { log.stops++; } });
  host.navigator = { mediaDevices: { async getUserMedia() {
    log.captures++;
    if (permission) await permission.promise;
    return { getTracks: () => [track], getAudioTracks: () => [track] };
  } } };
  host.AudioContext = class {
    state = 'running';
    audioWorklet = { addModule: async url => assert.match(url.pathname, /mic-worklet\.js$/) };
    async resume() {}
    async close() {}
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createBuffer(channels, size, hz) {
      assert.equal(channels, 1);
      assert.equal(hz, 24000);
      assert.ok(size);
      return { copyToChannel() {} };
    }
    createBufferSource() {
      return { connect() {}, start() { log.played++; }, stop() {}, disconnect() {} };
    }
  };
  host.AudioWorkletNode = class {
    constructor(_, name, options) {
      assert.equal(name, 'board-microphone');
      assert.equal(options.numberOfOutputs, 0);
      log.worklet = this;
      this.port = { postMessage() {}, close() {} };
    }
    disconnect() {}
  };
  host.WebSocket = class {
    constructor(url) {
      assert.equal(url.origin, 'wss://generativelanguage.googleapis.com');
      assert.ok(url.pathname.endsWith('.BidiGenerateContentConstrained'));
      assert.equal(url.searchParams.get('access_token'), 'auth_tokens/fixture');
      assert.equal(url.searchParams.get('key'), null);
      log.connections.push(this);
    }
    messages = [];
    readyState = 1;
    bufferedAmount = 0;
    send(payload) { this.messages.push(JSON.parse(payload)); }
    close() { this.readyState = 3; }
    deliver(data) { this.onmessage({ data: JSON.stringify(data) }); }
    ready() { this.onopen(); this.deliver({ setupComplete: {} }); }
  };
  host.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  host.speechSynthesis = {
    getVoices: () => [{ lang: 'en', localService: false }, { lang: 'en-US', localService: true }],
    speak(line) { log.local.push(line); line.onstart(); }, cancel() {}
  };
  const members = [
    { id: 'gm', status: 'active', voice: 'Kore', gender: 'FEMALE' },
    { id: 'design', status: 'active', voice: 'Puck', gender: 'MALE' }
  ];
  const server = createVoice({ apiKey: key ? 'test-credential' : '', fetchImpl: async () => Response.json({ name: 'auth_tokens/fixture' }) });
  let data = { state: { revision: 1 }, project: { id: 'p', members, messages: [ { id: 'old', authorId: 'gm', text: 'old' } ] },
    locale: 'en', csrf: 'board-fixture', voice: server.status };
  host.fetch = async (path, init) => {
    assert.equal(path, '/api/voice-token');
    assert.equal(init.headers['X-Board-Token'], data.csrf);
    const args = JSON.parse(init.body);
    assert.deepEqual(Object.keys(args).sort(), ['memberId', 'mode', 'projectId']);
    log.tokens.push(args);
    if (tokenGate) await tokenGate.promise;
    const token = await server.token({ project: data.project, member: members.find(m => m.id === args.memberId),
      locale: data.locale, mode: args.mode });
    return Response.json(token);
  };
  const container = new Element(), mic = new Element();
  const controller = mountVoice({ container, mic, notify: text => log.notices.push(text), onText: text => log.words.push(text) }, host);
  controller.update(data);
  const sound = container.children[0], button = mic.children[0];
  function select(index) {
    emit(sound, 'click');
    const box = host.document.body.children.at(-1);
    emit(box.children[0].children.at(-1).children[index], 'click');
  }
  function update(items, extra = {}) {
    data = { ...data, project: { ...data.project, messages: [...data.project.messages, ...items] },
      state: { revision: data.state.revision + 1 }, ...extra };
    controller.update(data);
  }
  const press = (b = button) => emit(b, 'pointerdown', { button: 0, isPrimary: true, pointerId: 5 });
  const release = () => emit(host, 'pointerup', { pointerId: 5 });
  const packet = () => log.worklet.port.onmessage({ data: new Int16Array(320).fill(321).buffer });
  t.after(() => { controller.destroy(); server.close(); });
  return { host, controller, button, sound, log, press, release, packet, update, select, track, data };
}

test('default is silent, no key means device voices only and no microphone', async t => {
  const f = fixture(t, { key: false });
  f.press();
  f.release();
  f.update([{ id: 'new', authorId: 'design', text: 'New draft' }]);
  assert.equal(f.log.local.length, 0);
  f.select(0);
  f.press();
  f.update([{ id: 'next', authorId: 'design', text: 'Saved draft' }]);
  assert.equal(f.log.local.length, 1);
  assert.equal(f.log.local[0].voice.localService, true);
  assert.equal(f.log.local[0].text, 'Saved draft');
  emit(f.sound, 'click');
  assert.deepEqual(f.log.duck, [true, false]);
  assert.deepEqual(f.log.speakers, ['design', null]);
  assert.equal(f.log.captures, 0);
  assert.equal(f.log.tokens.length, 0);
});

test('a late permission grant is discarded immediately after release', async t => {
  const permission = defer();
  const f = fixture(t, { permission });
  f.select(1);
  f.press();
  assert.equal(f.log.captures, 1);
  f.release();
  permission.resolve();
  await turn();
  assert.equal(f.log.stops, 1);
  assert.equal(f.log.tokens.length, 0);
  assert.deepEqual(f.log.duck, [true, false]);
  assert.deepEqual(f.log.speakers, [null, null]);
});

test('a hold released during provisioning never sends buffered audio', async t => {
  const gate = defer();
  const f = fixture(t, { tokenGate: gate });
  f.select(1);
  f.press();
  await turn();
  f.packet();
  f.release();
  assert.equal(f.log.stops, 1);
  gate.resolve();
  await turn();
  assert.equal(f.log.connections.length, 0);
});

test('hold ends capture synchronously, accepts late input transcription exactly once and ignores generated speech', async t => {
  const f = fixture(t);
  f.select(1);
  f.press();
  await turn();
  const ws = f.log.connections[0];
  ws.ready();
  f.packet();
  const late = f.log.worklet.port.onmessage;
  emit(f.host, 'pointerup', { pointerId: 6 });
  assert.equal(f.log.stops, 0);
  f.release();
  assert.equal(f.log.stops, 1);
  late({ data: new Int16Array(320).fill(321).buffer });
  assert.deepEqual(ws.messages.slice(1).map(m => Object.keys(m.realtimeInput)[0]), ['activityStart', 'audio', 'activityEnd']);
  ws.deliver({ serverContent: { turnComplete: true, outputTranscription: { text: 'invented response' } } });
  ws.deliver({ serverContent: { inputTranscription: { text: 'Draft this' } } });
  await new Promise(r => setTimeout(r, 300));
  ws.deliver({ serverContent: { turnComplete: true } });
  assert.deepEqual(f.log.words, ['Draft this']);
  assert.equal(f.log.played, 0);
  assert.equal(ws.readyState, 3);
});

for (const cause of ['blur', 'hidden', 'pointercancel', 'mute', 'track', 'change-project', 'detach', 'destroy']) {
  test('interrupting a hold stops tracks and suppresses callbacks on ' + cause, async t => {
    const f = fixture(t);
    f.select(1);
    const slot = new Element();
    const detach = f.controller.attachMic(slot);
    f.press(slot.children[0]);
    await turn();
    const ws = f.log.connections[0];
    ws.ready();
    f.packet();
    if (cause === 'hidden') { f.host.document.hidden = true; emit(f.host.document, 'visibilitychange'); }
    if (cause === 'blur') emit(f.host, 'blur');
    if (cause === 'pointercancel') emit(f.host, 'pointercancel', { pointerId: 5 });
    if (cause === 'mute') emit(f.sound, 'click');
    if (cause === 'track') emit(f.track, 'ended');
    if (cause === 'change-project') f.update([], { project: { ...f.data.project, id: 'another' } });
    if (cause === 'detach') detach();
    if (cause === 'destroy') f.controller.destroy();
    assert.equal(f.log.stops, 1);
    assert.equal(ws.readyState, 3);
    assert.equal(f.log.worklet.port.onmessage, null);
    ws.deliver({ serverContent: { inputTranscription: { text: 'discard' }, turnComplete: true } });
    assert.deepEqual(f.log.words, []);
    assert.deepEqual(f.log.duck, [true, false]);
    detach();
  });
}

for (const code of ['Enter', 'Space']) {
  test('keyboard ' + code + ' holds do not repeat and blur aborts dictation', async t => {
    const f = fixture(t);
    f.select(1);
    emit(f.button, 'keydown', { code, repeat: false });
    emit(f.button, 'keydown', { code, repeat: true });
    await turn();
    assert.equal(f.log.captures, 1);
    const ws = f.log.connections[0];
    ws.ready();
    f.packet();
    emit(f.button, 'blur');
    emit(f.host, 'keyup', { code });
    assert.equal(f.log.stops, 1);
    assert.equal(ws.readyState, 3);
    assert.deepEqual(f.log.words, []);
  });
}

const audio = { modelTurn: { parts: [{ inlineData: { data: 'AQACAAMA', mimeType: 'audio/pcm;rate=24000' } }] } };

test('only saved messages by active members can request playback, with the assigned voice', async t => {
  const f = fixture(t);
  f.select(2);
  f.update([
    { id: 'a', authorId: 'owner', text: 'Owner' },
    { id: 'b', authorId: 'design', text: 'System', kind: 'system' },
    { id: 'c', authorId: 'someone', text: 'Unverified' },
    { id: 'd', authorId: 'gm', text: 'password=example' },
    { id: 'e', authorId: 'design', text: 'Saved draft' }
  ]);
  f.update([]);
  f.controller.update(f.data);
  await turn();
  assert.deepEqual(f.log.tokens, [{ projectId: 'p', memberId: 'design', mode: 'speak' }]);
  const ws = f.log.connections[0];
  ws.ready();
  assert.equal(ws.messages[0].setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Puck');
  assert.deepEqual(ws.messages[1], { realtimeInput: { text: JSON.stringify({ text: 'Saved draft' }) } });
  ws.deliver({ serverContent: { ...audio, outputTranscription: { text: 'Saved draft.' } } });
  assert.equal(f.log.played, 0);
  ws.deliver({ serverContent: { turnComplete: true } });
  assert.equal(f.log.played, 1);
  assert.equal(f.log.captures, 0);
  assert.equal(ws.readyState, 3);
  emit(f.sound, 'click');
  assert.deepEqual(f.log.duck, [true, false]);
  assert.deepEqual(f.log.speakers, ['design', null]);
});

test('saved task assignments and reports are read with the actual model, once per message', t => {
  const f = fixture(t, { key: false });
  let state = seed({ template: 'blank', locale: 'en' });
  const projectId = state.projects[0].id;
  function render() { f.controller.update({ ...f.data, state, project: state.projects[0] }); }
  function apply(command) {
    state = reduce(state, { projectId, ...command });
    render();
    render();
  }
  render();
  f.select(0);
  apply({ type: 'member.add', name: 'Robin', role: 'Editor' });
  const ownerId = state.projects[0].members[1].id;
  apply({ type: 'task.add', title: 'Check the title', ownerId });
  assert.equal(f.log.local[0].text, state.projects[0].messages.at(-1).text);
  f.log.local[0].onend();
  apply({ type: 'task.update', id: state.projects[0].tasks[0].id, actorId: ownerId, note: 'Checked the title' });
  assert.equal(f.log.local[1].text, 'Checked the title');
  f.log.local[1].onend();
  apply({ type: 'chat', text: 'Current status?' });
  assert.equal(f.log.local[2].text, state.projects[0].messages.at(-1).text);
  assert.equal(f.log.local.length, 3);
  assert.equal(f.log.tokens.length, 0);
});

test('ignoring a sign or decimal separator would change the meaning of a readout', async t => {
  const f = fixture(t);
  f.select(2);
  f.update([{ id: 'next', authorId: 'gm', text: 'Change -0.5%' }]);
  await turn();
  const ws = f.log.connections[0];
  ws.ready();
  ws.deliver({ serverContent: { ...audio, outputTranscription: { text: 'Change 05%' }, turnComplete: true } });
  assert.equal(f.log.played, 0);
  assert.match(f.log.notices.at(-1), /did not match/i);
});

test('invented statements cannot replace saved work, and a changed project clears queued speech', async t => {
  const f = fixture(t);
  f.select(2);
  f.update([{ id: 'next', authorId: 'gm', text: 'Work in progress' }, { id: 'more', authorId: 'design', text: 'Later' }]);
  await turn();
  const ws = f.log.connections[0];
  ws.ready();
  ws.deliver({ serverContent: { ...audio, outputTranscription: { text: 'All work finished' }, turnComplete: true } });
  assert.equal(f.log.played, 0);
  assert.match(f.log.notices.at(-1), /did not match/i);
  f.update([], { project: { ...f.data.project, id: 'another' } });
  await turn();
  assert.equal(f.log.connections.length, 1);
  assert.equal(f.sound.attrs['aria-pressed'], 'false');
});

for (const sampleRate of [16000, 44100, 48000]) {
  test('worklet converts one second at ' + sampleRate + ' Hz to exactly 50 mono 20 ms frames, then stops', () => {
    const frames = [];
    let Processor;
    vm.runInNewContext(readFileSync(new URL('../public/mic-worklet.js', import.meta.url), 'utf8'), {
      sampleRate, AudioWorkletProcessor: class {
        constructor() { this.port = { postMessage: frame => frames.push(frame) }; }
      },
      registerProcessor(name, ctor) { assert.equal(name, 'board-microphone'); Processor = ctor; }
    });
    const input = new Processor();
    for (let i = 0; i < sampleRate; i += 128) {
      const size = Math.min(128, sampleRate - i);
      assert.equal(input.process([[new Float32Array(size).fill(0.5), new Float32Array(size)]]), true);
    }
    assert.equal(frames.length, 50);
    assert.ok(frames.every(frame => frame.byteLength === 640));
    assert.equal(new DataView(frames.at(-1)).getInt16(0, true), 8192);
    input.port.onmessage({ data: 'stop' });
    assert.equal(input.process([[new Float32Array(320)]]), false);
    assert.equal(frames.length, 50);
  });
}
