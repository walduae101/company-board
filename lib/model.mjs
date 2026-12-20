import { randomUUID } from 'node:crypto';
import { blueprint } from './templates.mjs';

export const templates = Object.freeze(['blank', 'studio', 'operations', 'research', 'events']);
export const hats = Object.freeze(['none', 'cap', 'headset', 'beanie', 'hardhat', 'crown', 'wizard', 'detective', 'propeller', 'visor']);
export const limits = Object.freeze({
  company: 100, projectName: 100, goal: 1000, memberName: 60, role: 100, personality: 600,
  title: 160, detail: 4000, evidence: 4000, note: 4000, text: 4000, answer: 4000,
  choices: 8, choice: 160, recommendation: 1000,
  projects: 64, members: 500, activeMembers: 30, tasks: 2000, questions: 1000, messages: 10000,
});
const voices = {
  FEMALE: 'Achernar Aoede Autonoe Callirrhoe Despina Erinome Gacrux Kore Laomedeia Leda Pulcherrima Sulafat Vindemiatrix Zephyr',
  MALE: 'Achird Algenib Algieba Alnilam Charon Enceladus Fenrir Iapetus Orus Puck Rasalgethi Sadachbia Sadaltager Schedar Umbriel Zubenelgenubi',
};
export const voicePresets = Object.freeze(Object.entries(voices).flatMap(([gender, names]) =>
  names.split(' ').map(voice => Object.freeze({ voice, gender }))));

const voiceMap = new Map(voicePresets.map(p => [p.voice, p.gender]));
const priorities = ['low', 'normal', 'high'];
const stages = ['todo', 'doing', 'blocked', 'review', 'done'];
const kinds = ['message', 'assignment', 'report', 'system', 'question', 'reply'];
const locales = ['en', 'ar'];
const has = Object.hasOwn;

function check(condition, code = 'INVALID_INPUT') {
  if (!condition) throw Object.assign(new Error(code), { code });
}

// Only ordinary JSON records are accepted. Never spread unknown properties onto live data.
function record(value, allowed, required = allowed, code = 'INVALID_STATE', allowUndefined = false) {
  check(value && typeof value === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)), code);
  for (const key of Reflect.ownKeys(value)) {
    const prop = Object.getOwnPropertyDescriptor(value, key);
    check(allowed.includes(key) && prop.enumerable && has(prop, 'value') &&
      (allowUndefined || prop.value !== undefined), code);
  }
  check(required.every(key => has(value, key)), code);
}

function list(items, max) {
  check(Array.isArray(items) && Object.getPrototypeOf(items) === Array.prototype);
  check(items.length <= max, 'LIMIT_REACHED');
  check(Reflect.ownKeys(items).length === items.length + 1);
  for (let i = 0; i < items.length; i++) {
    const prop = Object.getOwnPropertyDescriptor(items, i);
    check(prop?.enumerable && has(prop, 'value'));
  }
}

function text(value, max, required = true, multiline = false) {
  check(typeof value === 'string' && value.length <= max && value.isWellFormed(), 'INVALID_TEXT');
  const clean = value.replace(/\r\n?/g, '\n').trim();
  check(!/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/u.test(clean) &&
    (multiline || !/[\n\t\u2028\u2029]/u.test(clean)), 'INVALID_TEXT');
  check((!required && !clean) || /[^\s\p{Cf}\p{M}]/u.test(clean), 'INVALID_TEXT');
  return clean;
}

function canonical(value, ...args) {
  check(value === text(value, ...args), 'INVALID_TEXT');
}

function date(value) {
  if (value === '') return;
  check(typeof value === 'string' && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, 'INVALID_DATE');
}

function stamp(value, ceiling) {
  check(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value &&
    (!ceiling || value <= ceiling), 'INVALID_DATE');
}

function unique(set, id) {
  check(typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id) &&
    !has(Object.prototype, id) && id !== 'prototype' && !set.has(id), 'INVALID_STATE');
  set.add(id);
}

function checkProgress(value) {
  check(Number.isInteger(value) && value >= 0 && value <= 100, 'INVALID_PROGRESS');
}

function checkChoices(choices) {
  list(choices, limits.choices);
  for (const option of choices) canonical(option, limits.choice);
  check(new Set(choices.map(c => c.normalize().toLowerCase())).size === choices.length);
}

const stateKeys = ['schemaVersion', 'revision', 'updatedAt', 'company', 'locale', 'projects'];
const projectKeys = ['id', 'name', 'goal', 'template', 'paused', 'members', 'tasks', 'questions', 'messages', 'updatedAt'];
const memberKeys = ['id', 'name', 'role', 'color', 'voice', 'gender', 'personality', 'hat', 'status'];
const taskKeys = ['id', 'title', 'detail', 'ownerId', 'status', 'priority', 'due', 'progress', 'evidence', 'updatedAt'];
const messageKeys = ['id', 'authorId', 'text', 'kind', 'taskId', 'at'];
const questionKeys = ['id', 'text', 'choices', 'recommendation', 'answer', 'at', 'taskId'];

function validateProject(p, updatedAt, projects) {
  record(p, projectKeys);
  unique(projects, p.id);
  canonical(p.name, limits.projectName);
  canonical(p.goal, limits.goal, false, true);
  check(templates.includes(p.template) && typeof p.paused === 'boolean');
  stamp(p.updatedAt, updatedAt);
  for (const key of ['members', 'tasks', 'questions', 'messages']) list(p[key], limits[key]);

  const ids = new Set();
  const members = new Map();
  const taken = new Set();
  const tasks = new Set();
  for (const m of p.members) {
    record(m, memberKeys);
    unique(ids, m.id);
    check(m.id !== 'owner' && ['active', 'away', 'archived'].includes(m.status));
    canonical(m.name, limits.memberName);
    canonical(m.role, limits.role);
    canonical(m.personality, limits.personality, false, true);
    check(typeof m.color === 'string' && /^#[0-9a-f]{6}$/i.test(m.color) && hats.includes(m.hat));
    check(voiceMap.has(m.voice) && voiceMap.get(m.voice) === m.gender, 'INVALID_VOICE');
    if (m.status !== 'archived') {
      check(!taken.has(m.voice), 'VOICE_IN_USE');
      taken.add(m.voice);
    }
    members.set(m.id, m);
  }
  check(p.members[0]?.id === 'gm' && p.members[0].status === 'active', 'GM_PROTECTED');

  for (const task of p.tasks) {
    record(task, taskKeys);
    unique(ids, task.id);
    tasks.add(task.id);
    canonical(task.title, limits.title);
    canonical(task.detail, limits.detail, false, true);
    canonical(task.evidence, limits.evidence, false, true);
    check(priorities.includes(task.priority) && stages.includes(task.status));
    check(members.has(task.ownerId) &&
      (task.status === 'done' || members.get(task.ownerId).status !== 'archived'), 'MEMBER_NOT_FOUND');
    checkProgress(task.progress);
    if (task.status === 'done') check(task.progress === 100, 'INVALID_PROGRESS');
    if (['review', 'done'].includes(task.status)) check(task.evidence, 'EVIDENCE_REQUIRED');
    date(task.due);
    stamp(task.updatedAt, p.updatedAt);
  }
  for (const q of p.questions) {
    record(q, questionKeys);
    unique(ids, q.id);
    canonical(q.text, limits.text, true, true);
    canonical(q.recommendation, limits.recommendation, false, true);
    canonical(q.answer, limits.answer, false, true);
    checkChoices(q.choices);
    check(q.taskId === '' || tasks.has(q.taskId), 'TASK_NOT_FOUND');
    stamp(q.at, p.updatedAt);
  }
  for (const msg of p.messages) {
    record(msg, messageKeys);
    unique(ids, msg.id);
    canonical(msg.text, limits.text, true, true);
    check(kinds.includes(msg.kind));
    check(msg.authorId === 'owner' || members.has(msg.authorId), 'MEMBER_NOT_FOUND');
    check(msg.taskId === '' || tasks.has(msg.taskId), 'TASK_NOT_FOUND');
    stamp(msg.at, p.updatedAt);
  }
}

export function validate(state) {
  record(state, stateKeys);
  check(state.schemaVersion === 1 && Number.isSafeInteger(state.revision) && state.revision >= 0 &&
    locales.includes(state.locale), 'INVALID_STATE');
  canonical(state.company, limits.company);
  stamp(state.updatedAt);
  list(state.projects, limits.projects);
  check(state.projects.length, 'INVALID_STATE');
  const projects = new Set();
  for (const p of state.projects) validateProject(p, state.updatedAt, projects);
  return state;
}

// Commands never accept system-generated fields, timestamps or identifiers supplied for creation.
const commands = new Map(Object.entries({
  settings: ['company', 'locale'],
  'project.create': ['name', 'goal', 'template'],
  'project.update': ['name', 'goal', 'paused'],
  'member.add': ['name', 'role', 'color', 'voice', 'gender', 'personality', 'hat'],
  'member.update': memberKeys,
  'member.remove': ['id'],
  'task.add': ['title', 'ownerId', 'detail', 'priority', 'due'],
  'task.update': [...taskKeys.filter(k => k !== 'updatedAt'), 'note', 'actorId'],
  chat: ['text', 'authorId', 'taskId'],
  'question.ask': ['text', 'choices', 'recommendation', 'taskId'],
  'question.answer': ['id', 'answer'],
}));

function commandType(c) {
  const type = c && typeof c === 'object' && Object.getOwnPropertyDescriptor(c, 'type')?.value;
  const keys = commands.get(type);
  check(keys, 'INVALID_COMMAND');
  const base = ['settings', 'project.create'].includes(type) ? ['type'] : ['type', 'projectId'];
  record(c, [...base, ...keys], base, 'INVALID_COMMAND');
  if (type === 'settings' || type.endsWith('.update')) {
    check(keys.some(k => !['id', 'actorId'].includes(k) && has(c, k)), 'INVALID_COMMAND');
  }
  return type;
}

function message(p, authorId, kind, body, taskId = '') {
  // A full transcript rejects the whole operation. Never discard an old decision to make room.
  check(p.messages.length < limits.messages, 'LIMIT_REACHED');
  p.messages.push({ id: randomUUID(), authorId, kind, text: body, taskId, at: p.updatedAt });
}

function makeProject(locale, template, at, name, goal) {
  check(templates.includes(template));
  const plan = blueprint(template, locale);
  const members = plan.members.map((person, index) => ({
    id: index === 0 ? 'gm' : randomUUID(), ...person, gender: voiceMap.get(person.voice), status: 'active',
  }));
  const tasks = plan.tasks.map(({ who, ...work }) => ({
    id: randomUUID(), ...work, due: '', ownerId: members[who].id, updatedAt: at,
  }));
  const project = {
    id: randomUUID(), name: text(name === undefined ? plan.name : name, limits.projectName),
    goal: text(goal === undefined ? plan.goal : goal, limits.goal, false, true),
    template, paused: false, members, tasks, messages: [], updatedAt: at,
    questions: plan.questions.map(({ job, ...q }) => ({
      id: randomUUID(), ...q, taskId: tasks[job].id, at, answer: '',
    })),
  };
  for (const { who, kind, text, job } of plan.messages) {
    message(project, who === 'owner' ? who : members[who].id, kind, text, tasks[job]?.id);
  }
  return project;
}

export function seed(options = {}) {
  record(options, ['locale', 'template', 'name', 'company'], [], 'INVALID_INPUT', true);
  const { locale = 'en', template = 'studio', company = locale === 'ar' ? 'شركتي' : 'My company' } = options;
  check(locales.includes(locale) && templates.includes(template));
  const updatedAt = new Date().toISOString();
  return validate({
    schemaVersion: 1, revision: 0, updatedAt, company: text(company, limits.company), locale,
    projects: [makeProject(locale, template, updatedAt, options.name)],
  });
}

function activeMember(p, id) {
  const member = p.members.find(m => m.id === id && m.status !== 'archived');
  check(member, 'MEMBER_NOT_FOUND');
  return member;
}

function linkedTask(p, id) {
  const task = p.tasks.find(t => t.id === id);
  check(task, 'TASK_NOT_FOUND');
  return task;
}

function memberCommand(p, c) {
  const added = c.type === 'member.add';
  const member = added
    ? { id: randomUUID(), status: 'active', color: '#387E8B', hat: 'none', personality: '' }
    : activeMember(p, c.id);
  if (c.type === 'member.remove') {
    check(c.id !== 'gm', 'GM_PROTECTED');
    check(!p.tasks.some(t => t.ownerId === c.id && t.status !== 'done'), 'MEMBER_HAS_WORK');
    member.status = 'archived';
    return;
  }

  if (added || has(c, 'name')) member.name = text(c.name, limits.memberName);
  if (added || has(c, 'role')) member.role = text(c.role, limits.role);
  if (has(c, 'personality')) member.personality = text(c.personality, limits.personality, false, true);
  if (has(c, 'hat')) member.hat = c.hat;
  if (has(c, 'color')) member.color = c.color;
  if (has(c, 'status')) {
    check(['active', 'away'].includes(c.status));
    check(member.id !== 'gm' || c.status === 'active', 'GM_PROTECTED');
    member.status = c.status;
  }
  if (has(c, 'gender')) check(['FEMALE', 'MALE'].includes(c.gender), 'INVALID_VOICE');
  if (has(c, 'voice')) {
    check(voiceMap.has(c.voice) && (!has(c, 'gender') || voiceMap.get(c.voice) === c.gender), 'INVALID_VOICE');
    member.voice = c.voice;
  } else if (added || (has(c, 'gender') && c.gender !== member.gender)) {
    const used = new Set(p.members.filter(m => m.status !== 'archived' && m !== member).map(m => m.voice));
    const available = voicePresets.find(v => !used.has(v.voice) && (!c.gender || c.gender === v.gender));
    check(available, 'LIMIT_REACHED');
    member.voice = available.voice;
  }
  member.gender = voiceMap.get(member.voice);
  if (added) p.members.push(member);
}

const stageText = {
  todo: ['to do', 'لم تبدأ'], doing: ['in progress', 'قيد التنفيذ'], blocked: ['blocked', 'متوقفة'],
  review: ['awaiting review', 'بانتظار المراجعة'], done: ['approved', 'معتمدة'],
};

function taskCommand(p, c, ar) {
  const added = c.type === 'task.add';
  const actor = has(c, 'actorId') ? c.actorId : 'owner';
  if (actor !== 'owner') activeMember(p, actor);
  const task = added
    ? { id: randomUUID(), detail: '', due: '', evidence: '', status: 'todo', priority: 'normal', progress: 0 }
    : linkedTask(p, c.id);
  if (task.status === 'done' || c.status === 'done') check(actor === 'owner', 'OWNER_APPROVAL_REQUIRED');
  if (actor !== 'owner') {
    check(task.ownerId === actor, 'NOT_ASSIGNED');
    check(!['ownerId','title','detail','priority','due'].some(key => has(c, key)), 'OWNER_APPROVAL_REQUIRED');
  }
  const previousEvidence = task.evidence;
  const assigned = added || (has(c, 'ownerId') && task.ownerId !== c.ownerId);
  if (added || has(c, 'ownerId')) task.ownerId = activeMember(p, c.ownerId).id;
  if (added || has(c, 'title')) task.title = text(c.title, limits.title);
  if (has(c, 'detail')) task.detail = text(c.detail, limits.detail, false, true);
  if (has(c, 'evidence')) task.evidence = text(c.evidence, limits.evidence, false, true);
  if (has(c, 'priority')) task.priority = c.priority;
  if (has(c, 'due')) task.due = c.due;
  if (has(c, 'status')) {
    check(stages.includes(c.status));
    task.status = c.status;
  }
  if (has(c, 'progress')) {
    checkProgress(c.progress);
    task.progress = c.progress;
  }
  if (task.status === 'done') task.progress = 100;
  task.updatedAt = p.updatedAt;
  if (added) p.tasks.push(task);

  if (assigned) {
    const who = activeMember(p, task.ownerId);
    message(p, 'gm', 'assignment', ar
      ? 'أُسندت مهمة «' + task.title + '» إلى ' + who.name + '.'
      : 'Assigned “' + task.title + '” to ' + who.name + '.', task.id);
  }
  if (added) return;
  const note = has(c, 'note') ? text(c.note, limits.note, true, true) : '';
  if (note) message(p, actor, 'report', note, task.id);
  if (has(c, 'status') || has(c, 'progress') || has(c, 'evidence')) {
    const status = stageText[task.status][ar ? 1 : 0];
    let body = ar ? 'مهمة «' + task.title + '» ' + status + ' (' + task.progress + '%).'
      : '“' + task.title + '” is ' + status + ' (' + task.progress + '%).';
    // Record each submitted version under its author before later edits can replace it.
    if (task.evidence && task.evidence !== previousEvidence && task.evidence !== note) {
      const full = body + (ar ? '\nالدليل\n' : '\nEvidence\n') + task.evidence;
      if (full.length <= limits.text) body = full;
      else {
        message(p, actor, 'report', body, task.id);
        body = task.evidence;
      }
    }
    message(p, actor, 'report', body, task.id);
  }
}

function words(value) {
  return value.normalize('NFKC').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function reply(p, asked, task, ar) {
  if (p.paused) return ar ? 'المشروع متوقف مؤقتًا. يمكنك مناقشة القرارات أو استئناف العمل من إعدادات المشروع.'
    : 'This project is paused. You can still discuss decisions or resume it in project settings.';
  const pending = p.questions.filter(q => !q.answer);
  if (!task) {
    const phrase = ' ' + words(asked) + ' ';
    const matches = p.tasks.filter(t => {
      const title = words(t.title);
      return title && phrase.includes(' ' + title + ' ');
    });
    if (matches.length > 1) return ar ? 'ينطبق الاسم على أكثر من مهمة. اربط رسالتك بالمهمة المقصودة.'
      : 'That matches more than one task. Link your message to the task you mean.';
    task = matches[0];
  }
  if (!task && /decision|question|answer|قرار|سؤال|[أا]سئلة|[إا]جابة/iu.test(asked)) {
    if (pending.length) return ar ? 'عدد الأسئلة بانتظار قرارك ' + pending.length + '. راجعها في قسم القرارات.'
      : 'You have ' + pending.length + (pending.length === 1 ? ' open question.' : ' open questions.');
    return ar ? 'ما من أسئلة معلّقة حاليًا.' : 'There are no open questions.';
  }
  const current = task || p.tasks.find(t => t.status === 'blocked') ||
    p.tasks.find(t => t.status === 'review') || p.tasks.find(t => t.status === 'doing') ||
    p.tasks.find(t => t.status === 'todo');
  if (!current) {
    if (p.tasks.length) return ar ? 'كل مهام المشروع معتمدة. يمكنك مراجعة الأدلة في المهام المكتملة.'
      : 'All tasks have owner approval. You can review the evidence in completed tasks.';
    return ar ? 'لا توجد مهام بعد. حوّل الرسالة إلى مهمة واختر من يتولّاها.'
      : 'There are no tasks yet. Turn a message into a task and choose who owns it.';
  }
  const name = p.members.find(m => m.id === current.ownerId).name;
  const status = stageText[current.status][ar ? 1 : 0];
  const next = pending.some(q => q.taskId === current.id)
    ? (ar ? ' يوجد سؤال بانتظار قرارك.' : ' A linked question needs your decision.')
    : current.status === 'review' ? (ar ? ' راجع الدليل قبل الاعتماد.' : ' Check the evidence before approval.') : '';
  return (ar ? 'مهمة «' + current.title + '» مع ' + name + '، وحالتها ' + status + ' (' + current.progress + '%).'
    : '“' + current.title + '” is ' + status + ' (' + current.progress + '%), with ' + name + '.') + next;
}

function discussion(p, c, ar) {
  if (c.type === 'question.answer') {
    const q = p.questions.find(item => item.id === c.id);
    check(q, 'QUESTION_NOT_FOUND');
    check(!q.answer, 'QUESTION_ANSWERED');
    q.answer = text(c.answer, limits.answer, true, true);
    message(p, 'owner', 'reply', q.answer, q.taskId);
    return;
  }
  const tid = has(c, 'taskId') ? c.taskId : '';
  const task = tid === '' ? null : linkedTask(p, tid);
  const body = text(c.text, limits.text, true, true);
  if (c.type === 'question.ask') {
    list(c.choices, limits.choices);
    const choices = c.choices.map(choice => text(choice, limits.choice));
    const recommendation = has(c, 'recommendation') ? text(c.recommendation, limits.recommendation, false, true) : '';
    p.questions.push({ id: randomUUID(), text: body, choices, recommendation, answer: '', at: p.updatedAt, taskId: tid });
    message(p, 'gm', 'question', body, tid);
    return;
  }
  const author = has(c, 'authorId') ? c.authorId : 'owner';
  if (author !== 'owner') activeMember(p, author);
  message(p, author, 'message', body, tid);
  if (author === 'owner') message(p, 'gm', 'reply', reply(p, body, task, ar), tid);
}

export function reduce(state, command) {
  validate(state);
  const type = commandType(command);
  const next = structuredClone(state);
  check(next.revision < Number.MAX_SAFE_INTEGER, 'LIMIT_REACHED');
  next.revision++;
  next.updatedAt = new Date(Math.max(Date.now(), Date.parse(state.updatedAt) + 1)).toISOString();

  if (type === 'settings') {
    if (has(command, 'company')) next.company = text(command.company, limits.company);
    if (has(command, 'locale')) {
      check(locales.includes(command.locale));
      next.locale = command.locale;
    }
  } else if (type === 'project.create') {
    check(has(command, 'name'), 'INVALID_TEXT');
    const template = has(command, 'template') ? command.template : 'blank';
    next.projects.push(makeProject(next.locale, template, next.updatedAt, command.name, command.goal));
  } else {
    const p = next.projects.find(project => project.id === command.projectId);
    check(p, 'PROJECT_NOT_FOUND');
    p.updatedAt = next.updatedAt;
    if (type === 'project.update') {
      if (has(command, 'name')) p.name = text(command.name, limits.projectName);
      if (has(command, 'goal')) p.goal = text(command.goal, limits.goal, false, true);
      if (has(command, 'paused')) p.paused = command.paused;
    } else if (type.startsWith('task.') || type.startsWith('member.')) {
      check(!p.paused, 'PROJECT_PAUSED');
      if (type.startsWith('member.')) memberCommand(p, command);
      else taskCommand(p, command, next.locale === 'ar');
    } else {
      discussion(p, command, next.locale === 'ar');
    }
  }
  return validate(next);
}
