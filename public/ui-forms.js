import { $, t, display, element, icon, button, setText } from './ui-text.js';

export const stages = ['todo','doing','blocked','review','done'];
const activeMembers = p => p.members.filter(m => m.status !== 'archived');
const openTasks = (p, id) => p.tasks.filter(task => task.ownerId === id && task.status !== 'done');
const enumOptions = values => values.map(key => [key, t(key)]);
const dateIsValid = value => /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;

// Editors live outside the lists. Never recreate a form in response to a state
// event, and never write a stale task over a changed one.
export function createEditors({context, post, switchProject, notify, onTask, attachMic}) {
  const dialog = $('editor'), form = $('edit-form'), fields = $('fields'), actions = $('actions');
  let draft, cleanupMic;
  const read = name => draft.inputs[name].value.trim();
  const append = (...nodes) => fields.append(...nodes);
  const group = (...nodes) => {
    const pair = element('div', 'field-pair');
    pair.append(...nodes);
    return pair;
  };
  function report(key = '') {
    setText($('form-status'), key ? t(key) : '');
    $('form-status').hidden = !key;
  }
  function invalid(name, reason = 'invalid') {
    const control = draft.inputs[name];
    control.setAttribute('aria-invalid','true');
    control.focus();
    report(reason);
  }
  function field(name, label, value = '', opts = {}) {
    const holder = element('label', 'field');
    const caption = element('span', '', t(label));
    caption.dataset.t = label;
    const control = element(opts.options ? 'select' : opts.rows ? 'textarea' : 'input');
    if (opts.options) {
      for (const [key, title] of opts.options) control.add(new Option(display(title), key));
    } else {
      if (opts.rows) control.rows = opts.rows;
      else control.type = opts.type || 'text';
      control.maxLength = opts.max || context().limits?.[name] || 4000;
      control.dir = opts.dir || 'auto';
      if (opts.placeholder) control.placeholder = opts.placeholder;
      control.autocomplete = 'off';
    }
    control.name = name;
    control.id = 'field-' + name;
    control.required = !!opts.required;
    control.value = opts.options ? value : display(value);
    control.addEventListener('input', () => control.removeAttribute('aria-invalid'));
    draft.inputs[name] = control;
    draft.initial[name] = control.value;
    holder.append(caption,control);
    return holder;
  }
  function changes(names) {
    const changed = {};
    for (const name of names) {
      if (draft.initial[name] !== read(name)) changed[name] = read(name);
    }
    return changed;
  }
  function hint(key, name = 'hint') {
    const item = element('p',name,t(key));
    item.dataset.t = key;
    return item;
  }
  function clear() {
    cleanupMic?.();
    cleanupMic = undefined;
    draft = undefined;
  }
  function close() {
    if (draft?.saving) return;
    clear();
    dialog.close();
  }
  function begin(title, submitLabel, action, watch) {
    clear();
    draft = {
      inputs:{}, initial:{}, action, watch, original:watch && JSON.stringify(watch(context())),
      projectId:context().project.id,
    };
    fields.replaceChildren();
    actions.replaceChildren();
    fields.scrollTop = 0;
    report();
    $('editor-title').dataset.t = title;
    setText($('editor-title'),t(title));
    $('close').disabled = false;
    if (submitLabel) {
      const submit = button(submitLabel, 'primary');
      submit.type = 'submit';
      draft.submit = submit;
      actions.append(submit);
    }
  }
  function show(focus) {
    if (!dialog.open) dialog.showModal();
    fields.scrollTop = 0;
    (draft.inputs[focus] || fields.querySelector('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)') || $('close')).focus({preventScroll:true});
  }
  function refresh() {
    if (!draft || draft.saving) return;
    const current = context();
    const stale = draft.projectId !== current.project.id ||
      (draft.watch && draft.original !== JSON.stringify(draft.watch(current)));
    if (stale) {
      report('changed');
      draft.stale = true;
      if (draft.submit) draft.submit.disabled = true;
    }
  }
  async function save(command, after) {
    const editing = draft;
    if (!editing || editing.saving || editing.stale) return;
    if (!['settings','project.create'].includes(command.type)) command.projectId = editing.projectId;
    editing.saving = true;
    const controls = [...form.elements].filter(node => !node.disabled);
    for (const node of controls) node.disabled = true;
    report('saving');
    const result = await post(command);
    if (draft !== editing) return;
    editing.saving = false;
    for (const node of controls) node.disabled = false;
    if (!result.ok) {
      report(result.reason);
      refresh();
      return;
    }
    close();
    after?.(result.state);
    notify(t('saved'));
  }
  $('close').addEventListener('click', close);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => { if (!dialog.open) clear(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!draft?.action || draft.saving || draft.stale) return;
    for (const [name, input] of Object.entries(draft.inputs)) {
      if (input.required && !input.disabled && !read(name)) return invalid(name);
    }
    draft.action();
  });

  function projects() {
    const {state,project} = context();
    begin('projectList','',null);
    for (const item of state.projects) {
      const active = item.id === project.id;
      const row = element('button','picker-row');
      row.type = 'button';
      row.setAttribute('aria-current',String(active));
      row.append(icon(active ? 'check' : 'studio'));
      const copy = element('span','row-copy');
      copy.append(element('bdi','row-title',item.name));
      const label = [active && t('current'),item.template === 'studio' && t('example'),item.paused && t('paused')].filter(Boolean);
      if (label.length) copy.append(element('span','subtle',label.join(' / ')));
      row.append(copy);
      row.addEventListener('click', () => { close(); switchProject(item.id); });
      append(row);
    }
    actions.append(button('editProject','secondary', () => projectForm(false),'edit'),
      button('createProject','primary', () => projectForm(true),'plus'));
    show();
  }

  function projectForm(create = false) {
    const {project,templates,limits} = context();
    const watch = create ? null : ({project:p}) => [p.name,p.goal,p.paused];
    begin(create ? 'createProject' : 'editProject',create ? 'create' : 'save', () => {
      if (create) {
        const command = {type:'project.create',name:read('name'),template:read('template')};
        if (read('goal')) command.goal = read('goal');
        save(command, state => switchProject(state.projects.at(-1).id));
      } else {
        const change = changes(['name','goal','paused']);
        if ('paused' in change) change.paused = change.paused === 'paused';
        if (!Object.keys(change).length) return close();
        save({type:'project.update',...change});
      }
    },watch);
    append(field('name','projectName',create ? '' : project.name,{max:limits?.projectName || 100,required:true}));
    if (create) {
      const options = templates.map(key => [key,t(key === 'studio' ? 'studioSample' : key)]);
      const info = hint('blankInfo');
      append(field('template','template','blank',{options}),info);
      draft.inputs.template.addEventListener('change', () => {
        info.dataset.t = read('template') === 'blank' ? 'blankInfo' : 'templateInfo';
        setText(info,t(info.dataset.t));
      });
    }
    append(field('goal','projectGoal',create ? '' : project.goal,{rows:3,max:1000}));
    if (!create) {
      append(field('paused','pauseLabel',project.paused ? 'paused' : 'activeProject',
        {options:enumOptions(['activeProject','paused'])}),hint('pauseInfo'));
    }
    show('name');
  }

  function settings() {
    const {state} = context();
    begin('settings','save', () => {
      const update = changes(['company','locale']);
      if (!Object.keys(update).length) return close();
      save({type:'settings',...update});
    },({state:s}) => [s.company,s.locale]);
    append(field('company','company',state.company,{required:true,max:100}),
      field('locale','language',state.locale,{options:[['en','English'],['ar','العربية']]}));
    const help = element('div','help');
    help.append(element('h3','',t('help')));
    for (const key of ['manageHelp','workHelp','chatHelp','audioHelp']) help.append(hint(key));
    append(help);
    show('company');
  }

  function removeMember(member) {
    begin('remove','remove',() => save({type:'member.remove',id:member.id}),
      ({project:p}) => p.members.find(m => m.id === member.id));
    draft.submit.className = 'danger';
    append(element('p','prose',t('archiveInfo',{name:member.name})));
    const back = button('back','secondary',() => profile(member.id));
    actions.prepend(back);
    show();
    back.focus();
  }

  function profile(id) {
    const {project,voicePresets,hats} = context();
    const members = activeMembers(project);
    const current = members.find(m => m.id === id);
    if (id && !current) return notify(t('missing'));
    const adding = !current;
    const assigned = id ? openTasks(project,id) : [];
    const used = new Set(members.filter(m => m.id !== id).map(m => m.voice));
    const voices = (voicePresets || []).filter(p => !used.has(p.voice))
      .map(p => [p.voice,p.voice + ' (' + t(p.gender) + ')']);
    if (adding) voices.unshift(['',t('auto')]);
    if (current && !voices.some(([key]) => key === current.voice)) voices.unshift([current.voice,current.voice]);
    const watch = ({project:p}) => [p.paused,p.members.find(m => m.id === id)];
    begin(adding ? 'addMember' : 'editMember',project.paused ? '' : adding ? 'addMember' : 'save', () => {
      if (project.paused) return;
      const keys = Object.keys(draft.inputs);
      const data = adding ? Object.fromEntries(keys.map(name => [name,read(name)])) : changes(keys);
      if (!data.voice) delete data.voice;
      if (!adding && !Object.keys(data).length) return close();
      save(adding ? {type:'member.add',...data} : {type:'member.update',id,...data});
    },watch);
    append(group(field('name','name',current?.name,{max:60,required:true}),
      field('role','role',current?.role,{max:100,required:true})));
    const voiceField = field('voice','voice',current?.voice || '',{options:voices});
    if (!adding && id !== 'gm') {
      append(group(voiceField,field('status','availability',current.status,{options:enumOptions(['active','away'])})));
    } else append(voiceField);
    append(group(field('hat','hat',current?.hat || 'none',{options:enumOptions(hats || ['none'])}),
      field('color','color',current?.color || '#6fc4bd',{type:'color'})));
    append(field('personality','personality',current?.personality,{rows:3,max:600}));
    if (project.paused) {
      Object.values(draft.inputs).forEach(control => { control.disabled = true; });
      append(hint('errorPaused'));
    }
    if (!adding) {
      if (assigned.length) {
        append(element('h3','',t('assigned')));
        for (const item of assigned) {
          const row = element('button','picker-row');
          row.type = 'button';
          row.append(element('bdi','row-title',item.title),icon('more'));
          row.addEventListener('click',() => taskForm({id:item.id}));
          append(row);
        }
      }
      if (!project.paused) {
        actions.prepend(button('assign','secondary',() => taskForm({ownerId:id}),'plus'));
        if (id !== 'gm') {
          const remove = button('remove','text-button warning',() => removeMember(current));
          remove.disabled = assigned.length > 0;
          if (remove.disabled) append(hint('errorMember'));
          append(remove);
        }
      }
    }
    show('name');
  }

  function taskForm({id, ownerId, message} = {}) {
    const {project,selectedId} = context();
    const current = project.tasks.find(item => item.id === id);
    if (id && !current) return notify(t('missing'));
    if (!current && project.paused) return notify(t('errorPaused'));
    const adding = !current;
    const available = activeMembers(project);
    const archived = current && !available.some(m => m.id === current.ownerId);
    const members = available.map(m => [m.id, m.name + ' (' + m.role + ')']);
    if (archived) {
      const member = project.members.find(m => m.id === current.ownerId);
      members.unshift([current.ownerId,member.name + ' (' + t('archived') + ')']);
    }
    const initialOwner = current?.ownerId || ownerId || selectedId || 'gm';
    const messageTitle = message?.text.trim().split(/\r?\n/)[0].slice(0,160).replace(/[\uD800-\uDBFF]$/,'');
    const watch = ({project:p}) => [p.paused,p.tasks.find(item => item.id === id)];
    begin(adding ? 'newTask' : 'editTask',project.paused ? '' : adding ? 'addTask' : 'updateTask', () => {
      if (project.paused) return;
      const due = read('due');
      if (due && !dateIsValid(due)) return invalid('due','errorDate');
      const keys = Object.keys(draft.inputs);
      const values = adding ? Object.fromEntries(keys.map(name => [name,read(name)])) : changes(keys);
      if (adding) return save({type:'task.add',...values}, onTask);
      const status = read('status');
      if (archived && status !== 'done' && read('ownerId') === current.ownerId) return invalid('ownerId');
      if (['review','done'].includes(status) && !read('evidence')) return invalid('evidence','errorEvidence');
      if (status === 'done') delete values.progress;
      else if (!/^(?:\d{1,2}|100)$/.test(read('progress'))) return invalid('progress','errorProgress');
      else if ('progress' in values) values.progress = Number(values.progress);
      if (!values.note) delete values.note;
      if (!Object.keys(values).length) return close();
      save({type:'task.update',id,...values});
    },watch);
    append(field('title','title',current?.title || messageTitle,{required:true,max:160}),
      field('ownerId','ownerId',initialOwner,{options:members,required:true}));
    if (!adding) {
      const status = field('status','status',current.status,{options:enumOptions(stages)});
      const percent = field('progress','progress',current.progress,{max:3,dir:'ltr'});
      draft.inputs.progress.inputMode = 'numeric';
      const approval = hint('approvalInfo');
      const proof = field('evidence','evidence',current.evidence,{rows:3,placeholder:t('evidenceHint')});
      append(group(status,percent),proof,approval,field('note','note','',{rows:2}));
      if (!project.paused) {
        const updateStatus = () => {
          const stage = read('status');
          const done = stage === 'done';
          approval.hidden = !done;
          draft.inputs.progress.disabled = done;
          draft.inputs.evidence.required = done || stage === 'review';
          const label = draft.submit.querySelector('span');
          label.dataset.t = stage === current.status ? 'updateTask' : done ? 'approve' : stage === 'review' ? 'sendReview' : 'updateTask';
          setText(label,t(label.dataset.t));
        };
        draft.inputs.status.addEventListener('change',updateStatus);
        updateStatus();
      } else approval.hidden = true;
    }
    append(group(field('priority','priority',current?.priority || 'normal',{options:enumOptions(['low','normal','high'])}),
      field('due','due',current?.due,{max:10,dir:'ltr',placeholder:'YYYY-MM-DD'})));
    append(field('detail','detail',current?.detail || message?.text,{rows:3}));
    if (project.paused) {
      Object.values(draft.inputs).forEach(control => { control.disabled = true; });
      append(hint('errorPaused'));
    }
    show(adding ? 'title' : 'status');
  }

  function pair(helper, target) {
    const {project} = context();
    if (project.paused) return notify(t('errorPaused'));
    const members = activeMembers(project);
    const from = members.find(m => m.id === target);
    const to = members.find(m => m.id === helper);
    if (!from || !to || helper === target) return;
    const tasks = openTasks(project,target);
    if (!tasks.length) return taskForm({ownerId:helper});
    begin('handoff','reassign',() => {
      save({type:'task.update',id:read('id'),ownerId:helper},onTask);
    },({project:p}) => [p.paused,openTasks(p,target),activeMembers(p).some(m => m.id === helper)]);
    append(element('p','prose',t('pairInfo',{from:from.name,to:to.name})),
      field('id','task',tasks[0].id,{options:tasks.map(item => [item.id,item.title])}));
    show('id');
  }

  function ask() {
    const {project} = context();
    const options = [['',t('none')],...project.tasks.map(task => [task.id,task.title])];
    begin('ask','ask',() => {
      const choices = read('choices').split(/\r?\n/).map(value => value.trim()).filter(Boolean);
      const distinct = new Set(choices.map(choice => choice.normalize().toLowerCase()));
      if (choices.length > 8 || distinct.size !== choices.length || choices.some(c => c.length > 160)) {
        return invalid('choices','errorChoice');
      }
      save({type:'question.ask',text:read('text'),choices,recommendation:read('recommendation'),taskId:read('taskId')});
    });
    append(field('text','question','',{rows:3,required:true}),
      field('choices','choices','',{rows:4,max:8 * 161}),hint('choiceHint'),
      field('recommendation','recommendation','',{rows:2,max:1000}),field('taskId','linkedTask','',{options}));
    show('text');
  }

  function answer(id) {
    const {project} = context();
    const item = project.questions.find(q => q.id === id);
    if (!item) return notify(t('missing'));
    begin('question',item.answer ? '' : 'decide',() => {
      if (!item.answer) save({type:'question.answer',id,answer:read('answer')});
    },({project:p}) => p.questions.find(q => q.id === id));
    append(element('p','prose lead',item.text));
    const task = project.tasks.find(itemTask => itemTask.id === item.taskId);
    if (task) append(element('bdi','subtle',task.title));
    if (item.recommendation) append(element('h3','',t('recommendation')),element('p','prose',item.recommendation));
    if (item.answer) {
      append(element('h3','',t('answer')),element('p','prose',item.answer));
      show();
      return;
    }
    append(hint('answerPrompt'));
    for (const option of item.choices) {
      const choice = element('button','choice',option);
      choice.dir = 'auto';
      choice.type = 'button';
      choice.addEventListener('click',() => {
        draft.inputs.answer.value = display(option);
        draft.inputs.answer.focus();
      });
      append(choice);
    }
    const mic = element('div','mount');
    mic.id = 'answer-mic';
    const reply = field('answer','answer','',{rows:3,required:true});
    const line = element('div','answer-line');
    line.append(reply,mic);
    append(line);
    show();
    cleanupMic = attachMic(mic);
  }
  function voiceInput(text) {
    if (!dialog.open || !draft?.inputs.answer) return false;
    if (!draft.stale && !draft.saving) {
      const control = draft.inputs.answer;
      const combined = [control.value.trim(),text.trim()].filter(Boolean).join('\n');
      if (combined.length > control.maxLength) report('errorLimit');
      else {
        control.value = display(combined);
        control.focus();
        control.setSelectionRange(control.value.length,control.value.length);
      }
    }
    return true;
  }

  return {projects,projectForm,settings,profile,taskForm,pair,ask,answer,voiceInput,refresh};
}
