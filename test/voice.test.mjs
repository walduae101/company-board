import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoice } from '../lib/voice.mjs';
import { voicePresets } from '../lib/model.mjs';

const fixtureKey = 'not-a-real-service-credential';
const token = 'auth_tokens/simulated.one-use';
function request(mode = 'chat', preset = voicePresets[0]) {
  const member = { id: 'gm', status: 'active', ...preset, personality: 'private-instructions' };
  const project = { id: 'p', members: [member], goal: 'private-goal', tasks: [{ detail: 'private-task' }],
    messages: [{ authorId: member.id, text: 'private-report' }] };
  return { project, member, locale: 'en', mode };
}
const reply = () => Response.json({ name: token, debug: fixtureKey });

test('a missing key leaves the board usable and never calls a service', async () => {
  let requests = 0;
  const voice = createVoice({ apiKey: ' ', fetchImpl() { requests++; } });
  assert.equal(voice.status.available, false);
  await assert.rejects(voice.token(request()), { code: 'VOICE_DISABLED' });
  voice.close();
  assert.equal(requests, 0);
});

test('provision a short-lived, setup-locked session for each real voice without sending board data', async () => {
  const seen = [];
  const voice = createVoice({ apiKey: fixtureKey, fetchImpl: async (url, init) => {
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/auth_tokens');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers['x-goog-api-key'], fixtureKey);
    assert.doesNotMatch(init.body, /private-|not-a-real-service-credential/);
    const body = JSON.parse(init.body);
    assert.equal(body.uses, 1);
    assert.ok(Date.parse(body.newSessionExpireTime) > Date.now());
    assert.ok(Date.parse(body.newSessionExpireTime) <= Date.now() + 60_000);
    assert.ok(Date.parse(body.expireTime) > Date.parse(body.newSessionExpireTime));
    assert.ok(Date.parse(body.expireTime) <= Date.now() + 180_000);
    assert.equal(body.fieldMask, undefined);
    seen.push(body.bidiGenerateContentSetup);
    return reply();
  }});
  assert.deepEqual(voice.status, { available: true, model: 'gemini-live-1' });
  for (const preset of voicePresets) {
    const result = await voice.token({ ...request('speak', preset), locale: 'ar' });
    assert.deepEqual(Object.keys(result).sort(), ['model', 'setup', 'token']);
    assert.equal(result.token, token);
    assert.equal(result.model, 'models/gemini-live-1');
    assert.deepEqual(result.setup, seen.at(-1));
    assert.deepEqual(result.setup.generationConfig.responseModalities, ['AUDIO']);
    assert.equal(result.setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, preset.voice);
    assert.equal(result.setup.tools, undefined);
    assert.equal(result.setup.inputAudioTranscription, undefined);
    assert.deepEqual(result.setup.outputAudioTranscription, {});
    assert.doesNotMatch(JSON.stringify(result), /private-|not-a-real-service-credential/);
  }
  assert.equal(new Set(seen.map(s => s.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName)).size, voicePresets.length);
  const chat = await voice.token(request());
  assert.deepEqual(chat.setup.inputAudioTranscription, {});
  assert.equal(chat.setup.outputAudioTranscription, undefined);
  assert.equal(chat.setup.realtimeInputConfig.automaticActivityDetection.disabled, true);
  assert.equal(chat.setup.tools, undefined);
  voice.close();
});

test('a member outside this project, archived voice, invalid mode and unsupported model fail locally', async () => {
  let count = 0;
  const deps = { apiKey: fixtureKey, fetchImpl() { count++; return reply(); } };
  const live = createVoice(deps);
  const missing = request();
  missing.project.members = [];
  const archived = request();
  archived.member.status = 'archived';
  const badVoice = request();
  badVoice.member.voice = 'invented';
  for (const data of [missing, archived, badVoice, request('record'), { ...request(), locale: 'unknown' }]) {
    await assert.rejects(live.token(data), { code: 'VOICE_INVALID' });
  }
  const unsupported = createVoice({ ...deps, model: 'not-a-live-model' });
  assert.equal(unsupported.status.available, false);
  await assert.rejects(unsupported.token(request()), { code: 'VOICE_INVALID' });
  assert.equal(count, 0);
});

test('no credentials or provider detail are exposed on failure, and closing cancels outstanding requests', async () => {
  for (const fetchImpl of [
    async () => { throw Error(fixtureKey); },
    async () => Response.json({ message: fixtureKey }, { status: 429 }),
    async () => Response.json({ name: 'auth_tokens/' + fixtureKey }),
    async () => Response.json({ name: 'auth_tokens/a?other=bad' }),
    async () => new Response('invalid')
  ]) {
    const live = createVoice({ apiKey: fixtureKey, model: 'gemini-4-live', fetchImpl });
    await assert.rejects(live.token(request()), e => e.code === 'VOICE_UNAVAILABLE' && !String(e).includes(fixtureKey));
  }
  let pending;
  const live = createVoice({ apiKey: fixtureKey, fetchImpl: (_, { signal }) => new Promise((_, reject) => {
    pending = signal;
    signal.addEventListener('abort', () => reject(Error('stopped')), { once: true });
  }) });
  const issued = live.token(request());
  live.close();
  await assert.rejects(issued, { code: 'VOICE_UNAVAILABLE' });
  assert.ok(pending.aborted);
  assert.equal(live.status.available, false);
  await assert.rejects(live.token(request()), { code: 'VOICE_DISABLED' });
});
