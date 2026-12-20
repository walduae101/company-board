import {mountRoom} from './room.js';
import {mountDJ} from './dj.js';
import {mountVoice} from './voice.js';
import {connectBoard} from './ui-connection.js';
import {createEditors} from './ui-forms.js';
import {createLists} from './ui-lists.js';
import {$, t, element, display, setText, localize, button} from './ui-text.js';

const workspace = $('workspace');
const message = $('message');
const small = matchMedia('(max-width: 900px)');
const drafts = new Map();
const preference = 'company-board.project';
let state, session, project, selectedId = 'gm', language;
let room, dj, voice, mounted = false, mountError = false;
let connection = 'connecting', noticeTimeout, sending = false;
let projectId;
try { projectId = localStorage.getItem(preference); } catch { /* Session only. */ }

const context = () => ({
  ...session, state, project, selectedId, locale:state.locale,
  templates:session.templates || ['blank'],
});
const board = connectBoard({onSnapshot, onConnection});
const edit = createEditors({
  context, post:board.post, switchProject, notify,
  onTask:() => { show('tasks'); lists.showAll(); },
  attachMic:container => voice?.attachMic?.(container),
});
const lists = createLists({edit, select, context});

// Convert decimal input after composition without moving the caret or changing identifiers.
function normalizeInput({target, isComposing}) {
  if (isComposing || !target.matches('input[type="text"],textarea')) return;
  const previous = target.value;
  const next = display(previous);
  if (next === previous) return;
  const position = index => display(previous.slice(0,index)).length;
  const start = position(target.selectionStart), end = position(target.selectionEnd);
  const direction = target.selectionDirection;
  target.value = next;
  target.setSelectionRange(start,end,direction);
}
document.addEventListener('input',normalizeInput,true);
document.addEventListener('compositionend',normalizeInput,true);

function notify(text) {
  clearTimeout(noticeTimeout);
  const inEditor = $('editor').open;
  const node = $(inEditor ? 'form-status' : 'notice');
  node.hidden = false;
  setText(node,text);
  if (!inEditor) noticeTimeout = setTimeout(() => setText(node,''),7500);
}
function onConnection(status) {
  connection = status;
  $('connection').dataset.status = status;
  setText($('connection-label'),t(status));
  $('connection').title = t(status);
  if (!state && status === 'offline') {
    $('loading').replaceChildren(element('p','',t(status)),
      button('retry','secondary',board.reconnect));
  }
  availability();
}
function availability() {
  const online = connection === 'online';
  $('send').disabled = sending || !online || !message.value.trim();
  $('message').disabled = !state;
  $('language').disabled = !online;
  $('projects').disabled = $('settings').disabled = $('ask').disabled = $('project-summary').disabled = !state;
  $('new-task').disabled = $('new-member').disabled = !state || project.paused;
  if (state) {
    $('new-task').title = t(project.paused ? 'errorPaused' : 'newTask');
    $('new-member').title = t(project.paused ? 'errorPaused' : 'addMember');
  }
}
function show(pane) {
  const data = workspace.dataset;
  data.pane = pane;
  if (pane === 'studio' || pane === 'tasks') data.view = pane;
  else data.side = pane;
  layout();
}
function layout() {
  const data = workspace.dataset;
  const visible = pane => small.matches ? pane === data.pane : pane === data.view || pane === data.side;
  for (const action of workspace.querySelectorAll('nav [data-pane]')) {
    const pane = action.dataset.pane;
    const active = visible(pane);
    action.setAttribute('aria-pressed', String(active));
    if (pane === 'studio') {
      // Preserve measured canvas size and camera state behind the task view.
      $('studio').inert = !active;
      $('studio').classList.toggle('covered',!active);
      room?.setVisible(active);
    } else $(pane).hidden = !active;
  }
  if (project) {
    updateProjectMode();
    if (visible('chat')) lists.showChat();
  }
}
function updateProjectMode() {
  const mode = [project.template === 'studio' && t('example'),project.paused && t('paused')];
  if (small.matches) mode.push($('completed').textContent);
  setText($('project-mode'),mode.filter(Boolean).join(' / '));
  $('project-mode').classList.toggle('attention',project.paused);
}
function mount() {
  mounted = true;
  try {
    room = mountRoom({
      container:$('room-host'), onSelect:select,
      onPair:edit.pair, onPreview:() => show('tasks'), notify,
    });
  } catch {
    mountError = true;
    $('loading').replaceChildren(element('p','',t('unavailable')));
  }
  try { dj = mountDJ({container:$('dj-mount'),notify}); }
  catch { $('dj-mount').hidden = true; notify(t('audioError')); }
  try {
    voice = mountVoice({container:$('voice-mount'),mic:$('composer-mic'),onText:dictated,notify});
  } catch {
    $('voice-mount').hidden = $('composer-mic').hidden = true;
    notify(t('audioError'));
  }
}
function updateParts() {
  const next = context();
  for (const part of [room,dj,voice]) {
    try { part?.update(next); }
    catch { notify(t(part === room ? 'unavailable' : 'audioError')); }
  }
}
function remember(id) {
  try { localStorage.setItem(preference,id); } catch { /* Project selection remains in memory. */ }
}
function switchProject(id) {
  if (!state.projects.some(item => item.id === id)) return notify(t('missing'));
  if (project.id === id) return;
  projectId = id;
  show('studio');
  workspace.dataset.side = 'team';
  layout();
  onSnapshot(state, session);
}
function select(id) {
  if (!project?.members.some(m => m.id === id && m.status !== 'archived')) return;
  selectedId = id;
  lists.update();
  updateParts();
  edit.profile(id);
}
function onSnapshot(next, meta) {
  state = next;
  session = meta;
  const current = state.projects.find(item => item.id === projectId) || state.projects[0];
  if (current.id !== project?.id) {
    if (project) drafts.set(project.id,message.value);
    selectedId = 'gm';
    projectId = current.id;
    remember(projectId);
    message.value = drafts.get(projectId) || '';
    resizeComposer();
    setText($('notice'),'');
  }
  project = current;
  if (!project.members.some(m => m.id === selectedId && m.status !== 'archived')) selectedId = 'gm';
  if (language !== state.locale) {
    language = state.locale;
    localize(language);
    $('language').lang = language === 'ar' ? 'en' : 'ar';
    setText($('language'),language === 'ar' ? 'English' : 'العربية');
    setText($('connection-label'),t(connection));
    $('connection').title = t(connection);
  }
  document.title = display(project.name) + ' | Company Board';
  setText($('company'),state.company);
  setText($('project-name'),project.name);
  $('projects').title = display(state.company + ' / ' + project.name);
  $('projects').setAttribute('aria-label', t('projects') + ' ' + display(project.name));
  setText($('project-label'),t('projectGoal'));
  setText($('project-goal'),project.goal || t('addGoal'));
  const owner = project.members.find(m => m.id === 'gm');
  message.placeholder = t('composeName',{name:owner.name});
  const total = project.tasks.length;
  const done = project.tasks.filter(item => item.status === 'done').length;
  const summary = total ? t('count',{done,total}) : t('noTasks');
  setText($('completed'),summary);
  updateProjectMode();
  $('progress').max = total || 1;
  $('progress').value = done;
  $('progress').setAttribute('aria-valuetext',summary);
  $('progress').hidden = !total;
  workspace.setAttribute('aria-busy','false');
  availability();
  lists.update();
  edit.refresh();
  if (!mounted) mount();
  $('loading').hidden = !mountError;
  updateParts();
}

function resizeComposer() {
  message.style.height = 'auto';
  message.style.height = Math.min(128,Math.max(message.scrollHeight,48)) + 'px';
}
async function send(text, fromVoice = false) {
  if (!text.trim() || !project || sending) return;
  const id = project.id;
  sending = true;
  availability();
  show('chat');
  lists.readLatest();
  try {
    const result = await board.post({type:'chat',projectId:id,text:text.trim()});
    const active = id === project.id;
    if (result.ok) {
      if (!fromVoice && (active ? message.value : drafts.get(id)) === text) {
        if (active) {
          message.value = '';
          resizeComposer();
        }
        drafts.delete(id);
      }
      if (active) lists.readLatest();
    } else {
      if (fromVoice && !(active ? message.value : drafts.get(id))) {
        drafts.set(id,text);
        if (active) {
          message.value = display(text);
          resizeComposer();
        }
      }
      if (active) notify(t(result.reason));
    }
  } finally {
    sending = false;
    availability();
  }
}
function dictated(text) {
  if (edit.voiceInput(text)) return;
  if (sending) {
    if (!message.value) {
      message.value = display(text);
      resizeComposer();
      notify(t('voiceDraft'));
    } else notify(t('busy'));
    return;
  }
  return send(text,true);
}
$('composer').addEventListener('submit',event => {
  event.preventDefault();
  if (!sending) send(message.value);
});
message.addEventListener('keydown',event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault();
    if (!event.repeat) send(message.value);
  }
});
message.addEventListener('input',() => { resizeComposer(); availability(); });
$('projects').addEventListener('click',edit.projects);
$('project-summary').addEventListener('click',() => edit.projectForm());
$('new-task').addEventListener('click',() => edit.taskForm());
$('new-member').addEventListener('click',() => edit.profile());
$('settings').addEventListener('click',edit.settings);
$('ask').addEventListener('click',edit.ask);
$('language').addEventListener('click',async () => {
  const result = await board.post({type:'settings',locale:state.locale === 'ar' ? 'en' : 'ar'});
  if (!result.ok) notify(t(result.reason));
});
workspace.querySelectorAll('nav button[data-pane]').forEach(node => {
  node.addEventListener('click',() => show(node.dataset.pane));
});
small.addEventListener('change',layout);
window.addEventListener('online',board.reconnect);
window.addEventListener('pageshow',event => { if (event.persisted) board.reconnect(); });
window.addEventListener('pagehide',event => {
  if (event.persisted) return;
  board.close();
  for (const part of [voice,dj,room]) part?.destroy?.();
});
localize('en');
layout();
board.start();
