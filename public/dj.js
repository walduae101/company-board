import {createArcadeDJ} from './arcade-dj.js';

const paths = {
  music:'M9 18V5l12-3v13 M9 9l12-3 M9 18a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0 M21 15a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0',
  play:'M6 4v16l13-8z', pause:'M8 5v14M16 5v14',
  prev:'M5 5v14M19 5L8 12l11 7z', next:'M19 5v14M5 5l11 7-11 7z',
  close:'M6 6l12 12M6 18L18 6'
};
function icon(name) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  const path=document.createElementNS(ns,'path');
  for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:22,height:22,
    fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round',
    'stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key,value);
  path.setAttribute('d',paths[name]);
  svg.append(path);
  return svg;
}
function element(type,cls,parent) {
  const el=document.createElement(type);
  el.className=cls;
  parent.append(el);
  return el;
}
function button(parent,cls,symbol,handler) {
  const el=element('button',cls,parent);
  el.type='button';
  if (symbol) el.append(icon(symbol));
  el.addEventListener('click',handler);
  return el;
}
function label(el,text) {
  el.title=text;
  el.setAttribute('aria-label',text);
}
function saved(key,fallback,max) {
  try {
    const s=localStorage.getItem('company-board:music:'+key);
    const n=Number(s);
    if(s!==null && Number.isInteger(n) && n>=0 && n<=max) return n;
  } catch {}
  return fallback;
}
function save(key,val) {
  try {localStorage.setItem('company-board:music:'+key,String(val));} catch {}
}
export function clockTime(seconds) {
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
}

export function mountDJ({container,notify}) {
  const stylesheet=document.createElement('link');
  stylesheet.rel='stylesheet';
  stylesheet.href=new URL('./dj.css',import.meta.url).href;
  document.head.append(stylesheet);
  let tracks=[], index=0, volume=saved('volume',40,100), playing=false;
  let player, audio, locale, paused=false, speaking=false, current='';
  const t=(en,ar)=>locale==='ar'?ar:en;
  const dialog=element('dialog','cb-player',document.body);
  dialog.setAttribute('aria-labelledby','cb-music-title');
  const opener=button(container,'cb-dj-open icon-button','music',()=>{
    dialog.showModal();
    const track=list.querySelector('[aria-current="true"]');
    if (track) track.scrollIntoView({block:'nearest'});
  });
  opener.setAttribute('aria-haspopup','dialog');
  const head=element('div','cb-dj-head',dialog);
  const title=element('h2','',head);
  title.id='cb-music-title';
  const close=button(head,'cb-dj-btn','close',()=>dialog.close());
  const now=element('div','cb-dj-now',dialog);
  const song=element('strong','cb-dj-title',now);
  song.dir='auto';
  const status=element('span','cb-dj-state',now);
  status.setAttribute('role','status');
  const controls=element('div','cb-dj-controls',dialog);
  controls.dir='ltr';
  const prev=button(controls,'cb-dj-btn','prev',()=>start(index-1));
  const play=button(controls,'cb-dj-btn cb-dj-main','play',()=>{
    if(playing) {playing=false;player?.enable(false);refresh();}
    else start(index);
  });
  const next=button(controls,'cb-dj-btn','next',()=>start(index+1));
  const volumeRow=element('label','cb-dj-volume',dialog);
  const volumeLabel=element('span','',volumeRow);
  const slider=element('input','',volumeRow);
  slider.type='range';
  slider.min='0';
  slider.max='100';
  slider.value=String(volume);
  slider.dir='ltr';
  const percent=element('span','',volumeRow);
  percent.dir='ltr';
  percent.textContent=volume+'%';
  slider.addEventListener('input',()=>{
    volume=slider.valueAsNumber;
    percent.textContent=volume+'%';
    save('volume',volume);
    player?.setVolume?.(volume*0.006);
  });
  const list=element('div','cb-dj-list',dialog);
  const credit=element('div','cb-dj-credit',dialog);

  function refresh() {
    const track=tracks[index];
    const visible=playing && !paused;
    opener.classList.toggle('cb-dj-active',visible);
    label(opener,t('Studio music','موسيقى الاستوديو')+(visible?' — '+track?.title:''));
    song.textContent=track?.title ?? t('Studio synth','موسيقى الاستوديو');
    status.textContent=paused?t('Project paused','المشروع متوقف مؤقتًا'):
      visible?t('Playing','قيد التشغيل'):t('Paused','متوقف');
    play.replaceChildren(icon(visible?'pause':'play'));
    label(play,visible?t('Pause music','إيقاف الموسيقى مؤقتًا'):t('Play music','تشغيل الموسيقى'));
    prev.disabled=next.disabled=paused||tracks.length<2;
    play.disabled=paused;
    slider.disabled=!tracks.length;
    [...list.children].forEach((row,i)=>{
      row.setAttribute('aria-current',String(index===i));
      row.disabled=paused;
    });
  }

  function onChange(change) {
    if(change.index>=0 && change.index<tracks.length){
      index=change.index;
      save('index',index);
    }
    if(change.status==='playing') playing=true;
    if(['blocked','error'].includes(change.status)) {
      playing=false;
      notify(t('Music could not start. Check the audio device and try again.',
        'تعذّر تشغيل الموسيقى. تأكد من جهاز الصوت وجرّب مرة ثانية.'));
    }
    refresh();
  }
  async function start(chosen) {
    if(paused) return;
    try {
      const target=tracks.length ? (chosen + tracks.length) % tracks.length : 0;
      audio ??= new AudioContext();
      if(audio.state==='suspended') await audio.resume();
      if(paused || audio.state==='closed') return;
      if(!player) {
        player=createArcadeDJ(audio,{tracks,index:target,level:volume*0.006,onChange});
        player.duck(speaking);
      } else if(target!==index) player.select?.(target);
      index=target;
      playing=true;
      player.enable(true);
      refresh();
    } catch {
      playing=false;
      refresh();
      notify(t('Audio is unavailable in this browser.','الصوت غير متاح في هذا المتصفح.'));
    }
  }
  function duck(event) {
    speaking=Boolean(event.detail);
    player?.duck(speaking);
  }
  window.addEventListener('board:speaking',duck);
  function update(context) {
    paused=context.project.paused;
    player?.update({project:{},voiceRadio:{djMode:'CHILL'}},paused);
    const key=context.locale+JSON.stringify(context.tracks.map(track=>track.id));
    if (key!==current) {
      locale=context.locale;
      tracks=context.tracks;
      if(!current) index=saved('index',0,tracks.length-1);
      current=key;
      dialog.dir=locale==='ar'?'rtl':'ltr';
      title.textContent=t('Studio music','موسيقى الاستوديو');
      label(close,t('Close music player','إغلاق مشغل الموسيقى'));
      label(prev,t('Previous track','المقطع السابق'));
      label(next,t('Next track','المقطع التالي'));
      volumeLabel.textContent=t('Volume','الصوت');
      label(slider,volumeLabel.textContent);
      credit.textContent=tracks.length ? t('Company Board soundtrack, created with Suno.',
        'موسيقى Company Board أُنشئت باستخدام Suno.') : '';
      list.replaceChildren();
      tracks.forEach((track,i)=>{
        const row=button(list,'cb-dj-row',null,()=>start(i));
        const ix=element('span','cb-dj-num',row);
        ix.textContent=String(i+1);
        const name=element('bdi','',row);
        name.textContent=track.title;
        const time=element('span','cb-dj-time',row);
        time.dir='ltr';
        time.textContent=clockTime(track.duration);
      });
    }
    refresh();
  }
  return {update,destroy(){
    window.removeEventListener('board:speaking',duck);
    player?.dispose();
    audio?.close().catch(()=>{});
    dialog.remove();
    opener.remove();
    stylesheet.remove();
  }};
}
