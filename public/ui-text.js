// Keep source data and values used as identifiers intact. Convert digits at display boundaries.
export function display(value) {
  return String(value ?? '').replace(/\p{Decimal_Number}/gu, digit => {
    const point = digit.codePointAt(0);
    if (point < 128) return digit;
    let base = point;
    while (base && /\p{Decimal_Number}/u.test(String.fromCodePoint(base - 1))) --base;
    return String((point - base) % 10);
  });
}

const copy = {
  older: ['Earlier messages','رسائل أقدم'],
  audioError: ['Audio controls are unavailable.','تعذر تشغيل أدوات الصوت.'],
  views: ['Project views','طرق عرض المشروع'],
  collaboration: ['Collaboration','التعاون'],
  projects: ['Switch or edit projects','تبديل المشاريع أو تعديلها'],
  utilities: ['Workspace settings','إعدادات مساحة العمل'],
  settings: ['Settings & help','الإعدادات والمساعدة'],
  studio: ['Studio','الاستوديو'],
  tasks: ['Tasks','المهام'],
  newTask: ['New task','مهمة جديدة'],
  team: ['Team','الفريق'],
  chat: ['Chat','المحادثة'],
  decisions: ['Decisions','القرارات'],
  completed: ['Completed tasks','المهام المكتملة'],
  count: ['{done} of {total} done','اكتملت {done} من {total}'],
  noTasks: ['No tasks yet','لا توجد مهام بعد'],
  filter: ['Filter by status','تصفية حسب الحالة'],
  all: ['All tasks','كل المهام'],
  opening: ['Opening your workspace…','جارٍ فتح مساحة العمل…'],
  connecting: ['Connecting','جارٍ الاتصال'],
  online: ['Connected','متصل'],
  offline: ['Reconnecting…','جارٍ استعادة الاتصال…'],
  unavailable: ['The studio could not load. Team and tasks are still available.','تعذر عرض الاستوديو. يمكنك متابعة الفريق والمهام.'],
  retry: ['Try again','إعادة المحاولة'],
  stale: ['The board changed. Review your entry and submit it again.','تغيّرت اللوحة. راجع ما كتبته وأعد الإرسال.'],
  uncertain: ['Connection lost. Check the board before sending again.','انقطع الاتصال. راجع اللوحة قبل إعادة الإرسال.'],
  session: ['The session changed. Reconnect and try again.','تغيّرت الجلسة. أعد المحاولة بعد عودة الاتصال.'],
  disconnected: ['Waiting for a connection. Your draft is here.','بانتظار الاتصال. مسودتك محفوظة هنا.'],
  busy: ['A change is still being saved. Try again shortly.','يجري حفظ تغيير سابق. أعد المحاولة بعد قليل.'],
  saved: ['Changes saved','حُفظت التغييرات'],
  saving: ['Saving…','جارٍ الحفظ…'],
  failed: ['Could not save this change. Check your entry and try again.','تعذر حفظ التغيير. راجع البيانات وأعد المحاولة.'],
  changed: ['This item has changed. Reopen it to see the latest version.','تغيّر هذا العنصر. افتحه مجددًا لعرض آخر نسخة.'],
  missing: ['This item is no longer available.','هذا العنصر لم يعد متاحًا.'],
  save: ['Save changes','حفظ التغييرات'],
  close: ['Close','إغلاق'],
  back: ['Back','رجوع'],
  members: ['Members','الأعضاء'],
  addMember: ['Add member','إضافة عضو'],
  editMember: ['Member profile','ملف العضو'],
  editProject: ['Project details','تفاصيل المشروع'],
  projectGoal: ['Project goal','هدف المشروع'],
  addGoal: ['Add a project goal','أضف هدف المشروع'],
  projectList: ['Projects','المشاريع'],
  projectName: ['Project name','اسم المشروع'],
  createProject: ['New project','مشروع جديد'],
  create: ['Create project','إنشاء المشروع'],
  current: ['Current project','المشروع الحالي'],
  template: ['Start with','ابدأ من'],
  blank: ['Blank project','مشروع فارغ'],
  example: ['Sample project','مشروع تجريبي'],
  studioSample: ['Studio example','مثال الاستوديو'],
  operations: ['Operations','العمليات'],
  research: ['Research','البحث'],
  events: ['Events','الفعاليات'],
  templateInfo: ['Includes an example team and starter tasks.','يتضمن فريقًا نموذجيًا ومهام للبدء.'],
  blankInfo: ['Starts with a manager and no tasks.','يبدأ بمدير وفريق خالٍ من المهام.'],
  activeProject: ['Active','نشط'],
  paused: ['Paused','متوقف مؤقتًا'],
  pauseLabel: ['Project state','حالة المشروع'],
  pauseInfo: ['Pausing locks team and task changes. Chat and decisions stay open.','إيقاف المشروع مؤقتًا يجمّد تعديل الفريق والمهام. تظل المحادثة والقرارات متاحة.'],
  company: ['Company name','اسم الشركة'],
  language: ['Language','اللغة'],
  help: ['Using the board','استخدام اللوحة'],
  manageHelp: ['Select the project name to switch projects, edit the goal or pause work.','اضغط اسم المشروع للتبديل بين المشاريع أو تعديل الهدف أو إيقاف العمل مؤقتًا.'],
  workHelp: ['Assign tasks to team members. To close one, add evidence and approve it in Tasks.','أسند المهام لأعضاء الفريق. لإغلاق مهمة أضف الدليل واعتمد الإنجاز من المهام.'],
  chatHelp: ['Chat gives you a summary from the project record. Sending a message does not start external work.','تعرض المحادثة ردًا من سجل المشروع. إرسال رسالة لا يبدأ عملًا خارجيًا.'],
  audioHelp: ['Use the sound button to choose a voice mode. Hold the microphone to talk when available.','اختر وضع الصوت من زر السماعة. اضغط مطولًا على الميكروفون للتحدث عند توفره.'],
  name: ['Name','الاسم'],
  role: ['Role','الدور'],
  personality: ['Personality','الشخصية'],
  appearance: ['Appearance','المظهر'],
  color: ['Color','اللون'],
  hat: ['Headwear','غطاء الرأس'],
  none: ['None','بدون'],
  cap: ['Cap','قبعة رياضية'],
  headset: ['Headset','سماعة'],
  beanie: ['Beanie','قبعة صوفية'],
  hardhat: ['Hard hat','خوذة أمان'],
  crown: ['Crown','تاج'],
  wizard: ['Wizard hat','قبعة ساحر'],
  detective: ['Detective hat','قبعة محقق'],
  propeller: ['Propeller cap','قبعة بمروحة'],
  visor: ['Visor','حاجب شمس'],
  voice: ['Voice','الصوت'],
  auto: ['First available','أول صوت متاح'],
  MALE: ['Male','رجالي'],
  FEMALE: ['Female','نسائي'],
  availability: ['Availability','التوفر'],
  active: ['Available','متاح'],
  away: ['Away','غائب'],
  archived: ['Archived member','عضو مؤرشف'],
  manager: ['Manager','المدير'],
  free: ['No open tasks','لا توجد مهام مفتوحة'],
  assigned: ['Open tasks','المهام المفتوحة'],
  assign: ['Assign a task','إسناد مهمة'],
  remove: ['Remove member','إزالة العضو'],
  archiveInfo: ['Remove {name} from this team? Messages and completed work stay in the project.','إزالة {name} من الفريق؟ ستبقى الرسائل والأعمال المكتملة في المشروع.'],
  handoff: ['Hand off a task','نقل مهمة'],
  reassign: ['Reassign task','نقل المهمة'],
  pairInfo: ['Move an open task from {from} to {to}.','انقل مهمة مفتوحة من {from} إلى {to}.'],
  task: ['Task','المهمة'],
  title: ['Task title','عنوان المهمة'],
  detail: ['Details','التفاصيل'],
  ownerId: ['Assigned to','المسؤول'],
  priority: ['Priority','الأولوية'],
  low: ['Low','منخفضة'],
  normal: ['Normal','عادية'],
  high: ['High','عالية'],
  due: ['Due date','تاريخ الاستحقاق'],
  status: ['Status','الحالة'],
  todo: ['To do','للعمل'],
  doing: ['In progress','قيد التنفيذ'],
  blocked: ['Blocked','متعثرة'],
  review: ['In review','قيد المراجعة'],
  done: ['Done','مكتملة'],
  progress: ['Progress (%)','الإنجاز (%)'],
  evidence: ['Evidence','الدليل'],
  evidenceHint: ['Describe the result or paste a reference.','اكتب النتيجة أو ألصق مرجعًا.'],
  note: ['Progress update','تقرير التقدم'],
  addTask: ['Create task','إنشاء المهمة'],
  editTask: ['Task details','تفاصيل المهمة'],
  updateTask: ['Update task','تحديث المهمة'],
  approve: ['Approve completion','اعتماد الإنجاز'],
  sendReview: ['Send for review','إرسال للمراجعة'],
  approvalInfo: ['Only approve work you have checked. Evidence is required.','اعتمد الأعمال التي تحققت منها فقط. الدليل مطلوب.'],
  noMatches: ['No tasks with this status','لا توجد مهام بهذه الحالة'],
  createHint: ['Add a task and choose who will take it.','أضف مهمة واختر المسؤول عنها.'],
  messages: ['Messages','الرسائل'],
  latest: ['Latest','الأحدث'],
  compose: ['Message the project manager','راسل مدير المشروع'],
  composeName: ['Message {name}…','راسل {name}…'],
  send: ['Send message','إرسال الرسالة'],
  createFrom: ['Create a task from this message','إنشاء مهمة من هذه الرسالة'],
  you: ['You','أنت'],
  noMessages: ['Start a conversation','ابدأ المحادثة'],
  messageHint: ['Ask the manager about open tasks or share an update.','اسأل المدير عن المهام المفتوحة أو شارك آخر المستجدات.'],
  voiceDraft: ['Your voice message is in the composer. Check it before sending.','رسالتك الصوتية في حقل الكتابة. راجعها قبل الإرسال.'],
  noQuestions: ['No questions yet','لا توجد أسئلة بعد'],
  questionHint: ['Ask for a decision and suggest options for the answer.','اطلب قرارًا واقترح خيارات للإجابة.'],
  pending: ['Pending','بانتظار القرار'],
  answered: ['Answered','أُجيب عنه'],
  ask: ['Ask a question','طرح سؤال'],
  question: ['Question','السؤال'],
  choices: ['Choices','الخيارات'],
  choiceHint: ['One per line, up to 8. Leave blank for a free response.','كل خيار في سطر، بحد أقصى 8. اترك الحقل فارغًا للرد الحر.'],
  recommendation: ['Recommendation','التوصية'],
  linkedTask: ['Related task','المهمة المرتبطة'],
  answer: ['Answer','الإجابة'],
  decide: ['Record decision','تسجيل القرار'],
  answerPrompt: ['Choose an option or write your answer.','اختر من القائمة أو اكتب إجابتك.'],
  invalid: ['Check the marked field.','راجع الحقل المحدد.'],
  errorDate: ['Use a valid date in YYYY-MM-DD format.','أدخل تاريخًا صحيحًا بصيغة YYYY-MM-DD.'],
  errorProgress: ['Enter a whole number from 0 to 100.','أدخل عددًا صحيحًا من 0 إلى 100.'],
  errorChoice: ['Enter up to 8 different choices of 160 characters each.','أدخل حتى 8 خيارات مختلفة، بحد أقصى 160 حرفًا لكل خيار.'],
  errorVoice: ['Choose an available voice.','اختر صوتًا متاحًا.'],
  errorPaused: ['Resume the project to edit members or tasks.','استأنف المشروع لتعديل الأعضاء أو المهام.'],
  errorMember: ['Reassign this member’s open tasks before removing them.','انقل مهام العضو المفتوحة قبل إزالته.'],
  errorEvidence: ['Add evidence before submitting for review or approval.','أضف الدليل قبل الإرسال للمراجعة أو الاعتماد.'],
  errorOwner: ['The owner must approve completion.','اعتماد الإنجاز من صلاحية المالك.'],
  errorAnswered: ['This question already has an answer.','لهذا السؤال إجابة مسجلة.'],
  errorLimit: ['The limit for this item has been reached.','بلغ هذا العنصر الحد المسموح به.'],
  errorGM: ['The project needs an active manager.','يحتاج المشروع إلى مدير نشط.'],
};

export const errors = {
  INVALID_INPUT: 'invalid', INVALID_TEXT: 'invalid', INVALID_DATE: 'errorDate',
  INVALID_PROGRESS: 'errorProgress', INVALID_VOICE: 'errorVoice', VOICE_IN_USE: 'errorVoice',
  PROJECT_NOT_FOUND: 'missing', MEMBER_NOT_FOUND: 'missing', TASK_NOT_FOUND: 'missing',
  QUESTION_NOT_FOUND: 'missing', PROJECT_PAUSED: 'errorPaused', GM_PROTECTED: 'errorGM',
  MEMBER_HAS_WORK: 'errorMember', EVIDENCE_REQUIRED: 'errorEvidence', OWNER_APPROVAL_REQUIRED: 'errorOwner',
  QUESTION_ANSWERED: 'errorAnswered', LIMIT_REACHED: 'errorLimit',
};
let locale = 'en';
export function t(key, fields = {}) {
  const value = Object.hasOwn(copy, key) ? copy[key][locale === 'ar' ? 1 : 0] : key;
  return display(value.replace(/\{(\w+)\}/g, (_, field) => '\u2068' + (fields[field] ?? '') + '\u2069'));
}
export function localize(lang, root = document) {
  locale = lang === 'ar' ? 'ar' : 'en';
  if (root === document) {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }
  root.querySelectorAll('[data-t]').forEach(node => setText(node, t(node.dataset.t)));
  root.querySelectorAll('[data-label]').forEach(node => {
    const text = t(node.dataset.label);
    node.setAttribute('aria-label', text);
    if (node.tagName === 'BUTTON') node.title = text;
  });
}
export function time(iso, dateOnly = false) {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return '';
  const opts = dateOnly ? {timeZone:'UTC'} : {hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-AE' : 'en-GB', {
    calendar:'gregory', numberingSystem:'latn', month:'short',day:'numeric', ...opts,
  }).format(when);
}
export const $ = id => document.getElementById(id);
export function setText(node, value) {
  const next = display(value);
  if (node.textContent !== next) node.textContent = next;
  return node;
}
export function element(tag, name, text) {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (text != null) setText(node, text);
  return node;
}
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const node = document.createElementNS(ns,'svg');
  node.setAttribute('class','icon');
  node.setAttribute('aria-hidden','true');
  const use = document.createElementNS(ns,'use');
  use.setAttribute('href','#i-' + name);
  node.append(use);
  return node;
}
export function button(key, cls, onClick, symbol) {
  const node = element('button',cls);
  node.type = 'button';
  if (symbol) node.append(icon(symbol));
  if (cls?.includes('icon-button')) {
    node.setAttribute('aria-label', t(key));
    node.dataset.label = key;
    node.title = t(key);
  } else {
    const label = element('span','',t(key));
    label.dataset.t = key;
    node.append(label);
  }
  if (onClick) node.addEventListener('click', onClick);
  return node;
}
