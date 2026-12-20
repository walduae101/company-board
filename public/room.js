import {createStudioScene} from './studio3d.js';

const forms = ['cube','capsule','orb','tv-head'];
const states = {todo:'THINKING', doing:'CODING', review:'TESTING', blocked:'BLOCKED'};
const accent = ['#70F7D2','#FDCD60','#81BCFF','#EF98B3'];
const priority = ['blocked','doing','review','todo'];

// A desk visualizes the member's assigned work. Completed tasks do not imply
// that an agent is still busy or that someone is present at the keyboard.
export function roomState(project) {
  const members = project.members.filter(m => m.status !== 'archived');
  const done = project.tasks.filter(t=>t.status==='done');
  const crew = members.map((member,index) => {
    const tasks = project.tasks.filter(t=>t.ownerId === member.id && t.status !== 'done');
    const item = priority.map(status=>tasks.find(t=>t.status===status)).find(Boolean);
    const status = member.status === 'away' ? 'AWAY' : (states[item?.status] ?? 'IDLE');
    return {
      id:member.id, voiceName:member.voice, name:member.name, status,
      karakEnergy:item ? item.progress : 0, hasStormCloud:status==='BLOCKED',
      avatar:{primaryColor:member.color, accentColor:accent[index % accent.length],
        bodyType:forms[index % forms.length], headwear:member.hat === 'cap' ? 'backwards-cap' : member.hat}
    };
  });
  return {
    gm:crew.find(member=>member.id==='gm'),
    employees:crew.filter(member=>member.id!=='gm'),
    paused:project.paused,
    project:{studioTier:Math.min(4,1+Math.floor(done.length/5))},
    recentChangedFiles:project.tasks.slice().sort((a,b)=>a.updatedAt.localeCompare(b.updatedAt)).slice(-8)
      .map(t=>({status:t.status==='blocked' ? 'D' : t.status==='done' ? 'A' : 'M'}))
  };
}

function node(tag, cls, parent) {
  const item = document.createElement(tag);
  item.className=cls;
  parent.append(item);
  return item;
}
function numbers(text) {
  return text.replace(/\p{Nd}/gu, digit => {
    const n=digit.codePointAt(0);
    let first=n;
    while (first>0 && /\p{Nd}/u.test(String.fromCodePoint(first-1))) first--;
    return String((n-first)%10);
  });
}

export function mountRoom({container,onSelect,onPair,onPreview}) {
  const stylesheet = document.createElement('link');
  stylesheet.rel='stylesheet';
  stylesheet.href = new URL('./room.css',import.meta.url).href;
  document.head.append(stylesheet);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvasHost = node('div','cb-floor',container);
  const labels = node('div','cb-names',container);
  labels.setAttribute('aria-hidden','true');
  const alternative = node('div','cb-flat',container);
  alternative.hidden = true;
  const names = new Map();
  let scene, ctx, positions=[], failed=false, disposed=false, visible=true;
  let roomId, lastDone = new Set(), firstFrame=true;
  function showNames(points=positions) {
    positions=points;
    if (!ctx || !positions.length) return;
    const width=labels.clientWidth, height=labels.clientHeight;
    const members = ctx.project.members.filter(m=>m.status!=='archived');
    const active = new Set();
    for (const {id,x,y,visible} of positions) {
      const member=members.find(m=>m.id===id);
      if (!member || !visible) continue;
      active.add(id);
      if(!names.has(id)) names.set(id,node('span','cb-name',labels));
      const label=names.get(id);
      const name = numbers(member.name);
      if (label.textContent!==name) label.textContent=name;
      label.dir='auto';
      label.classList.toggle('cb-lead',id==='gm');
      label.classList.toggle('cb-chosen',id===ctx.selectedId);
      const neighbors=positions.filter(p=>p.id!==id && p.visible && Math.abs(p.y-y)<32);
      const space=Math.min(width/Math.max(2,Math.ceil(Math.sqrt(members.length))),...neighbors.map(p=>Math.abs(p.x-x)));
      const available=Math.min(152,space-8);
      label.style.maxWidth=Math.max(0,available)+'px';
      label.style.left=Math.max(available/2,Math.min(width-available/2,x))+'px';
      label.style.top=Math.max(0,Math.min(y,height-24))+'px';
      label.hidden=available<36 || height<120;
    }
    for (const [id,label] of names) if (!active.has(id)) {
      label.remove();
      names.delete(id);
    }
  }
  function flat() {
    if(!ctx) return;
    const ar=ctx.locale==='ar';
    const prev=alternative.querySelector(':focus')?.dataset.person;
    alternative.replaceChildren();
    node('p','cb-flat-title',alternative).textContent=ar?'فريق المشروع في العرض المبسّط':'Project team in list view';
    for(const m of ctx.project.members.filter(m=>m.status!=='archived')){
      const button=node('button','cb-desk',alternative);
      button.type='button';
      button.dataset.person=m.id;
      button.dir='auto';
      button.textContent=numbers(m.name+' ('+m.role+')');
      button.addEventListener('click',()=>onSelect(m.id));
      if (prev===m.id) button.focus({preventScroll:true});
    }
  }
  function fallback() {
    if (disposed) return;
    failed=true;
    scene?.destroy();
    scene=null;
    canvasHost.hidden=true;
    labels.hidden=true;
    alternative.hidden=false;
    flat();
  }
  function render() {
    if(disposed || !ctx) return;
    if(failed) {flat();return;}
    if(!scene) return;
    const p=ctx.project;
    const changing = roomId!==p.id;
    if (changing && !firstFrame) {
      for (const item of names.values()) item.remove();
      names.clear();
    }
    const snapshot=roomState(p);
    const completed = p.tasks.filter(t=>t.status==='done');
    const newlyApproved = !changing && completed.find(t=>!lastDone.has(t.id));
    if (newlyApproved) {
      snapshot.project.finisherEvent={id:newlyApproved.id+'-'+newlyApproved.updatedAt,
        botId:newlyApproved.ownerId,timestamp:Date.parse(newlyApproved.updatedAt)};
    }
    lastDone=new Set(completed.map(t=>t.id));
    firstFrame=false;
    roomId=p.id;
    scene.setReducedMotion(motion.matches || p.paused);
    scene.update(snapshot);
    scene.select(ctx.selectedId || null);
    showNames();
  }
  function speaking(event) {
    const id = event.detail;
    scene?.setSpeech(id || null, id ? 0.6 : 0);
  }
  motion.addEventListener('change',render);
  window.addEventListener('board:speaker',speaking);
  import('./vendor/three.module.js').then(THREE=>{
    if (disposed) return;
    scene=createStudioScene({THREE,container:canvasHost,reducedMotion:motion.matches,
      onSelect,onPreview,onAnchors:showNames,
      onHover:id=>{ canvasHost.style.cursor=id?'pointer':''; },
      onAction(type,info) {
        if(type==='DRAG_PAIR_FAZA' && info.helperId!==info.targetId) onPair(info.helperId,info.targetId);
      }
    });
    canvasHost.querySelector('canvas')?.addEventListener('webglcontextlost',fallback,{once:true});
    scene.setVisible(visible);
    render();
  }).catch(fallback);
  return {
    update(next) {ctx=next;render();},
    setVisible(next) {visible=next;scene?.setVisible(next);},
    destroy() {
      disposed=true;
      stylesheet.remove();
      motion.removeEventListener('change',render);
      window.removeEventListener('board:speaker',speaking);
      scene?.destroy();
      names.clear();
      canvasHost.remove();
      labels.remove();
      alternative.remove();
    }
  };
}
