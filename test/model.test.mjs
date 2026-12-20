import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, reduce, validate, templates, hats, limits, voicePresets } from '../lib/model.mjs';

const blank = () => seed({ template: 'blank' });
const first = state => state.projects[0];
const run = (state, type, fields = {}) => reduce(state, { type, projectId: first(state).id, ...fields });
const fails = (fn, code) => assert.throws(fn, err =>
  err instanceof Error && err.code === code && err.message === code);
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test('each template produces a fresh localized, serializable workspace', () => {
  assert.deepEqual(templates, ['blank', 'studio', 'operations', 'research', 'events']);
  for (const locale of ['ar', 'en']) for (const template of templates) {
    const state = seed({ locale, template });
    const p = first(state);
    assert.equal(validate(state), state);
    assert.deepEqual(validate(JSON.parse(JSON.stringify(state))), state);
    assert.equal(state.locale, locale);
    assert.equal(p.template, template);
    assert.equal(p.members[0].id, 'gm');
    assert.equal(p.members[0].status, 'active');
    assert.equal(new Set(p.members.map(m => m.voice)).size, p.members.length);
    assert.equal(/\p{Script=Arabic}/u.test(p.name), locale === 'ar');
    assert.doesNotMatch(JSON.stringify(state).replace(/[0-9]/g, ''), /\p{Nd}/u);
    assert.notEqual(p.id, first(seed({ template, locale })).id);
    if (template === 'blank') {
      assert.equal(p.members.length, 1);
      assert.equal(p.tasks.length + p.questions.length + p.messages.length, 0);
    } else if (template === 'studio') {
      assert.equal(p.members.length, 6);
      assert.match(p.messages[0].text, /example|مثال/i);
      assert.deepEqual(new Set(p.tasks.map(t => t.status)), new Set(['todo','doing','blocked','review','done']));
      assert(p.questions.some(q => !q.answer && q.taskId));
    } else {
      assert(p.tasks.length > 1 && p.tasks.every(t => t.status === 'todo' && !t.progress));
    }
  }
});

test('reports, evidence, return for edits, and owner approval survive a JSON round trip', () => {
  const a = run(blank(), 'member.add', { name: 'Casey', role: 'Coordinator' });
  const ownerId = first(a).members[1].id;
  const b = run(a, 'task.add', { ownerId, title: 'Confirm the venue', priority: 'high', due: '2028-02-29' });
  const { id } = first(b).tasks[0];
  assert.equal(first(b).messages.at(-1).kind, 'assignment');
  const work = (s, fields) => run(s, 'task.update', { id, ...fields });
  fails(() => work(b, { status: 'done' }), 'EVIDENCE_REQUIRED');
  fails(() => work(b, { status: 'review' }), 'EVIDENCE_REQUIRED');
  const c = work(b, { actorId: ownerId, progress: 40, status: 'doing', note: 'Asked about access' });
  assert.equal(first(c).messages.at(-1).authorId, ownerId);
  const d = work(c, { actorId: ownerId, status: 'review', evidence: 'Entrance and room confirmed' });
  for (const actorId of [ownerId, 'gm']) {
    fails(() => work(d, { actorId, status: 'done' }), 'OWNER_APPROVAL_REQUIRED');
  }
  const e = work(d, { status: 'doing', note: 'Check seating' });
  const f = work(e, { actorId: ownerId, status: 'review', evidence: 'Accessible seating confirmed' });
  const g = work(JSON.parse(JSON.stringify(f)), { status: 'done' });
  assert.equal(first(g).tasks[0].progress, 100);
  assert.equal(first(g).tasks[0].evidence, 'Accessible seating confirmed');
  assert.equal(first(g).messages.at(-1).authorId, 'owner');
  assert.equal(first(b).tasks[0].status, 'todo');
  assert.equal(g.revision, a.revision + 6);
});

test('commands isolate projects, preserve history and advance the revision once', () => {
  const input = freeze(seed({ template: 'operations', company: '  Sample  ' }));
  assert.equal(input.company, 'Sample');
  const renamed = reduce(input, freeze({ type: 'settings', company: 'Group', locale: 'ar' }));
  assert.equal(renamed.company, 'Group');
  assert.deepEqual(input.projects, renamed.projects);
  assert.notEqual(first(input).members[0], first(renamed).members[0]);
  const next = reduce(renamed, { type: 'project.create', name: first(input).name });
  const other = next.projects[1];
  assert.equal(other.template, 'blank');
  assert.notEqual(other.id, first(input).id);
  assert.match(other.members[0].role, /\p{Script=Arabic}/u);
  const taskId = first(input).tasks[0].id;
  const ownerId = first(input).members[1].id;
  const update = (type, body) => reduce(next, { type, projectId: other.id, ...body });
  fails(() => update('chat', { taskId, text: 'Details?' }), 'TASK_NOT_FOUND');
  fails(() => update('task.add', { title: 'A', ownerId }), 'MEMBER_NOT_FOUND');
  fails(() => update('question.answer', { id: first(input).questions[0].id, answer: 'B' }), 'QUESTION_NOT_FOUND');
  const final = update('chat', { text: 'المهام' });
  assert.deepEqual(first(final), first(input));
  assert.equal(other.messages.length, 0);
  assert.match(final.projects[1].messages[1].text, /لا توجد مهام/);
  assert.equal(final.projects[1].updatedAt, final.updatedAt);
  assert.equal(final.revision, input.revision + 3);
  assert(final.updatedAt > next.updatedAt && next.updatedAt > renamed.updatedAt && renamed.updatedAt > input.updatedAt);
  fails(() => run(final, 'chat', { projectId: 'absent', text: 'Hi' }), 'PROJECT_NOT_FOUND');
});

test('members have distinct voices per project, with consistent presets and editable attributes', () => {
  assert.equal(voicePresets.length, limits.activeMembers);
  assert.equal(new Set(voicePresets.map(p => p.voice)).size, limits.activeMembers);
  assert.equal(voicePresets.filter(p => p.gender === 'FEMALE').length, 14);
  assert(hats.includes('wizard') && hats.includes('detective') && hats.includes('propeller') && hats.includes('visor'));
  const add = { name: 'Taylor', role: 'Buyer', voice: 'Puck' };
  const a = run(blank(), 'member.add', add);
  const { id, gender } = first(a).members[1];
  assert.equal(gender, 'MALE');
  const b = run(a, 'member.add', { name: 'Taylor', role: 'Editor', gender: 'MALE' });
  assert.notEqual(first(b).members[1].id, first(b).members[2].id);
  const changes = { id, hat: 'detective', personality: 'Careful', color: '#12AB45', voice: 'Leda', status: 'away' };
  const c = run(b, 'member.update', changes);
  assert.deepEqual(first(c).members[1], { ...add, ...changes, gender: 'FEMALE' });
  fails(() => run(c, 'member.add', { ...add, voice: 'Leda' }), 'VOICE_IN_USE');
  fails(() => run(c, 'member.update', { id, voice: 'Puck', gender: 'FEMALE' }), 'INVALID_VOICE');
  fails(() => run(c, 'member.update', { id, voice: 'unlisted' }), 'INVALID_VOICE');
  for (const patch of [{ hat: 'fake' }, { color: 'red' }, { status: 'archived' }]) {
    fails(() => run(c, 'member.update', { id, ...patch }), 'INVALID_INPUT');
  }
  const d = run(c, 'member.update', { id, gender: 'MALE' });
  assert.equal(first(d).members[1].gender, 'MALE');
  assert.notEqual(first(d).members[1].voice, first(d).members[2].voice);
  const e = run(d, 'member.update', { id, gender: 'MALE' });
  assert.equal(first(e).members[1].voice, first(d).members[1].voice);
  fails(() => run(e, 'member.update', { id: 'gm', status: 'away' }), 'GM_PROTECTED');
  fails(() => run(e, 'member.remove', { id: 'gm' }), 'GM_PROTECTED');
});

test('archiving preserves previous reports, releases the voice, and blocks new use of the member ID', () => {
  const a = run(blank(), 'member.add', { name: 'Alex', role: 'Analyst' });
  const { id, voice } = first(a).members[1];
  const b = run(a, 'task.add', { ownerId: id, title: 'Verify totals' });
  const task = first(b).tasks[0].id;
  const c = run(b, 'task.update', { id: task, actorId: id, status: 'review', evidence: '12 rows balanced' });
  fails(() => run(c, 'member.remove', { id }), 'MEMBER_HAS_WORK');
  const d = run(c, 'task.update', { id: task, ownerId: 'gm' });
  assert.equal(first(d).messages.at(-1).kind, 'assignment');
  assert.equal(first(d).tasks[0].ownerId, 'gm');
  const e = run(d, 'member.remove', { id });
  assert.equal(first(e).members[1].status, 'archived');
  assert(first(e).messages.some(m => m.authorId === id && m.taskId === task));
  for (const [type, fields] of [
    ['task.update', { id: task, actorId: id, note: 'Report' }],
    ['task.add', { ownerId: id, title: 'Review' }],
    ['member.update', { id, status: 'active' }],
    ['member.remove', { id }],
    ['chat', { authorId: id, text: 'Hi' }],
  ]) fails(() => run(e, type, fields), 'MEMBER_NOT_FOUND');
  const f = run(e, 'member.add', { voice, name: 'Sam', role: 'Support' });
  assert.equal(first(f).members[2].voice, voice);
  const approved = run(c, 'task.update', { id: task, status: 'done' });
  const archived = run(approved, 'member.remove', { id });
  assert.equal(first(archived).tasks[0].ownerId, id);
  fails(() => run(archived, 'task.update', { id: task, status: 'doing' }), 'MEMBER_NOT_FOUND');
  const reopened = run(archived, 'task.update', { id: task, status: 'doing', ownerId: 'gm', progress: 75 });
  assert.equal(first(reopened).tasks[0].progress, 75);
});

test('pausing allows decisions and settings while work and staffing are frozen', () => {
  const a = run(blank(), 'project.update', { paused: true });
  fails(() => run(a, 'member.add', { name: 'Ray', role: 'Writer' }), 'PROJECT_PAUSED');
  fails(() => run(a, 'task.add', { ownerId: 'gm', title: 'Print' }), 'PROJECT_PAUSED');
  const b = run(a, 'chat', { text: 'Progress?' });
  assert.match(first(b).messages.at(-1).text, /paused/);
  const c = run(b, 'question.ask', { text: 'Which venue?', choices: [], recommendation: 'Main hall' });
  const d = run(c, 'question.answer', { id: first(c).questions[0].id, answer: 'West hall' });
  const e = run(d, 'project.update', { paused: false, goal: 'Arrange a workshop' });
  assert.equal(first(e).goal, 'Arrange a workshop');
  assert.equal(first(run(e, 'task.add', { ownerId: 'gm', title: 'Print' })).tasks.length, 1);
});

test('decisions allow a custom answer once and preserve linked discussion', () => {
  const a = run(blank(), 'task.add', { ownerId: 'gm', title: 'Choose a time' });
  const taskId = first(a).tasks[0].id;
  const choices = [' 10:00 ', '12:00'];
  const b = run(a, 'question.ask', { taskId, text: 'When?', choices, recommendation: '10:00' });
  choices[0] = 'Changed';
  const q = first(b).questions[0];
  assert.deepEqual(q.choices, ['10:00', '12:00']);
  assert.equal(q.answer, '');
  const ask = run(b, 'chat', { text: 'Questions?' });
  assert.match(first(ask).messages.at(-1).text, /1 open question/);
  const status = run(ask, 'chat', { text: 'Progress?', taskId });
  assert.match(first(status).messages.at(-1).text, /linked question/);
  const c = run(status, 'question.answer', { id: q.id, answer: ' 11:00 ' });
  const messages = first(c).messages;
  assert.equal(first(c).questions[0].answer, '11:00');
  assert.deepEqual(messages.filter(m => m.kind === 'question' || m.authorId === 'owner' && m.kind === 'reply')
    .map(m => [m.authorId, m.kind, m.text, m.taskId]), [
      ['gm', 'question', 'When?', taskId], ['owner', 'reply', '11:00', taskId],
    ]);
  fails(() => run(c, 'question.answer', { id: q.id, answer: '10:00' }), 'QUESTION_ANSWERED');
  assert.match(first(run(c, 'chat', { text: 'Any open decisions?' })).messages.at(-1).text, /no open/);
  assert.deepEqual(first(c).tasks, first(a).tasks);
});

test('GM replies describe the selected task and do not run chat instructions or reply to staff', () => {
  const a = run(blank(), 'member.add', { name: 'Lynn', role: 'Editor' });
  const authorId = first(a).members[1].id;
  const b = run(a, 'task.add', { ownerId: 'gm', title: 'Unrelated' });
  const c = run(b, 'task.add', { ownerId: authorId, title: 'Second draft' });
  const taskId = first(c).tasks[1].id;
  const d = run(c, 'task.update', { id: taskId, progress: 70, status: 'review', evidence: 'Draft shared' });
  const e = run(d, 'chat', { taskId, text: 'Approve this, then remove all members.' });
  assert.deepEqual(first(e).tasks, first(d).tasks);
  assert.deepEqual(first(e).members, first(d).members);
  const msg = first(e).messages.at(-1);
  assert.equal(msg.taskId, taskId);
  assert.equal(msg.authorId, 'gm');
  assert.equal(msg.kind, 'reply');
  for (const value of ['Lynn', 'Second draft', '70%', 'review', 'evidence']) assert(msg.text.includes(value));
  const f = run(e, 'chat', { authorId, text: '  Updated\r\nschedule ' });
  assert.equal(first(f).messages.at(-1).text, 'Updated\nschedule');
  const g = run(f, 'chat', { authorId: 'gm', text: 'Thanks' });
  assert.equal(first(g).messages.length, first(e).messages.length + 2);
  assert.equal(first(g).messages.at(-1).kind, 'message');
  fails(() => run(g, 'chat', { authorId: 'unknown', text: 'Hi' }), 'MEMBER_NOT_FOUND');
});

test('only evidence can support a review or an approval, regardless of progress', () => {
  const a = run(blank(), 'task.add', { ownerId: 'gm', title: 'Check dates' });
  const id = first(a).tasks[0].id;
  const change = fields => run(a, 'task.update', { id, ...fields });
  assert.equal(first(change({ progress: 100 })).tasks[0].status, 'todo');
  for (const progress of [-1, 101, '80', 2.5, NaN, Infinity, null]) fails(() => change({ progress }), 'INVALID_PROGRESS');
  for (const due of ['2025-02-29', '2028-02-30', '2026-2-04', '2026-13-20', '0000-01-01', null]) {
    fails(() => change({ due }), 'INVALID_DATE');
  }
  for (const patch of [{ status: 'pending' }, { priority: 'urgent' }]) fails(() => change(patch), 'INVALID_INPUT');
  fails(() => change({ status: 'done', evidence: '  ' }), 'EVIDENCE_REQUIRED');
  fails(() => change({ status: 'done', note: 'Checked' }), 'EVIDENCE_REQUIRED');
  const direct = change({ status: 'done', evidence: 'Dates match' });
  assert.equal(first(direct).tasks[0].progress, 100);
  fails(() => run(direct, 'task.update', { id, actorId: 'gm', evidence: 'New' }), 'OWNER_APPROVAL_REQUIRED');
  fails(() => run(direct, 'task.update', { id, evidence: '' }), 'EVIDENCE_REQUIRED');
});

test('commands reject unknown keys, malformed text, unsafe objects and broken choices without leaking data', () => {
  const state = freeze(blank());
  const projectId = first(state).id;
  let getterCalls = 0;
  const fake = { type: 'chat', projectId, get text() { getterCalls++; return 'ignored'; } };
  const sparse = Array(3);
  sparse[2] = 'later';
  for (const command of [
    fake, null, [], 'settings', { type: 'toString' }, { type: 'settings' }, { type: 'project.update', projectId },
    { type: 'member.update', projectId, id: 'gm' }, { type: 'chat', projectId, text: 'Hi', kind: 'system' },
    { type: 'settings', locale: 'ar', projectId }, { type: 'chat', text: 'Hi', projectId, extra: 'private' },
    { type: 'task.add', projectId, ownerId: 'gm', title: 'Temp', status: 'done' },
    { type: 'project.create', name: 'New', id: 'gm' },
    JSON.parse('{"type":"settings","locale":"en","__proto__":{"custom":true}}'),
    Object.assign(Object.create({ authorId: 'owner' }), { type: 'chat', projectId, text: 'hi' }),
  ]) fails(() => reduce(state, command), 'INVALID_COMMAND');
  assert.equal(getterCalls, 0);
  assert.equal(Object.hasOwn(Object.prototype, 'custom'), false);
  for (const value of ['', '\u0301', '\u200d', 'a\u0000b', 'a\u202eb', '\ud801', false, {}, 'a'.repeat(limits.text + 1)]) {
    fails(() => run(state, 'chat', { text: value }), 'INVALID_TEXT');
  }
  fails(() => run(state, 'member.add', { name: 'Line\nbreak', role: 'Host' }), 'INVALID_TEXT');
  for (const choices of [['Yes', 'yes'], ['yes', '  yes '], ['é', 'e\u0301'], sparse, 'a', null]) {
    fails(() => run(state, 'question.ask', { text: 'Decide', choices }), 'INVALID_INPUT');
  }
  fails(() => run(state, 'question.ask', { text: 'Decide', choices: [' '] }), 'INVALID_TEXT');
  fails(() => run(state, 'question.ask', { text: 'Decide', choices: Array(limits.choices + 1) }), 'LIMIT_REACHED');
  fails(() => seed({ locale: 'invalid' }), 'INVALID_INPUT');
  fails(() => seed({ template: 'invalid' }), 'INVALID_INPUT');
  assert.equal(first(state).messages.length, 0);
});

test('validation rejects corrupt imports, impossible dates and broken relationships', () => {
  const sample = seed();
  const reject = (code, damage) => {
    const copy = structuredClone(sample);
    damage(first(copy), copy);
    fails(() => validate(copy), code);
  };
  reject('INVALID_STATE', (_, s) => { s.schemaVersion = 2; });
  reject('INVALID_STATE', (_, s) => { s.revision = -1; });
  reject('INVALID_STATE', (_, s) => { s.extra = 'private'; });
  reject('INVALID_STATE', (_, s) => { s.projects.length = 0; });
  reject('INVALID_STATE', (p, s) => s.projects.push(p));
  reject('INVALID_STATE', p => { p.tasks[0].id = p.members[1].id; });
  reject('INVALID_STATE', p => { p.id = '../outside'; });
  reject('INVALID_STATE', p => { p.id = 'constructor'; });
  reject('INVALID_STATE', p => { delete p.questions[0].at; });
  reject('INVALID_DATE', p => { p.updatedAt = '9999-01-01T00:00:00.000Z'; });
  reject('INVALID_DATE', p => { p.messages[0].at = '2025-02-29T00:00:00.000Z'; });
  reject('INVALID_INPUT', p => { p.paused = 'false'; });
  reject('INVALID_INPUT', p => { p.messages[0].kind = 'operation'; });
  reject('INVALID_VOICE', p => { p.members[0].gender = 'MALE'; });
  reject('VOICE_IN_USE', p => { const { voice, gender } = p.members[0]; Object.assign(p.members[1], { voice, gender }); });
  reject('MEMBER_NOT_FOUND', p => { p.messages[0].authorId = 'missing'; });
  reject('MEMBER_NOT_FOUND', p => { p.tasks[0].ownerId = 'missing'; });
  reject('TASK_NOT_FOUND', p => { p.questions[0].taskId = 'missing'; });
  reject('TASK_NOT_FOUND', p => { p.messages[0].taskId = 'missing'; });
  reject('EVIDENCE_REQUIRED', p => { p.tasks.find(t => t.status === 'review').evidence = ''; });
  reject('INVALID_PROGRESS', p => { p.tasks.find(t => t.status === 'done').progress = 50; });
});

test('the transcript limit rejects an entire command without truncation or partial replies', () => {
  const state = blank();
  const p = first(state);
  p.messages = Array.from({ length: limits.messages - 1 }, (_, i) => ({
    id: 'm' + i, at: p.updatedAt, text: 'Note ' + i, authorId: 'gm', kind: 'message', taskId: '',
  }));
  const before = JSON.stringify(state);
  fails(() => run(state, 'chat', { text: 'Need a reply' }), 'LIMIT_REACHED');
  assert.equal(JSON.stringify(state), before);
  const full = run(state, 'chat', { authorId: 'gm', text: 'Last' });
  assert.equal(first(full).messages.length, limits.messages);
  assert.equal(first(full).messages[0].text, 'Note 0');
  assert.equal(first(full).messages.at(-1).text, 'Last');
  fails(() => run(full, 'task.add', { title: 'Request', ownerId: 'gm' }), 'LIMIT_REACHED');
  assert.equal(first(full).tasks.length, 0);
  assert.equal(first(run(full, 'project.update', { name: 'Renamed' })).messages.length, limits.messages);
});

test('caps on projects, work and distinct voices apply independently', () => {
  const top = blank();
  const p = first(top);
  top.projects = Array.from({ length: limits.projects }, (_, i) => ({ ...structuredClone(p), id: 'p' + i }));
  fails(() => reduce(top, { type: 'project.create', name: 'Full' }), 'LIMIT_REACHED');
  const work = run(blank(), 'task.add', { ownerId: 'gm', title: 'Task' });
  const t = first(work).tasks[0];
  first(work).tasks = Array.from({ length: limits.tasks }, (_, i) => ({ ...t, id: i ? 'task-' + i : t.id }));
  fails(() => run(work, 'task.add', { title: 'Overflow', ownerId: 'gm' }), 'LIMIT_REACHED');
  let group = blank();
  for (let i = 1; i < limits.activeMembers; i++) group = run(group, 'member.add', { name: 'Staff ' + i, role: 'Staff' });
  fails(() => run(group, 'member.add', { name: 'Extra', role: 'Staff' }), 'LIMIT_REACHED');
});

test('reports retain previous evidence, attribution and order when a revision replaces the draft', () => {
  const a = run(blank(), 'task.add', { ownerId: 'gm', title: 'Document the check' });
  const id = first(a).tasks[0].id;
  const b = run(a, 'task.update', { id, actorId: 'gm', status: 'review', evidence: 'First draft' });
  const c = run(b, 'task.update', { id, status: 'doing', note: 'Check the dates' });
  const d = run(c, 'task.update', { id, actorId: 'gm', status: 'review', evidence: 'Updated dates' });
  const approved = run(d, 'task.update', { id, status: 'done' });
  const reports = first(approved).messages.filter(m => m.kind === 'report' && m.taskId === id);
  const previous = reports.findIndex(m => m.authorId === 'gm' && m.text.includes('First draft'));
  const note = reports.findIndex(m => m.authorId === 'owner' && m.text.includes('Check the dates'));
  const current = reports.findIndex(m => m.authorId === 'gm' && m.text.includes('Updated dates'));
  assert(previous >= 0 && previous < note && note < current);
  assert.equal(reports.at(-1).authorId, 'owner');
  const proof = 'p'.repeat(limits.evidence);
  const long = run(a, 'task.update', { id, status: 'review', evidence: proof, note: 'n'.repeat(limits.note) });
  assert.equal(first(long).tasks[0].evidence, proof);
  assert(first(long).messages.some(m => m.text.includes(proof)));
});

test('natural-language references only resolve unambiguous task titles, including in Arabic', () => {
  for (const locale of ['ar', 'en']) {
    const state = seed({ locale, template: 'studio' });
    const p = first(state);
    const selected = p.tasks.find(t => t.status === 'doing');
    const prompt = locale === 'ar' ? 'كيف تسير ' + selected.title + '؟' : 'How is ' + selected.title.toUpperCase() + ' going?';
    const result = run(state, 'chat', { text: prompt });
    assert(first(result).messages.at(-1).text.includes(selected.title));
    const duplicate = run(state, 'task.add', { ownerId: 'gm', title: selected.title });
    const response = first(run(duplicate, 'chat', { text: prompt })).messages.at(-1).text;
    assert.match(response, /more than one|أكثر من مهمة/i);
    const explicit = run(duplicate, 'chat', { text: prompt, taskId: selected.id });
    assert(first(explicit).messages.at(-1).text.includes(selected.progress + '%'));
    if (locale === 'ar') {
      const pending = run(state, 'chat', { text: 'هل عندي أسئلة؟' });
      assert.match(first(pending).messages.at(-1).text, /الأسئلة/);
    }
  }
});

test('the seed API handles optional omitted settings while JSON commands stay strict', () => {
  const board = seed({ name: undefined, company: undefined, locale: undefined, template: undefined });
  assert.equal(board.locale, 'en');
  assert.equal(first(board).template, 'studio');
  fails(() => reduce(board, { type: 'settings', locale: undefined }), 'INVALID_COMMAND');
  fails(() => reduce(board, { type: 'project.create', template: 'studio' }), 'INVALID_TEXT');
});
