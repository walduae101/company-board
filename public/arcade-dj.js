// Four original 16-step patterns. All nodes belong to the shared browser AudioContext.
const patterns = {
  CHILL:   {bpm:82,  bass:[43,38,40,36], tune:[67,0,0,0,71,0,69,0,0,0,62,0,64,0,0,0]},
  COMBO:   {bpm:116, bass:[38,41,43,36], tune:[62,0,65,67,0,69,0,72,69,0,67,0,65,62,0,60]},
  BOSS:    {bpm:152, bass:[33,33,34,32], tune:[57,69,57,64,58,65,58,70,57,69,57,64,56,68,63,60]},
  VICTORY: {bpm:136, bass:[36,40,43,48], tune:[60,64,67,72,0,72,0,76,79,0,0,0,84,0,0,0]}
};
const pitch = midi => 440 * 2 ** ((midi-69)/12);
function createSynth(audio) {
  const out = audio.createGain(), nodes = new Set();
  out.gain.value = 0;
  out.connect(audio.destination);
  let interval, next = 0, step = 0, mode = 'CHILL', normal = mode;
  let enabled = false, paused = false, ducked = false, stinger = false;
  const hiss = audio.createBuffer(1, Math.ceil(audio.sampleRate*.085), audio.sampleRate);
  const channel = hiss.getChannelData(0);
  for (let i=0;i<channel.length;i++) channel[i] = Math.random()*2-1;

  function volume() {
    const now = audio.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setTargetAtTime(!enabled || paused ? 0 : ducked ? .035 : .34, now, ducked ? .009 : .06);
  }
  function play(wave,frequency,level,when,length,end=0) {
    const voice = wave === 'clap' ? audio.createBufferSource() : audio.createOscillator();
    const env = audio.createGain();
    if (wave === 'clap') voice.buffer = hiss;
    else {
      voice.type = wave;
      voice.frequency.setValueAtTime(frequency,when);
      if (end) voice.frequency.exponentialRampToValueAtTime(end,when+length);
    }
    env.gain.setValueAtTime(.0001,when);
    env.gain.exponentialRampToValueAtTime(level,when+.005);
    env.gain.exponentialRampToValueAtTime(.0001,when+length);
    voice.connect(env).connect(out);
    nodes.add(voice);
    voice.onended = () => { nodes.delete(voice); voice.disconnect(); env.disconnect(); };
    voice.start(when);
    voice.stop(when+length+.005);
  }
  function tick() {
    if (!enabled || paused || audio.state !== 'running') return;
    if (next < audio.currentTime) next = audio.currentTime+.02;
    while (next < audio.currentTime+.12) {
      const {bpm,bass,tune} = patterns[mode], i = step%16, beat = 15/bpm;
      const battle = mode==='BOSS', groove = mode==='COMBO';
      const t = next + (!battle && i%2 ? beat*.09 : 0);
      if (i%4===0 || (groove && [3,10,15].includes(i))) {
        play('sine',146,.35,t,.135,40);
        play('triangle',pitch(bass[Math.floor(i/4)]),.29,t+.012,beat*3.4);
      }
      if (i===4 || i===12 || (groove && [6,14].includes(i))) {
        play('clap',0,.085,t,.08);
        if (groove) play('clap',0,.055,t+.027,.048);
      }
      if (i%4===2) play('clap',0,.029,t,.027);
      if (tune[i]) {
        play(battle ? 'square' : 'triangle',pitch(tune[i]),battle ? .065 : .16,t,beat*(battle ? 1 : 2.7));
        if (mode==='VICTORY') play('triangle',pitch(tune[i]-12),.13,t+.02,beat*3);
      }
      next+=beat;
      if (++step===16) {
        step=0;
        if (stinger) { stinger=false; mode=normal; }
      }
    }
  }
  function reset() {
    clearInterval(interval);
    for (const source of nodes) { source.stop(); source.disconnect(); }
    nodes.clear();
    next=step=0;
    volume();
    if (enabled && !paused) { tick(); interval=setInterval(tick,40); }
  }
  return {
    enable(value) {
      if (enabled===value) return;
      enabled=value;
      stinger=false;
      mode=normal;
      reset();
    },
    update(state,blocked,finish=false) {
      const selected = state?.voiceRadio?.djMode;
      normal = state?.bossFight?.active || selected==='BOSS' ? 'BOSS'
        : state?.project?.combo>=3 || selected==='COMBO' ? 'COMBO' : 'CHILL';
      if (finish && enabled && !blocked) stinger=true;
      if (blocked) stinger=false;
      const current=stinger ? 'VICTORY' : normal;
      if (mode===current && paused===blocked) return;
      paused=blocked;
      mode=current;
      reset();
    },
    duck(value) {
      if (ducked===value) return;
      ducked=value;
      volume();
    },
    dispose() {
      enabled=false;
      reset();
      out.disconnect();
    }
  };
}


// Only a user gesture can start playback. The original synth is kept for
// portable builds that have no bundled music pack. No third-party stream.
export function createArcadeDJ(audio,options={}){
  const tracks=options.tracks||[];
  if(!tracks.length||typeof Audio!=='function'||typeof audio.createMediaElementSource!=='function')
    return createSynth(audio);
  const player=new Audio();
  player.preload='none';
  const input=audio.createMediaElementSource(player),gain=audio.createGain();
  input.connect(gain);gain.connect(audio.destination);
  let index=-1,paused=false,ducked=false,enabled=false,disposed=false,ticket=0,failed=0;
  let level=Math.max(0,Math.min(.6,options.level??.24));
  const report=(status)=>options.onChange?.({index,track:tracks[index],status});
  function volume(){
    const now=audio.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(!enabled||paused?0:level*(ducked ? .12 : 1),now,ducked ? .012 : .095);
  }
  function sync(){
    volume();
    const serial=++ticket;
    if(!enabled||paused||disposed){player.pause();report('paused');return}
    let call;
    try{call=player.play()}catch{failedTrack();return}
    Promise.resolve(call).then(()=>{
      if(serial===ticket&&enabled&&!paused&&!disposed){failed=0;report('playing')}
    }).catch(err=>{
      if(serial!==ticket||disposed||err.name==='AbortError')return;
      if(err.name==='NotAllowedError'){enabled=false;volume();report('blocked');return}
      if(!player.error)failedTrack();
    });
  }
  function choose(n){
    if(disposed||!Number.isInteger(n))return;
    ++ticket;player.pause();
    index=(n%tracks.length+tracks.length)%tracks.length;
    player.src='/api/dj/'+encodeURIComponent(tracks[index].id);
    report('selected');sync();
  }
  function failedTrack(){
    if(disposed||!enabled||paused)return;
    if(++failed>=Math.min(tracks.length,3)){enabled=false;volume();player.pause();report('error');return}
    choose(index+1);
  }
  player.onended=()=>{if(enabled&&!disposed)choose(index+1)};
  player.onerror=failedTrack;
  choose(Number.isInteger(options.index)?options.index:0);
  return {
    enable(value){enabled=!!value;if(enabled)failed=0;sync()},
    update(_state,blocked){if(paused!==!!blocked){paused=!!blocked;sync()}},
    duck(value){if(ducked!==!!value){ducked=!!value;volume()}},
    select(n){failed=0;choose(Number(n))},
    setVolume(value){if(Number.isFinite(value)){level=Math.min(.6,Math.max(0,value));volume()}},
    current:()=>({index,level,enabled,paused,ducked}),
    dispose(){
      disposed=true;enabled=false;++ticket;player.onended=player.onerror=null;player.pause();
      player.removeAttribute('src');player.load();input.disconnect();gain.disconnect();
    }
  };
}
