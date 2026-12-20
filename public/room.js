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

// Reference seats use the current Team order. A temporarily hidden desk must
// never reassign another person's number, even while the table is moving.
export function seatLabels(members,points,width,height,measure,lineHeight) {
  const names=members.map(member=>numbers(member.name).trim());
  const first=names.map(name=>name.split(/\s+/u,1)[0]);
  const visible=points.filter(p=>p.visible && members.some(m=>m.id===p.id));
  return visible.map(({id,x,y})=>{
    const index=members.findIndex(m=>m.id===id);
    const neighbors=visible.filter(p=>p.id!==id && Math.abs(p.y-y)<lineHeight);
    const space=Math.min(width/Math.max(2,Math.ceil(Math.sqrt(members.length))),...neighbors.map(p=>Math.abs(p.x-x)));
    const available=Math.min(152,space-8);
    // A numeric nickname must not look like somebody else's seat.
    const fits=name=>!/^\d+$/.test(name) && Math.ceil(measure(name))+18<=available;
    const whole=names[index], short=first[index];
    const full=names.indexOf(whole)===names.lastIndexOf(whole) && fits(whole);
    const brief=first.indexOf(short)===first.lastIndexOf(short) && fits(short);
    const numbered=!full && !brief;
    const text=full?whole:brief?short:String(index+1);
    const size=numbered?Math.max(24,Math.ceil(measure(text))+4):available;
    const left=Math.max(size/2,Math.min(width-size/2,x));
    const top=Math.max(0,Math.min(y,height-lineHeight));
    return {id,text,numbered,width:size,left,top};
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
  const probe=document.createElement('canvas').getContext('2d');
  function showNames(points=positions) {
    positions=points;
    if (!ctx) return;
    const width=labels.clientWidth, height=labels.clientHeight;
    const members=ctx.project.members.filter(m=>m.status!=='archived');
    const font=getComputedStyle(labels);
    if (probe) probe.font=font.fontWeight+' '+font.fontSize+' '+font.fontFamily;
    const measure=name=>probe?probe.measureText(name).width:name.length*parseFloat(font.fontSize);
    const lineHeight=Math.ceil(parseFloat(font.lineHeight)||parseFloat(font.fontSize)*1.5)+2;
    labels.classList.toggle('cb-tight',height<360 && members.length>16);
    const seats=seatLabels(members,positions,width,height,measure,lineHeight);
    const active=new Set();
    for (const {id,text,numbered,width:size,left,top} of seats) {
      active.add(id);
      if(!names.has(id)) names.set(id,node('span','cb-name',labels));
      const label=names.get(id);
      if (label.textContent!==text) label.textContent=text;
      label.dir='auto';
      label.classList.toggle('cb-seat',numbered);
      label.classList.toggle('cb-lead',id==='gm');
      label.classList.toggle('cb-chosen',id===ctx.selectedId);
      label.style.maxWidth=size+'px';
      label.style.left=left+'px';
      label.style.top=top+'px';
      label.hidden=height<lineHeight || width<size;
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
  stylesheet.addEventListener('load',()=>{ if(!disposed) showNames(); },{once:true});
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
