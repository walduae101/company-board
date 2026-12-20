const endpoint = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
const worklet = new URL('./mic-worklet.js', import.meta.url);
const models = new Set(['gemini-live-1', 'gemini-4-live']);
const credential = /(?:\b(?:password|api[_-]?key|access[_-]?token|secret)\s*[:=]|\bBearer\s+\S+|-----BEGIN .*PRIVATE KEY|AIza[\w-]{30,}|\bsk-[\w-]{24,})/i;

const icons = {
  mute: 'M11 5 6 9H3v6h3l5 4ZM16 10l5 5m0-5-5 5',
  sound: 'M11 5 6 9H3v6h3l5 4ZM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12',
  mic: 'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3',
  record: 'M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4'
};

function label(button, description, icon, pressed) {
  button.title = description;
  button.setAttribute('aria-label', description);
  button.setAttribute('aria-pressed', String(pressed));
  // The only markup inserted here consists of fixed, local icon paths.
  button.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + icons[icon] + '"/></svg>';
}

function digits(text) {
  return text.replace(/\p{Nd}/gu, ch => {
    const n = ch.codePointAt(0);
    let first = n;
    while (/\p{Nd}/u.test(String.fromCodePoint(first - 1))) first--;
    return String((n - first) % 10);
  });
}

function normalized(value) {
  // Keep word boundaries, signs, units and decimal separators significant.
  return digits(value).normalize('NFC').toLowerCase().trim()
    .replace(/\s+/gu, ' ').replace(/[.!?؟…]+$/u, '').trim();
}

function stopStream(stream) {
  for (const track of stream?.getTracks() || []) track.stop();
}

function pcm(part) {
  if (!/^audio\/pcm\s*;\s*rate=24000$/i.test(part.mimeType) ||
      typeof part.data !== 'string' || part.data.length > 1_048_576) throw Error('AUDIO');
  const binary = atob(part.data);
  if (!binary.length || binary.length % 2) throw Error('AUDIO');
  const samples = new Float32Array(binary.length / 2);
  for (let i = 0; i < samples.length; i++) {
    const word = binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8);
    samples[i] = (word << 16 >> 16) / 32768;
  }
  return samples;
}

export function mountVoice({ container, mic, onText, notify }, host = globalThis) {
  const doc = host.document;
  const buttons = new Map();
  const life = new AbortController();
  const watch = { signal: life.signal };
  const pending = [];
  let context, current, audio, workletReady, dialog, lastMessage;
  let mode = 'off', speaking = false, destroyed = false;
  const tr = (en, ar) => context?.locale === 'ar' ? ar : en;
  const focused = () => !destroyed && !doc.hidden && doc.hasFocus();
  const enabled = () => mode === 'live' || mode === 'dictate';
  const local = () => !!(host.speechSynthesis && host.SpeechSynthesisUtterance);
  const cloud = () => context?.voice?.available && models.has(context.voice.model) && !!host.WebSocket;
  const activeMember = id => context?.project?.members.find(m => m.id === id && m.status === 'active');
  const live = c => current === c && focused();
  const failure = () => tr('Voice is unavailable. You can still type.', 'تعذّر تشغيل الصوت. تقدر تكتب رسالتك.');
  const noInput = () => tr('No speech detected. Hold the mic while you speak.', 'ما وصل كلام واضح. اضغط باستمرار وأنت تتكلّم.');

  function makeButton(parent, className = 'icon-button') {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = className;
    parent.append(b);
    return b;
  }
  const sound = makeButton(container);

  function repaint() {
    const off = mode === 'off';
    label(sound, off ? tr('Voice settings', 'إعدادات الصوت') : tr('Mute voice and stop dictation', 'كتم الصوت وإيقاف الإملاء'), off ? 'mute' : 'sound', !off);
    for (const b of buttons.keys()) {
      const held = current?.held && current.button === b;
      const hint = held ? tr('Release to finish', 'ارفع يدك للإنهاء') : enabled()
        ? tr('Hold to dictate with Gemini', 'اضغط باستمرار للإملاء مع Gemini')
        : tr('Set up dictation', 'إعداد الإملاء');
      label(b, hint, held ? 'record' : 'mic', !!held);
    }
  }

  function duck(value) {
    if (speaking === value) return;
    speaking = value;
    host.dispatchEvent(new host.CustomEvent('board:speaking', { detail: value }));
    // Dictation lowers the music too, but only a saved message animates its author.
    const memberId = value && current?.type === 'speak' ? current.id : null;
    host.dispatchEvent(new host.CustomEvent('board:speaker', { detail: memberId }));
  }

  function stopMic(c) {
    c.held = false;
    stopStream(c.stream);
    c.stream = null;
    if (c.processor) {
      c.processor.port.onmessage = null;
      c.processor.port.postMessage('stop');
      c.processor.port.close();
      c.processor.disconnect();
      c.processor = null;
    }
    c.input?.disconnect();
    c.input = null;
    c.frames.length = 0;
  }

  function finish(c, notice) {
    if (current !== c) return;
    current = null;
    c.abort.abort();
    stopMic(c);
    clearTimeout(c.timer);
    clearTimeout(c.finalize);
    c.socket?.close();
    c.source?.stop();
    c.source?.disconnect();
    if (c.utterance) host.speechSynthesis.cancel();
    duck(false);
    repaint();
    if (notice && !destroyed) notify(notice);
    if (pending.length) queueMicrotask(next);
  }

  function cancel() {
    pending.length = 0;
    if (current) finish(current);
  }

  function mute() {
    cancel();
    mode = 'off';
    if (audio) audio.close().catch(() => {});
    audio = workletReady = null;
    repaint();
  }

  function getAudio() {
    audio ??= new host.AudioContext();
    return audio;
  }

  function options() {
    if (!context || destroyed || dialog) return;
    const box = dialog = doc.createElement('dialog');
    box.dir = context.locale === 'ar' ? 'rtl' : 'ltr';
    const title = tr('Voice for this project', 'الصوت لهذا المشروع');
    box.setAttribute('aria-label', title);
    const body = doc.createElement('div');
    Object.assign(body.style, { display: 'grid', gap: '8px' });
    box.append(body);
    const heading = doc.createElement('h2');
    heading.textContent = title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    body.append(heading);
    const note = content => {
      const p = doc.createElement('p');
      p.textContent = content;
      body.append(p);
    };
    const choices = doc.createElement('div');
    Object.assign(choices.style, { display: 'grid', gap: '8px', marginBlockStart: '16px' });
    function choice(text, pick) {
      const b = makeButton(choices, pick ? 'secondary' : 'text-button');
      b.style.minHeight = '48px';
      b.textContent = text;
      b.addEventListener('click', () => {
        if (dialog !== box) return;
        box.close();
        if (!pick) return;
        mute();
        mode = pick;
        repaint();
        if (enabled()) {
          try {
            const ctx = getAudio();
            ctx.resume().catch(() => { if (ctx === audio) { mute(); notify(failure()); } });
          } catch { mute(); notify(failure()); return; }
          notify(tr('Hold the mic to dictate. Tap sound to mute.', 'اضغط باستمرار للإملاء. اضغط زر الصوت للكتم.'));
        } else notify(tr('Device voices will read new team messages.', 'سيقرأ جهازك رسائل الفريق الجديدة.'));
      });
    }
    if (local()) {
      note(tr('Device voices read new team messages locally. Voices depend on the device.',
        'يقرأ الجهاز رسائل الفريق الجديدة محليًا بالأصوات المتاحة عليه.'));
      choice(tr('Use device voices', 'استخدام أصوات الجهاز'), 'device');
    }
    if (cloud()) {
      note(tr('Gemini receives audio while you hold the mic. Release to send the text to chat or fill an answer. Team voices also send new team messages to Google. These can include names, tasks and evidence. Charges may apply.',
        'يصل صوتك إلى Gemini أثناء الضغط فقط. ارفع يدك لإرسال النص للمحادثة أو تعبئة الإجابة. تفعيل أصوات الفريق يرسل رسائله الجديدة إلى Google وقد تشمل أسماء ومهام وأدلة. قد تُحسب رسوم.'));
      choice(tr('Gemini dictation only', 'إملاء Gemini فقط'), 'dictate');
      choice(tr('Gemini dictation and team voices', 'إملاء Gemini وأصوات الفريق'), 'live');
    } else note(tr('Gemini dictation needs a configured local server and a supported browser. Typing is always available.',
      'يحتاج إملاء Gemini إلى تهيئة الخادم المحلي ومتصفح متوافق. يمكنك الكتابة دائمًا.'));
    choice(tr('Cancel', 'إلغاء'));
    body.append(choices);
    box.addEventListener('close', () => { if (dialog === box) dialog = null; box.remove(); }, { once: true });
    doc.body.append(box);
    box.showModal();
  }

  sound.addEventListener('click', () => mode === 'off' ? options() : mute(), watch);

  function open(person, type) {
    const c = current = {
      id: person.id, voice: person.voice, type, held: type === 'chat',
      abort: new AbortController(), frames: [], chunks: [], samples: 0, transcript: ''
    };
    c.timer = setTimeout(() => finish(c, failure()), 60_000);
    return c;
  }

  function readOnDevice(c) {
    if (!live(c) || !local()) return finish(c, failure());
    const lang = /\p{Script=Arabic}/u.test(c.text) ? 'ar' : 'en';
    const choices = host.speechSynthesis.getVoices()
      .filter(v => v.localService === true && v.lang?.split(/[-_]/)[0].toLowerCase() === lang);
    if (!choices.length) return finish(c, tr('No local voice for this language.', 'لا يوجد صوت محلي لهذه اللغة.'));
    const index = context.project.members.findIndex(m => m.id === c.id);
    const line = c.utterance = new host.SpeechSynthesisUtterance(c.text);
    line.voice = choices[index % choices.length];
    line.lang = line.voice.lang;
    line.pitch = 0.88 + (index % 7) * 0.04;
    line.rate = 0.94 + (Math.floor(index / 7) % 5) * 0.03;
    line.onstart = () => { if (live(c)) duck(true); };
    line.onend = () => finish(c);
    line.onerror = () => finish(c, failure());
    host.speechSynthesis.speak(line);
  }

  function send(c, data) {
    if (!live(c) || c.socket?.readyState !== 1 || c.socket.bufferedAmount > 262144) throw Error('DISCONNECTED');
    c.socket.send(JSON.stringify(data));
  }

  function pushAudio(c, packet) {
    if (!c.held) return;
    const data = btoa(String.fromCharCode(...new Uint8Array(packet)));
    send(c, { realtimeInput: { audio: { data, mimeType: 'audio/pcm;rate=16000' } } });
    c.sent = true;
  }

  function playConfirmed(c) {
    // Discard any improvised output before playback. The saved message is authoritative.
    if (!c.samples || !normalized(c.text) || normalized(c.transcript) !== normalized(c.text)) {
      return finish(c, tr('The audio did not match the saved message. Read it in chat.',
        'الصوت لم يطابق الرسالة المحفوظة. راجعها في المحادثة.'));
    }
    const ctx = getAudio();
    const buffer = ctx.createBuffer(1, c.samples, 24000);
    let offset = 0;
    for (const samples of c.chunks) {
      buffer.copyToChannel(samples, 0, offset);
      offset += samples.length;
    }
    c.chunks.length = 0;
    c.source = ctx.createBufferSource();
    c.source.buffer = buffer;
    c.source.onended = () => finish(c);
    c.source.connect(ctx.destination);
    c.source.start();
    duck(true);
  }

  function finishDictation(c) {
    if (!live(c) || c.held || !c.sent || !c.button.isConnected) return finish(c);
    const value = c.transcript.trim();
    finish(c);
    if (!value) return notify(noInput());
    if (credential.test(value)) return notify(tr('Sensitive text was not submitted.', 'لم يُرسل النص الحساس.'));
    Promise.resolve(onText(value)).catch(() => { if (!destroyed) notify(failure()); });
  }

  function receive(c, message) {
    if (!live(c) || c.done) return;
    if (message.error || message.goAway || message.toolCall) return finish(c, failure());
    if (message.setupComplete && !c.ready) {
      c.ready = true;
      if (c.type === 'speak') {
        send(c, { realtimeInput: { text: JSON.stringify({ text: c.text }) } });
      } else {
        if (!c.held) return finish(c);
        send(c, { realtimeInput: { activityStart: {} } });
        for (const frame of c.frames) pushAudio(c, frame);
        c.frames.length = 0;
      }
    }
    const content = message.serverContent;
    if (!c.ready || !content) return;
    if (content.interrupted) return finish(c, failure());
    const fragment = c.type === 'chat' ? content.inputTranscription : content.outputTranscription;
    if (typeof fragment?.text === 'string') c.transcript += fragment.text;
    if (c.transcript.length > 4000) return finish(c, failure());
    if (c.type === 'chat') {
      // Never submit model output. Input transcription can arrive after the turn marker.
      if (!c.held && c.sent && (content.turnComplete || c.ended)) {
        c.ended = true;
        clearTimeout(c.finalize);
        c.finalize = setTimeout(() => finishDictation(c), c.transcript ? 250 : 1500);
      }
      return;
    }
    for (const part of content.modelTurn?.parts || []) {
      if (!part.inlineData || part.thought) continue;
      const samples = pcm(part.inlineData);
      if ((c.samples += samples.length) > 24_000 * 45) return finish(c, failure());
      c.chunks.push(samples);
    }
    if (content.turnComplete) {
      c.done = true;
      c.socket.close();
      playConfirmed(c);
    }
  }

  async function connect(c) {
    const response = await host.fetch('/api/voice-token', {
      method: 'POST', mode: 'same-origin', redirect: 'error', cache: 'no-store',
      signal: c.abort.signal,
      headers: { 'Content-Type': 'application/json', 'X-Board-Token': context.csrf },
      body: JSON.stringify({ projectId: context.project.id, memberId: c.id, mode: c.type })
    });
    if (!response.ok) throw Error('TOKEN');
    const { token, setup, model } = await response.json();
    if (!live(c)) return;
    if (typeof token !== 'string' || !/^auth_tokens\/[A-Za-z0-9._~+/=-]{1,16384}$/.test(token) ||
        model !== 'models/' + context.voice.model || setup?.model !== model ||
        setup.generationConfig?.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName !== c.voice) throw Error('CONFIG');
    const url = new URL(endpoint);
    url.searchParams.set('access_token', token);
    const socket = c.socket = new host.WebSocket(url);
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => {
      try { send(c, { setup }); } catch { finish(c, failure()); }
    };
    socket.onmessage = event => {
      try {
        if (!live(c)) return;
        const raw = typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data);
        if (raw.length > 2_000_000) throw Error('FRAME');
        receive(c, JSON.parse(raw));
      } catch { finish(c, failure()); }
    };
    socket.onclose = socket.onerror = () => {
      if (!c.done && !c.ended) finish(c, failure());
    };
  }

  function next() {
    if (current || !focused() || !pending.length) return;
    const item = pending.shift();
    const member = activeMember(item.authorId);
    if (!member || !context.project.messages.some(m => m.id === item.id && m.text === item.text && m.authorId === member.id)) {
      return queueMicrotask(next);
    }
    const c = open(member, 'speak');
    c.text = digits(item.text);
    try {
      if (mode === 'device') readOnDevice(c);
      else if (mode === 'live') {
        getAudio().resume().then(() => { if (live(c)) return connect(c); }).catch(() => finish(c, failure()));
      } else finish(c);
    } catch { finish(c, failure()); }
  }

  async function capture(c) {
    const ctx = getAudio();
    if (!ctx.audioWorklet || !host.AudioWorkletNode || !host.navigator.mediaDevices?.getUserMedia) throw Error('MIC');
    const micRequest = host.navigator.mediaDevices.getUserMedia({
      video: false, audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }
    }).then(stream => {
      // A permission prompt can resolve after release, cancellation or even unmount.
      if (!live(c) || !c.held) return stopStream(stream);
      c.stream = stream;
      const lost = () => { if (c.held) finish(c, failure()); };
      for (const track of stream.getTracks()) {
        track.addEventListener('ended', lost, { signal: c.abort.signal });
        track.addEventListener('mute', lost, { signal: c.abort.signal });
        if (track.muted || track.readyState === 'ended') return lost();
      }
    });
    workletReady ??= ctx.audioWorklet.addModule(worklet);
    await Promise.all([micRequest, ctx.resume(), workletReady]);
    if (!live(c) || !c.held) return;
    if (!c.stream?.getAudioTracks().length || ctx.state !== 'running') throw Error('MIC');
    c.input = ctx.createMediaStreamSource(c.stream);
    c.processor = new host.AudioWorkletNode(ctx, 'board-microphone', {
      numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit'
    });
    c.processor.onprocessorerror = () => finish(c, failure());
    c.processor.port.onmessage = ({ data }) => {
      if (!c.held || !live(c)) return;
      if (!(data instanceof ArrayBuffer) || data.byteLength !== 640 || c.frames.length >= 300) return finish(c, failure());
      if (!c.heard) c.heard = new Int16Array(data).some(x => Math.abs(x) > 32);
      try {
        if (c.ready) pushAudio(c, data);
        else c.frames.push(data);
      } catch { finish(c, failure()); }
    };
    c.input.connect(c.processor);
    await connect(c);
  }

  function press(button, identifier) {
    if (!enabled() || current?.held || !focused()) return;
    const person = activeMember('gm');
    if (!person || !cloud() || context.project.paused) return notify(failure());
    cancel();
    const c = open(person, 'chat');
    c.button = button;
    c.identifier = identifier;
    duck(true);
    repaint();
    capture(c).catch(() => finish(c, failure()));
  }

  function release(identifier, cancelled = false) {
    const c = current;
    if (!c?.held || c.identifier !== identifier) return;
    // Stop the tracks synchronously. Never send queued audio after a release.
    stopMic(c);
    repaint();
    if (cancelled || !live(c)) return finish(c);
    if (!c.ready || !c.sent) return finish(c, tr('Released before connection. Hold a little longer.', 'انتهى الضغط قبل الاتصال. اضغط مدة أطول.'));
    if (!c.heard) return finish(c, noInput());
    clearTimeout(c.timer);
    c.timer = setTimeout(() => finish(c, failure()), 18_000);
    try { send(c, { realtimeInput: { activityEnd: {} } }); }
    catch { finish(c, failure()); }
  }

  function attachMic(parent) {
    if (destroyed) return () => {};
    if (current?.type === 'chat') cancel();
    const b = makeButton(parent);
    b.style.touchAction = 'none';
    const binding = new AbortController();
    const listener = { signal: binding.signal };
    b.addEventListener('pointerdown', e => {
      if (!enabled() || e.button !== 0 || e.isPrimary === false || current?.held) return;
      e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch { return; }
      press(b, e.pointerId);
    }, listener);
    b.addEventListener('lostpointercapture', e => release(e.pointerId, true), listener);
    b.addEventListener('keydown', e => {
      if (!enabled() || !['Space', 'Enter'].includes(e.code)) return;
      e.preventDefault();
      if (!e.repeat) press(b, e.code);
    }, listener);
    b.addEventListener('blur', () => {
      if (current?.button === b && current.held && typeof current.identifier === 'string') cancel();
    }, listener);
    b.addEventListener('contextmenu', e => e.preventDefault(), listener);
    b.addEventListener('click', () => { if (!enabled()) options(); }, listener);
    const detach = () => {
      if (current?.button === b) cancel();
      binding.abort();
      buttons.delete(b);
      b.remove();
    };
    buttons.set(b, detach);
    repaint();
    return detach;
  }

  attachMic(mic);
  host.addEventListener('pointerup', e => release(e.pointerId), watch);
  host.addEventListener('pointercancel', e => release(e.pointerId, true), watch);
  host.addEventListener('keyup', e => release(e.code), watch);
  host.addEventListener('keydown', e => { if (e.key === 'Escape') cancel(); }, watch);
  host.addEventListener('blur', cancel, watch);
  host.addEventListener('pagehide', mute, watch);
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) cancel(); }, watch);

  function update(nextContext) {
    if (destroyed) return;
    const { project, state, csrf, locale, voice } = nextContext;
    const reset = !context || context.project.id !== project.id || context.csrf !== csrf ||
      context.locale !== locale || context.voice?.model !== voice?.model ||
      context.voice?.available !== voice?.available;
    if (!reset && state.revision <= context.state.revision) return;
    const old = lastMessage;
    const messages = project.messages;
    lastMessage = messages.at(-1)?.id;
    context = nextContext;
    if (reset) {
      dialog?.close();
      mute();
      return;
    }
    if (project.paused || (current && activeMember(current.id)?.voice !== current.voice)) return cancel();
    if (!focused() || current?.held || !['live', 'device'].includes(mode)) return;
    const anchor = old ? messages.findIndex(m => m.id === old) : -1;
    if (old && anchor < 0) return;
    for (const m of messages.slice(anchor + 1)) {
      if (!activeMember(m.authorId) || m.kind === 'system' || m.authorId === 'owner' || !m.text?.trim()) continue;
      if (credential.test(m.text) || m.text.length > 1200) {
        notify(tr('Read this message in chat.', 'راجع هذه الرسالة في المحادثة.'));
        continue;
      }
      if (pending.length === 4) pending.shift();
      pending.push(m);
    }
    next();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    life.abort();
    mute();
    dialog?.close();
    dialog?.remove();
    for (const detach of buttons.values()) detach();
    sound.remove();
  }

  return { update, attachMic, destroy };
}
