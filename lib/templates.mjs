// References in a starter plan are positions in that plan. Each instantiation gets fresh IDs.
export function blueprint(template, locale) {
  const t = (en, ar) => locale === 'ar' ? ar : en;
  const people = [
    [t('Robin', 'ريم'), 'Kore', '#24736E', 'crown'],
    [t('Miles', 'مازن'), 'Orus', '#C75E3C', 'cap'],
    [t('Tara', 'تارا'), 'Leda', '#8653AD', 'headset'],
    [t('Felix', 'فارس'), 'Fenrir', '#3569B5', 'visor'],
    [t('Jade', 'جنى'), 'Zephyr', '#B14B80', 'beanie'],
    [t('Noah', 'نوح'), 'Puck', '#987227', 'none'],
  ];
  const plan = {
    name: t('New project', 'مشروع جديد'), goal: '', members: [], tasks: [], questions: [], messages: [],
  };
  function role(title, personality) {
    const [name, voice, color, hat] = people[plan.members.length];
    plan.members.push({ name, role: title, voice, color, hat, personality });
  }
  function work(who, title, detail, priority = 'normal', status = 'todo', progress = 0, evidence = '') {
    plan.tasks.push({ who, title, detail, priority, status, progress, evidence });
    return plan.tasks.length - 1;
  }
  function message(who, kind, text, job) { plan.messages.push({ who, kind, text, job }); }
  function ask(job, text, choices, recommendation) {
    plan.questions.push({ job, text, choices, recommendation });
    message(0, 'question', text, job);
  }
  role(t('General manager', 'المديرة العامة'), t('Names the next decision and who owns it.', 'تحدّد القرار التالي ومن يتولّاه.'));
  if (template === 'blank') return plan;

  if (template === 'studio') {
    plan.name = t('Photo exhibition example', 'مثال معرض التصوير');
    plan.goal = t('Prepare a neighbourhood photo exhibition with accessible tours.', 'جهّز معرض صور للحي بجولات تناسب مختلف احتياجات الزوار.');
    role(t('Producer', 'منسّق الإنتاج'), t('Checks dependencies before committing to dates.', 'يتأكد من المتطلبات قبل تحديد المواعيد.'));
    role(t('Designer', 'مصمّمة'), t('Tests the smallest readable version first.', 'تختبر وضوح النص في أصغر مقاس أولًا.'));
    role(t('Audio editor', 'محرّر صوت'), t('Keeps every description short and concrete.', 'يحرص على وصف قصير ودقيق لكل صورة.'));
    role(t('Community liaison', 'منسّقة التواصل'), t('Invites feedback from first-time visitors.', 'تسأل الزوار الجدد عن تجربتهم.'));
    role(t('Exhibit editor', 'محرّر المعرض'), t('Checks captions against the source notes.', 'يطابق التعليقات مع ملاحظات المصوّر.'));
    const tour = work(1, t('Confirm the first tour time', 'تحديد موعد الجولة الأولى'),
      t('Choose the time before printing invitations.', 'اعتمد الموعد قبل طباعة الدعوات.'), 'high', 'blocked', 25);
    const panel = work(2, t('Review the entrance panel', 'مراجعة لوحة المدخل'),
      t('Check the opening sentence at reading distance.', 'تحقّق من وضوح الجملة الافتتاحية من مسافة القراءة.'),
      'high', 'review', 100, t('Draft line “Explore the neighbourhood through its windows.”', 'النص المقترح «اكتشف الحي من خلال نوافذه».'));
    const audio = work(3, t('Write audio descriptions', 'كتابة الوصف الصوتي'),
      t('Describe the foreground before the background.', 'صِف مقدمة الصورة قبل الخلفية.'), 'normal', 'doing', 40);
    work(4, t('Prepare the volunteer handoff', 'تجهيز تسليم المناوبة للمتطوعين'),
      t('List who greets visitors and where the group meets.', 'حدّد من يستقبل الزوار وأين تتجمع المجموعة.'));
    const caption = work(5, t('Set the caption format', 'تحديد صيغة التعليق على الصور'),
      t('Use the same fields for each print.', 'استخدم الحقول نفسها لكل صورة.'), 'low', 'done', 100,
      t('Each caption lists the title, year and photographer in that order.', 'يبدأ التعليق بالعنوان، ثم السنة، ثم اسم المصوّر.'));
    message(0, 'system', t('This is an example. The team, progress and conversation are illustrative.', 'هذا مثال توضيحي. أسماء الفريق ونسب التقدّم والمحادثة افتراضية.'));
    message('owner', 'report', t('I approve the sample caption format.', 'أعتمد صيغة التعليق في المثال.'), caption);
    message(3, 'report', t('The first description opens with the street market.', 'يبدأ الوصف الأول بمشهد سوق الحي.'), audio);
    message(2, 'report', t('The opening line is ready for review in the task evidence.', 'الجملة الافتتاحية جاهزة للمراجعة في دليل المهمة.'), panel);
    message(1, 'message', t('I need the tour time before I can prepare invitations.', 'أحتاج موعد الجولة قبل تجهيز الدعوات.'), tour);
    ask(tour, t('When should the first tour start?', 'متى تبدأ الجولة الأولى؟'),
      ['10:00', '14:00', '17:00'], t('I suggest 10:00 to leave the afternoon for open visits.', 'أقترح الساعة 10:00 لترك فترة ما بعد الظهر للزيارات المفتوحة.'));
    return plan;
  }

  message(0, 'system', t('This starter plan uses example team members. Update their details and assignments for your team.',
    'تضم هذه الخطة الأولية أعضاء افتراضيين. عدّل بياناتهم ومهامهم لتناسب فريقك.'));
  if (template === 'operations') {
    plan.name = t('Order dispatch', 'تجهيز الطلبات');
    plan.goal = t('Make every handoff from packing to pickup traceable.', 'وثّق انتقال كل طلب من التغليف إلى الاستلام.');
    role(t('Shift lead', 'مشرف المناوبة'), t('Flags missing handoffs early.', 'ينبّه مبكرًا لأي تسليم غير موثّق.'));
    role(t('Inventory lead', 'مسؤولة المخزون'), t('Checks counts against the packing list.', 'تطابق الكميات مع قائمة التعبئة.'));
    role(t('Dispatch coordinator', 'منسّق الشحن'), t('Keeps pickup windows clear.', 'يحدّد فترات الاستلام بدقة.'));
    const job = work(1, t('Choose a handoff record', 'اختيار سجل التسليم'),
      t('Define where the packing team records pickup readiness.', 'حدّد أين يدوّن فريق التغليف جاهزية الطلب.'), 'high');
    work(2, t('Check packed quantities', 'مطابقة الكميات المغلّفة'), t('Record any mismatch by item.', 'سجّل أي فرق حسب الصنف.'));
    work(3, t('Confirm the pickup window', 'تأكيد فترة الاستلام'), t('Attach the confirmed window and handoff point.', 'أرفق موعد الاستلام ونقطة التسليم.'));
    ask(job, t('Where should the team record handoffs?', 'أين يسجّل الفريق عمليات التسليم؟'),
      [t('Shared register', 'سجل مشترك'), t('Packing slips', 'قسائم التعبئة')], t('A shared register helps both shifts see open orders.', 'يسهّل السجل المشترك متابعة الطلبات بين المناوبتين.'));
  } else if (template === 'research') {
    plan.name = t('Field study', 'دراسة ميدانية');
    plan.goal = t('Compare how visitors find their way through a public space.', 'قارن كيف يحدّد الزوار طريقهم في مكان عام.');
    role(t('Research lead', 'مسؤول الدراسة'), t('Turns assumptions into testable questions.', 'يحوّل الافتراضات إلى أسئلة قابلة للفحص.'));
    role(t('Field observer', 'باحثة ميدانية'), t('Separates observations from interpretations.', 'تفصل بين الملاحظة والتفسير.'));
    role(t('Analyst', 'محلّل'), t('Looks for evidence that challenges a pattern.', 'يبحث عن أدلة تخالف النمط السائد.'));
    const job = work(1, t('Define the observation unit', 'تحديد وحدة الملاحظة'),
      t('Agree on what counts as a navigation difficulty.', 'اتفقوا على ما يُعد صعوبة في تحديد الطريق.'), 'high');
    work(2, t('Pilot the observation sheet', 'تجربة استمارة الملاحظة'), t('Use anonymous observations and note ambiguous fields.', 'استخدم ملاحظات بلا معرّفات شخصية وحدّد الحقول الملتبسة.'));
    work(3, t('Compare the routes', 'مقارنة المسارات'), t('Record exceptions as well as common patterns.', 'سجّل الاستثناءات إلى جانب الأنماط المتكررة.'));
    ask(job, t('Which signal should we count first?', 'أي مؤشر نعدّه أولًا؟'),
      [t('Wrong turns', 'الانعطافات الخاطئة'), t('Requests for directions', 'طلبات الإرشاد')], t('Start with wrong turns at a clearly marked junction.', 'ابدأ بالانعطافات الخاطئة عند تقاطع واضح العلامات.'));
  } else if (template === 'events') {
    plan.name = t('Community workshop', 'ورشة مجتمعية');
    plan.goal = t('Plan a hands-on workshop from check-in through cleanup.', 'خطّط لورشة تطبيقية من استقبال الحضور حتى ترتيب القاعة.');
    role(t('Venue coordinator', 'منسّق القاعة'), t('Checks access and equipment before booking.', 'يفحص سهولة الوصول والتجهيزات قبل الحجز.'));
    role(t('Facilitator', 'ميسّرة الورشة'), t('Invites everyone to participate.', 'تتيح للجميع فرصة المشاركة.'));
    role(t('Volunteer lead', 'مشرف المتطوعين'), t('Gives each volunteer a clear role.', 'يحدّد لكل متطوع دورًا واضحًا.'));
    const job = work(1, t('Choose a room layout', 'اختيار توزيع المقاعد'),
      t('Compare sight lines, access and space for materials.', 'قارن وضوح الرؤية وسهولة الوصول ومساحة الأدوات.'), 'high');
    work(2, t('Prepare the activity guide', 'إعداد دليل النشاط'), t('Include timing, supplies and a backup activity.', 'أدرج التوقيت والمستلزمات ونشاطًا بديلًا.'));
    work(3, t('Assign arrival and cleanup duties', 'توزيع مهام الاستقبال والترتيب'), t('List a lead for each shift.', 'عيّن مسؤولًا لكل مناوبة.'));
    ask(job, t('How should participants sit?', 'كيف نرتّب مقاعد المشاركين؟'),
      [t('Small groups', 'مجموعات صغيرة'), t('One circle', 'حلقة واحدة')], t('Small groups can share supplies at each table.', 'تتيح المجموعات الصغيرة مشاركة الأدوات على كل طاولة.'));
  }
  return plan;
}
