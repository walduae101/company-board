import {$, element, setText, icon, t, time, button} from './ui-text.js';
import {stages} from './ui-forms.js';

// Keep existing rows, including keyboard focus, whenever an unrelated event arrives.
function reconcile(container, entries, render, signature) {
  const existing = new Map(Array.from(container.children, node => [node.dataset.key, node]));
  const scroll = container.scrollTop;
  let cursor = container.firstElementChild;
  for (const entry of entries) {
    const key = entry.id;
    const next = signature(entry);
    let row = existing.get(key);
    existing.delete(key);
    if (!row || row.signature !== next) {
      const item = render(entry);
      item.dataset.key = key;
      item.signature = next;
      if (row) {
        const focused = row.contains(document.activeElement);
        if (row === cursor) cursor = item;
        row.replaceWith(item);
        if (focused) (item.querySelector('button') || item).focus({preventScroll:true});
      }
      row = item;
    }
    if (row !== cursor) container.insertBefore(row, cursor);
    cursor = row.nextElementSibling;
  }
  for (const unused of existing.values()) unused.remove();
  if (scroll && container.scrollTop !== scroll) container.scrollTop = scroll;
}
function placeholder(host, label, extra, link) {
  const item = element('div','empty');
  item.append(element('strong','',t(label)));
  if (extra) item.append(element('p','subtle',t(extra)));
  if (link) item.append(link);
  host.replaceChildren(item);
}
function avatar(member) {
  const robot = element('span','avatar');
  robot.setAttribute('aria-hidden','true');
  robot.style.setProperty('--suit', member?.color || '#9cafe5');
  robot.dataset.hat = member?.hat || 'none';
  robot.append(element('span','face'),element('span','headwear'));
  return robot;
}
function rowButton(type,id,cls) {
  const row = element('button',cls);
  row.type = 'button';
  row.dataset[type] = id;
  row.setAttribute('aria-haspopup','dialog');
  return row;
}
function clock(iso) {
  const node = element('time','timestamp',time(iso));
  node.dateTime = iso;
  return node;
}
export function createLists({edit, select, context}) {
  const filter = $('filter'), chat = $('message-list'), latest = $('latest');
  let projectId, locale, follow = true, messageLimit = 80, lastCount = 0, unread = 0;
  const atBottom = () => chat.scrollHeight - chat.scrollTop - chat.clientHeight < 48;
  function readLatest() {
    follow = true;
    unread = 0;
    $('unread').hidden = latest.hidden = true;
    chat.scrollTop = chat.scrollHeight;
  }
  chat.addEventListener('scroll', () => {
    if (!chat.clientHeight) return;
    follow = atBottom();
    latest.hidden = follow;
    if (follow) {
      unread = 0;
      $('unread').hidden = true;
    }
  },{passive:true});
  latest.addEventListener('click',readLatest);

  $('team-list').addEventListener('click',event => {
    const row = event.target.closest('[data-member]');
    if (row) select(row.dataset.member);
  });
  $('task-list').addEventListener('click',event => {
    const row = event.target.closest('[data-task]');
    if (row) edit.taskForm({id:row.dataset.task});
  });
  $('question-list').addEventListener('click',event => {
    const row = event.target.closest('[data-question]');
    if (row) edit.answer(row.dataset.question);
  });
  chat.addEventListener('click',event => {
    const row = event.target.closest('[data-capture]');
    if (!row) return;
    const message = context().project.messages.find(m => m.id === row.dataset.capture);
    if (message) edit.taskForm({message});
  });
  filter.addEventListener('change', () => {
    update();
    $('task-list').scrollTop = 0;
  });

  function renderTeam(project, selectedId) {
    const roster = project.members.filter(member => member.status !== 'archived');
    const tasks = new Map();
    for (const task of project.tasks) {
      if (task.status === 'done') continue;
      const group = tasks.get(task.ownerId) || [];
      group.push(task);
      tasks.set(task.ownerId,group);
    }
    setText($('team-count'), t('members') + ' (' + roster.length + ')');
    reconcile($('team-list'),roster,member => {
      const row = rowButton('member',member.id,'person');
      row.setAttribute('aria-current',String(selectedId === member.id));
      const copy = element('span','row-copy');
      const name = element('span','person-name');
      const seat = element('bdi','roster-seat',String(roster.indexOf(member)+1));
      seat.setAttribute('aria-hidden','true');
      name.append(seat);
      name.append(element('bdi','row-title',member.name));
      if (member.status === 'away') name.append(element('span','away',t('away')));
      else if (member.id === 'gm') name.append(element('span','manager',t('manager')));
      const role = element('bdi','role',member.role);
      copy.append(name,role);
      const items = tasks.get(member.id);
      const task = items?.find(item => item.status === 'blocked') ||
        items?.find(item => item.status === 'doing') || items?.[0];
      const work = element('span','current-work');
      if (task) {
        work.dataset.stage = task.status;
        const dot = element('span','stage-dot');
        dot.setAttribute('aria-hidden','true');
        work.append(dot,element('span','sr-only',t(task.status)),element('bdi','',task.title));
      } else setText(work,t('free'));
      copy.append(work);
      row.append(avatar(member),copy,icon('more'));
      return row;
    },m => JSON.stringify([locale,roster.indexOf(m),m.name,m.role,m.id === selectedId,m.status,m.color,m.hat,tasks.get(m.id)]));
  }
  function renderTasks(project,members) {
    const selected = filter.value;
    const list = selected === 'all' ? project.tasks : project.tasks.filter(task => task.status === selected);
    const host = $('task-list');
    setText($('task-count'), t('tasks') + ' (' + list.length + ')');
    if (!list.length) {
      if (project.tasks.length) placeholder(host,'noMatches');
      else placeholder(host,'noTasks', project.paused ? 'errorPaused' : 'createHint');
      return;
    }
    reconcile(host,list,task => {
      const member = members.get(task.ownerId);
      const row = rowButton('task',task.id,'task-row');
      const copy = element('span','row-copy');
      const title = element('bdi','row-title',task.title);
      const owner = element('span','task-meta');
      owner.append(element('bdi','',member?.name || t('archived')));
      if (task.due) {
        const date = element('span','due');
        date.append(icon('calendar'),element('span','',time(task.due,true)));
        owner.append(date);
      }
      if (task.priority !== 'normal') owner.append(element('span','priority ' + task.priority,t(task.priority)));
      copy.append(title,owner);
      const stage = element('span','stage');
      stage.dataset.stage = task.status;
      stage.append(element('span','stage-dot'),element('span','',t(task.status)));
      const progress = element('span','task-progress',task.progress + '%');
      progress.dir = 'ltr';
      row.append(avatar(member),copy,stage,progress,icon('more'));
      return row;
    },task => JSON.stringify([locale,task,members.get(task.ownerId)?.name,members.get(task.ownerId)?.color]));
  }
  function renderQuestions(project) {
    const questions = project.questions.slice().reverse().sort((a,b) => Number(!!a.answer) - Number(!!b.answer));
    const count = questions.filter(q => !q.answer).length;
    setText($('decision-count'), t('pending') + ' (' + count + ')');
    $('pending').hidden = !count;
    setText($('pending'),count);
    const host = $('question-list');
    if (!questions.length) return placeholder(host,'noQuestions','questionHint');
    reconcile(host,questions,item => {
      const row = rowButton('question',item.id,'question-row');
      const meta = element('span','row-meta');
      meta.append(element('span',item.answer ? 'subtle' : 'attention',t(item.answer ? 'answered' : 'pending')),clock(item.at));
      row.append(meta,element('bdi','row-title',item.text));
      if (item.answer) row.append(element('bdi','subtle answer',item.answer));
      return row;
    },q => JSON.stringify([locale,q]));
  }
  function renderMessages(project, members) {
    const list = project.messages;
    const incoming = Math.max(0,list.length - lastCount);
    lastCount = list.length;
    if (!chat.clientHeight || !follow) {
      unread += incoming;
      $('unread').hidden = !unread;
      setText($('unread'),unread);
    }
    if (!list.length) return placeholder(chat,'noMessages','messageHint');
    if (!follow) messageLimit += incoming;
    const messages = list.slice(-messageLimit);
    if (messages.length < list.length) messages.unshift({id:'__older'});
    reconcile(chat,messages,item => {
      if (item.id === '__older') {
        return button('older','secondary', () => {
          const height = chat.scrollHeight;
          messageLimit += 80;
          follow = false;
          update();
          chat.scrollTop += chat.scrollHeight - height;
          chat.focus({preventScroll:true});
        });
      }
      const member = members.get(item.authorId);
      const owner = item.authorId === 'owner';
      const article = element('article','message-row');
      const meta = element('div','row-meta');
      const sender = element('div','sender');
      if (!owner && member) sender.append(avatar(member));
      sender.append(element('bdi',owner ? 'manager' : '',owner ? t('you') : member?.name || t('archived')));
      meta.append(sender,clock(item.at));
      const text = element('p','prose',item.text);
      text.dir = 'auto';
      const capture = button('createFrom','icon-button capture',null,'capture');
      capture.dataset.capture = item.id;
      capture.disabled = project.paused;
      article.append(meta,text,capture);
      return article;
    },item => {
      const author = members.get(item.authorId);
      return JSON.stringify([locale,project.paused,item.text,author?.name,author?.color]);
    });
    if (chat.clientHeight && follow) readLatest();
  }

  function update() {
    const {project,locale:lang,selectedId} = context();
    const switched = projectId !== project.id;
    if (locale !== lang || switched) {
      locale = lang;
      const chosen = switched ? 'all' : filter.value;
      filter.replaceChildren(...['all',...stages].map(key => new Option(t(key),key)));
      filter.value = chosen;
    }
    if (switched) {
      projectId = project.id;
      messageLimit = 80;
      lastCount = project.messages.length;
      unread = 0;
      follow = true;
      for (const id of ['question-list','message-list','task-list','team-list']) $(id).scrollTop = 0;
    }
    const members = new Map(project.members.map(member => [member.id,member]));
    renderTeam(project,selectedId);
    renderTasks(project,members);
    renderQuestions(project);
    renderMessages(project,members);
  }
  return {
    update, readLatest,
    showChat() { if (follow) readLatest(); },
    showAll() { filter.value = 'all'; update(); $('task-list').scrollTop = $('task-list').scrollHeight; },
  };
}
