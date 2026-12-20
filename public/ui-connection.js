import {errors} from './ui-text.js';

// Treat each reconnected event stream as a new session. A late response from
// the former session may not replace state, refresh credentials or post twice.
export function connectBoard({onSnapshot, onConnection}) {
  let epoch = 0;
  let state, session, source, reconnect, heartbeat, inflight;
  let lastStatus, attempts = 0, stopped = false, posting = false;

  function status(next) {
    if (next !== lastStatus) onConnection(lastStatus = next);
  }
  function reset() {
    ++epoch;
    clearTimeout(reconnect);
    clearTimeout(heartbeat);
    source?.close();
    inflight?.abort();
    source = inflight = undefined;
  }
  function accept(next, initial = false) {
    if (!next || !Number.isSafeInteger(next.revision) || !next.projects?.length) return false;
    if (initial || !state || next.revision > state.revision) {
      state = next;
      onSnapshot(state, session);
    }
    return true;
  }
  function recover(force = false) {
    if (stopped) return;
    reset();
    status('offline');
    const delay = force ? 0 : Math.min(15000, 800 * 2 ** Math.min(attempts++, 5));
    reconnect = setTimeout(load, delay);
  }
  function alive() {
    attempts = 0;
    status('online');
    clearTimeout(heartbeat);
    heartbeat = setTimeout(recover, 25000);
  }
  async function load() {
    if (stopped) return;
    reset();
    const opened = epoch;
    status(state ? 'offline' : 'connecting');
    inflight = new AbortController();
    try {
      const response = await fetch('/api/state', {
        cache:'no-store', credentials:'same-origin', redirect:'error',
        signal:AbortSignal.any([inflight.signal, AbortSignal.timeout(15000)]),
      });
      if (!response.ok) throw new Error();
      const {state: next, ...meta} = await response.json();
      if (opened !== epoch) return;
      if (!meta.csrf || (session?.csrf === meta.csrf && next?.revision < state?.revision)) throw new Error();
      session = meta;
      if (!accept(next, true)) throw new Error();
      source = new EventSource('/events');
      heartbeat = setTimeout(recover, 25000);
      source.addEventListener('state', event => {
        if (opened !== epoch) return;
        let next;
        try { next = JSON.parse(event.data); } catch { return recover(); }
        if (!accept(next)) return recover();
        alive();
      });
      source.addEventListener('pulse', event => {
        if (opened !== epoch) return;
        let revision;
        try { ({revision} = JSON.parse(event.data)); } catch { return recover(); }
        if (!Number.isSafeInteger(revision)) return recover();
        if (revision > state.revision) return recover(true);
        alive();
      });
      source.onerror = () => { if (opened === epoch) recover(); };
    } catch {
      if (opened === epoch) recover();
    }
  }
  async function post(command) {
    if (posting) return {ok:false, reason:'busy'};
    if (lastStatus !== 'online' || !state || stopped) return {ok:false, reason:'disconnected'};
    const opened = epoch;
    posting = true;
    try {
      const response = await fetch('/api/command', {
        method:'POST', credentials:'same-origin', redirect:'error', cache:'no-store',
        headers:{'Content-Type':'application/json', 'X-Board-Token':session.csrf},
        body:JSON.stringify({revision:state.revision, command}),
        signal:AbortSignal.timeout(18000),
      });
      const data = await response.json().catch(() => ({}));
      if (epoch !== opened) return {ok:false, reason:'uncertain'};
      if (response.status === 403 || response.status === 409) {
        const reason = response.status === 409 ? 'stale' : 'session';
        recover(true);
        return {ok:false, reason};
      }
      if (!response.ok) {
        const reason = Object.hasOwn(errors, data.error) ? errors[data.error] : 'failed';
        return {ok:false, reason};
      }
      if (!accept(data.state)) throw new Error();
      return {ok:true, state:data.state};
    } catch {
      if (epoch === opened) recover();
      return {ok:false, reason:'uncertain'};
    } finally {
      posting = false;
    }
  }
  function close() {
    stopped = true;
    reset();
  }
  return {post, start:load, reconnect:() => recover(true), close};
}
