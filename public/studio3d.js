// Company Board. Original Y-up miniature set. All props are procedural, in console units.
export function createStudioScene({ THREE: T, container, onSelect, onHover, onAnchors, reducedMotion, onAction, onPreview }) {
  const halfPi = Math.PI / 2, tau = 2 * Math.PI, elevation = .58;
  const sin = Math.sin(elevation), cos = Math.cos(elevation);
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'pinch-zoom' });
  // Shallow orthographic stage: keep the pilots clear, with haze behind the deck.
  canvas.style.background = 'radial-gradient(ellipse at 50% 53%, #2757aaa6 24%, #19367988 62%, transparent 86%)';
  container.append(canvas);

  const scene = new T.Scene();
  let cameraDistance=40;
  const camera = new T.OrthographicCamera(-10, 10, 6, -6, .1, 100);
  camera.position.set(0, sin*cameraDistance, cos*cameraDistance);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const key = new T.DirectionalLight(0xffefcd, 2.31);
  key.position.set(-5, 8, 4);
  const edge = new T.DirectionalLight(0x63bcff, 2.13);
  edge.position.set(4, 3, -5);
  scene.add(key, edge, new T.HemisphereLight(0xe0ebff, 0x6771ef, 1.28));

  // Move the bevel's vertices to the surface of a rounded cuboid. The central
  // quad of each face stays flat, so the edge normals meet without seams.
  function rounded(rx, ry, rz, cuts = 5) {
    const g = new T.BoxGeometry(1, 1, 1, cuts, cuts, cuts);
    const { position, normal } = g.attributes;
    const p = new T.Vector3(), d = new T.Vector3(), core = new T.Vector3(.5-rx, .5-ry, .5-rz);
    const radius = new T.Vector3(rx, ry, rz);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      const side = new T.Vector3(Math.sign(p.x), Math.sign(p.y), Math.sign(p.z));
      d.copy(p).addScaledVector(side, -.5 / cuts).normalize();
      p.copy(core).multiply(side).add(d.clone().multiply(radius));
      position.setXYZ(i, p.x, p.y, p.z);
      d.divide(radius).normalize();
      normal.setXYZ(i, d.x, d.y, d.z);
    }
    return g;
  }
  function crownRim() {
    const g = new T.CylinderGeometry(.56, .45, .44, 10, 1, true);
    const p = g.attributes.position;
    for (let i = 0; i < 11; i++) p.setY(i, i % 2 ? -.04 : .29);
    g.computeVertexNormals();
    return g;
  }
  const deckCurve = .555;
  function deckOutline() {
    const g = new T.CylinderGeometry(1, .987, 1, 72);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      for (const axis of [0, 2]) {
        const v = p.getComponent(i, axis);
        p.setComponent(i, axis, Math.sign(v) * Math.pow(Math.abs(v), deckCurve));
      }
    }
    g.computeVertexNormals();
    for (let i = 0; i < p.count; i++)
      g.attributes.uv.setXY(i, .5 + p.getX(i)*.5, .5 - p.getZ(i)*.5);
    return g.scale(.5, 1, .5);
  }
  const geo = {
    shell: rounded(.19, .25, .28), slab: rounded(.085, .34, .18, 3),
    face: rounded(.18, .32, .4), soft: rounded(.32, .32, .32, 3),
    box: new T.BoxGeometry(), ball: new T.SphereGeometry(.5, 10, 7),
    dome: new T.SphereGeometry(.5, 22, 13),
    capsule: new T.CapsuleGeometry(.5, .25, 4, 18).scale(1, .8, 1),
    disk: new T.CylinderGeometry(.5, .5, 1, 32),
    peg: new T.CylinderGeometry(.5, .5, 1, 10),
    cone: new T.ConeGeometry(.5, 1, 24),
    taper: new T.CylinderGeometry(.5, .38, 1, 20),
    ring: new T.TorusGeometry(.5, .052, 5, 24),
    thin: new T.TorusGeometry(.5, .008, 4, 44),
    smile: new T.TorusGeometry(.5, .1, 5, 12, Math.PI),
    gem: new T.OctahedronGeometry(.5), rim: crownRim(), deck: deckOutline(),
    plane: new T.PlaneGeometry(1, 1).rotateX(-halfPi),
    beam: new T.CylinderGeometry(.206,.5,1,24,1,true)
  };
  const maps = [];
  function texture(size, paint) {
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = size;
    paint(sheet.getContext('2d'), size);
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
    maps.push(map);
    return map;
  }
  const grid = texture(1024, (c, n) => {
    c.translate(n/2,n/2);
    const gradient = c.createRadialGradient(0,0,0,0,0,n*.61);
    gradient.addColorStop(0,'#263b68');
    gradient.addColorStop(.64,'#142347');
    gradient.addColorStop(1,'#0b152e');
    c.fillStyle = gradient;
    c.fillRect(-n/2,-n/2,n,n);
    c.rotate(Math.PI/4);
    c.strokeStyle = '#659fde49';
    c.lineWidth = 1.6;
    c.beginPath();
    for (let i = -704; i <= 704; i += 64) {
      c.moveTo(i,-728); c.lineTo(i,728);
      c.moveTo(-728,i); c.lineTo(728,i);
    }
    c.stroke();
    c.fillStyle = '#7deeff66';
    for (let x=-640;x<=640;x+=128) for (let z=-640;z<=640;z+=128) {
      c.fillRect(x-6,z-1.25,12,2.5);
      c.fillRect(x-1.25,z-6,2.5,12);
    }
    c.strokeStyle = '#53bcfa66';
    c.lineWidth=2.25;
    c.setLineDash([10,13]);
    c.beginPath(); c.arc(0,0,164,0,tau); c.stroke();
    c.setLineDash([]);
    c.lineWidth=1.3;
    c.beginPath(); c.arc(0,0,158,0,tau); c.stroke();
  });
  // Sadu-inspired geometric weave. Drawn once, with a high-contrast selvedge
  // that stays legible behind the command station even at phone resolution.
  const weave = texture(512,(c,n)=>{
    c.fillStyle='#660f32'; c.fillRect(0,0,n,n);
    const bands=['#ffbe53','#170f2d','#f25739','#a21742','#f4ce85','#311032'];
    for (let turn=0;turn<4;turn++) {
      c.translate(n,0); c.rotate(halfPi);
      bands.forEach((color,i)=>{
        c.fillStyle=color; c.fillRect(i*6,i*6,n-12*i,6);
      });
      for(let j=0;j<12;j++){
        c.save(); c.translate(58+j*36,54); c.rotate(Math.PI/4);
        c.fillStyle=j%2?'#ffd89c':'#fa563b'; c.fillRect(-12,-12,24,24);
        c.fillStyle='#241331'; c.fillRect(-6,-6,12,12); c.restore();
      }
      c.fillStyle='#f5aa47'; c.fillRect(70,76,n-140,4);
    }
    c.fillStyle='#f4c68129';
    for(let i=0;i<n;i+=4)c.fillRect(0,i,n,1);
  });
  const radarMap = texture(512,()=>{});
  let radarKey='';
  function refreshRadar(state) {
    const files=Array.isArray(state.recentChangedFiles) ? state.recentChangedFiles.slice(-8) : [];
    const marks=files.map(f=>String(f?.status ?? '').trim()[0] || 'M');
    const preview=!!state.project?.previewUrl;
    const key=JSON.stringify([marks,preview]);
    if(key===radarKey)return;
    radarKey=key;
    const c=radarMap.image.getContext('2d');
    c.save(); c.scale(1,2);
    c.fillStyle='#071a39'; c.fillRect(0,0,512,256);
    c.lineWidth=2; c.strokeStyle='#153f61'; c.beginPath();
    for(let x=0;x<512;x+=32){c.moveTo(x,0);c.lineTo(x,256);}
    for(let y=0;y<256;y+=32){c.moveTo(0,y);c.lineTo(512,y);}
    c.stroke();
    c.translate(133,128);
    c.strokeStyle='#23afa9'; c.lineWidth=4;
    for(const r of [41,72,104]){c.beginPath();c.arc(0,0,r,0,tau);c.stroke();}
    c.fillStyle='#30f5bf34'; c.beginPath();c.moveTo(0,0);c.arc(0,0,102,-1.33,-.28);c.fill();
    c.fillStyle='#cefff8'; c.beginPath();c.arc(0,0,7,0,tau);c.fill();
    for(let i=0;i<marks.length;i++){
      const a=i*2.39-.55,r=42+(i*19)%51;
      c.fillStyle=marks[i]==='D'?'#ff6577':marks[i]==='A'?'#47ffd9':'#ffc13d';
      c.beginPath();c.arc(Math.cos(a)*r,Math.sin(a)*r,9,0,tau);c.fill();
      c.fillRect(147, -84+i*23, 13,13);
      c.fillRect(176, -83+i*23,88+(i*39)%89,11);
    }
    if(preview || !marks.length) {
      c.fillStyle=preview?'#ffe357':'#6ceae3'; c.beginPath();
      c.moveTo(212,-46);c.lineTo(287,0);c.lineTo(212,46);c.closePath();c.fill();
    }
    c.restore(); radarMap.needsUpdate=true;
  }
  const visor = texture(128, (c, n) => {
    const blue = c.createLinearGradient(0,0,n*.4,n);
    blue.addColorStop(0,'#ffffff');
    blue.addColorStop(.44,'#bac6ee');
    blue.addColorStop(.48,'#7787ad');
    blue.addColorStop(1,'#5974a7');
    c.fillStyle = blue; c.fillRect(0,0,n,n);
    c.fillStyle = '#ffffff1a';
    for (let y = 0; y < n; y += 7) c.fillRect(0,y,n,1);
  });
  // Phong highlights keep the enamel readable at small sizes, without an HDR map.
  const contact = texture(128, (c,n) => {
    const occlusion = c.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);
    occlusion.addColorStop(0, '#fff');
    occlusion.addColorStop(.57, '#ffffffed');
    occlusion.addColorStop(.73, '#ffffff88');
    occlusion.addColorStop(1, '#ffffff00');
    c.fillStyle = occlusion; c.fillRect(0,0,n,n);
  });
  const haloMap = texture(128, (c,n) => {
    const light = c.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);
    light.addColorStop(0, '#ffffffdf');
    light.addColorStop(.21, '#ffffff6a');
    light.addColorStop(.6, '#ffffff1f');
    light.addColorStop(1, '#ffffff00');
    c.fillStyle = light; c.fillRect(0,0,n,n);
  });
  const enamel = new T.MeshPhongMaterial({ specular: 0x69659b, shininess: 51 });
  const finishes = {
    paint: enamel,
    beam: new T.MeshBasicMaterial({ transparent: true, opacity: .244, depthWrite: false, blending:T.AdditiveBlending }),
    haze: new T.MeshBasicMaterial({
      map: haloMap, transparent: true, depthWrite: false, blending: T.AdditiveBlending
    }),
    shade: new T.MeshBasicMaterial({ map: contact, transparent: true, opacity: .82, depthWrite: false }),
    light: new T.MeshBasicMaterial(),
    metal: new T.MeshPhongMaterial({ specular: 0xffe3ab, shininess: 32, side: T.DoubleSide }),
    glass: new T.MeshPhongMaterial({ transparent: true, depthWrite: false, opacity: .28, specular: 0xe3ffff, shininess: 22 }),
    grid: new T.MeshBasicMaterial({ map: grid }),
    weave: new T.MeshBasicMaterial({ map: weave }),
    radar: new T.MeshBasicMaterial({ map: radarMap }),
    screen: new T.MeshPhongMaterial({ map: visor, specular: 0x394689, shininess: 67 })
  };
  const colors = {
    navy: 0x142151, ink: 0x09132c, steel: 0x304076, rail: 0x435393,
    gold: 0xffc433, sun: 0xff9926, mint: 0x2afbcc, coral: 0xff4261,
    sky: 0x39cffe, iris: 0x8258f4, snow: 0xffffff, aqua: 0xa6fffe,
    rose: 0xff8e9a, sand: 0xd58a50, paper: 0xfff1d7
  };
  const tint = (value, fallback) => /^#[\da-f]{6}$/i.test(value) ? value : fallback;
  const rig = new T.Group();
  function joint(parent, name, x = 0, y = 0, z = 0) {
    const part = new T.Object3D();
    part.name = name;
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  function shape(parent, kind, color, x, y, z, w, h = w, depth = w, finish = 'paint') {
    const piece = joint(parent, kind, x, y, z);
    piece.scale.set(w, h, depth);
    piece.userData.draw = { kind, finish, color: new T.Color(colors[color] ?? color) };
    return piece;
  }
  function hoop(parent, color, y, diameter, finish = 'light') {
    const ring = shape(parent, 'thin', color, 0, y, 0, diameter, diameter, diameter, finish);
    ring.rotation.x = -halfPi;
    return ring;
  }
  const batches = new Map();
  // A single GPU draw for each shared geometry/finish, independent of staff count.
  function collect() {
    for (const bucket of batches.values()) bucket.parts.length = 0;
    rig.traverse(part => {
      const data = part.userData.draw;
      if (!data) return;
      const key = data.kind + '/' + data.finish;
      if (!batches.has(key)) batches.set(key, { parts: [] });
      batches.get(key).parts.push(part);
    });
    for (const bucket of batches.values()) {
      const { parts, mesh } = bucket;
      if (!parts.length) { mesh.visible = false; continue; }
      if (!mesh || parts.length > mesh.instanceMatrix.count) {
        if (mesh) { scene.remove(mesh); mesh.dispose(); }
        const { kind, finish } = parts[0].userData.draw;
        const count = Math.pow(2, Math.ceil(Math.log2(parts.length)));
        const next = new T.InstancedMesh(geo[kind], finishes[finish], count);
        next.instanceMatrix.setUsage(T.DynamicDrawUsage);
        next.frustumCulled = false;
        next.name = kind + '/' + finish;
        // Draw the deck front-to-back so already hidden layers fail the depth test.
        if (kind === 'deck') next.renderOrder = finish === 'grid' ? 1 : finish === 'light' ? 2 : 3;
        scene.add(next);
        bucket.mesh = next;
      }
      bucket.mesh.visible = true;
      bucket.mesh.count = parts.length;
      parts.forEach((part, i) => bucket.mesh.setColorAt(i, part.userData.draw.color));
      bucket.mesh.instanceColor.needsUpdate = true;
    }
  }
  function draw() {
    theatreFrame();
    rig.updateMatrixWorld();
    for (const { parts, mesh } of batches.values()) {
      if (!parts.length) continue;
      let count=0;
      // Suppressed effects keep their rig but do not consume GPU triangles.
      for (const part of parts) {
        const m=part.matrixWorld.elements;
        if (m[0]*m[0]+m[1]*m[1]+m[2]*m[2]<1e-10) continue;
        mesh.setMatrixAt(count,part.matrixWorld);
        mesh.setColorAt(count++,part.userData.draw.color);
      }
      mesh.count=count;
      mesh.visible=count>0;
      mesh.instanceColor.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }
  const deck = joint(rig, 'Floating flight deck');
  shape(deck, 'deck', 'ink', 0,-.375,0, 1.947,.351,1.947);
  shape(deck, 'deck', 'sky', 0,-.247,0, 1.995,.135,1.995, 'light');
  shape(deck, 'deck', 'steel', 0,-.13,0, 2,.14,2);
  shape(deck, 'deck', 'sky', 0,-.058,0, 1.961,.086,1.961,'light');
  shape(deck, 'deck', 'snow', 0,-.045,0, 1.947,.085,1.947,'grid');
  const sides = [-1, 1];

  function cup(parent,x,y,z,size=1) {
    const mug = joint(parent,'Karak',x,y,z);
    mug.scale.setScalar(size);
    shape(mug,'taper','paper',0,0,0,.53,.593,.53);
    shape(mug,'disk',0xa74d25,0,.301,0,.46,.021,.46);
    shape(mug,'disk','sun',0,.104,0,.509,.071,.509);
    shape(mug,'ring','gold',.261,.009,0,.299,.33,.479,'metal');
    shape(mug,'gem','sun',0,-.036,.244,.159,.186,.042,'light');
    for (const side of sides) {
      const vapour = shape(mug,'smile','paper',side*.071,.482,0,.197,.093,.127,'light');
      vapour.rotation.z = side*halfPi;
    }
    return mug;
  }
  const tea = joint(rig, 'Karak corner');
  const theatre = joint(rig, 'Arcade display');
  const mat = joint(rig, 'Studio weave');
  const panelHit = new T.Mesh(geo.box,enamel);
  const screenFace = joint(theatre, 'Viewer',0,1.675,0);
  function furnishing() {
    shape(mat,'slab','coral',0,.002,0,5.574,.021,5.72);
    shape(mat,'plane','snow',0,.016,0,5.511,1,5.676,'weave');
    for (const side of sides)
      for (let i=-7;i<=7;i++)
        shape(mat,'box',i%2 ? 'gold':'paper',i*.346,.014,side*2.93,.149,.023,.283,'light');
    screenFace.rotation.x = -.34;
    shape(theatre,'plane','ink',0,.015,0,5.27,1,2.06,'shade');
    shape(theatre,'slab','steel',0,.166,0,3.908,.291,1.23);
    shape(theatre,'slab','sky',0,.266,0,3.705,.125,1.114,'light');
    for (const side of sides) {
      shape(theatre,'peg','steel',side*1.291,.574,0,.211,.919,.211);
      shape(screenFace,'slab','gold',side*2.292,0,.022,.111,.82,.36,'metal');
    }
    shape(screenFace,'face','steel',0,0,0,4.61,2.57,.364);
    shape(screenFace,'face','mint',0,0,.155,4.368,2.383,.148,'light');
    shape(screenFace,'face','ink',0,0,.214,4.286,2.27,.169,'screen');
    shape(screenFace,'plane','snow',0,0,.312,3.539,1,1.779,'radar').rotation.x=halfPi;
    panelHit.scale.set(4.666,2.603,.533);
    panelHit.userData.preview = true;
    screenFace.add(panelHit);
    shape(tea,'plane','ink',0,.023,0,4.42,1,2.12,'shade');
    shape(tea,'slab',0x5b233d,0,.313,0,3.51,.53,1.288);
    shape(tea,'slab','gold',0,.592,0,3.613,.171,1.31,'metal');
    shape(tea,'slab',0x973d36,0,.687,0,3.571,.131,1.254);
    for (let i=-3;i<=3;i++) shape(tea,'gem',i%2?'sun':'paper',i*.418,.339,.651,.261,.316,.044,'light');
    for (const x of [-1.25,1.25]) cup(tea,x,.958,.114,.681);
    const pot = joint(tea,'Brass dallah',0,.779,-.071);
    shape(pot,'dome','gold',0,.487,0,1.026,1.056,.964,'metal');
    shape(pot,'taper','sun',0,1.013,0,.581,.414,.611,'metal');
    shape(pot,'disk','gold',0,1.234,0,.901,.111,.848,'metal');
    shape(pot,'cone','gold',0,1.419,0,.819,.362,.809,'metal');
    shape(pot,'ball','sun',0,1.632,0,.212,.29,.211,'metal');
    shape(pot,'ring','gold',.453,.758,0,.622,.726,1.888,'metal');
    const pour = joint(pot,'Spout',-.577,.883,0);
    pour.rotation.z = .924;
    shape(pour,'cone','gold',0,0,0,.329,1.121,.329,'metal');
    shape(pour,'cone','sun',-.102,.468,0,.174,.478,.157,'metal').rotation.z = -.73;
  }
  furnishing();
  const sweep = joint(screenFace,'Radar sweep',-.847,0,.327);
  shape(sweep,'box','mint',.346,0,0,.696,.039,.038,'light');

  function ghutra(mount, agal) {
    shape(mount,'dome','snow',0,-.107,-.031,1.951,.649,1.46);
    shape(mount,'slab','snow',0,-.017,.287,1.89,.229,.843);
    for (const side of sides) {
      const fold = joint(mount,'Fold',side*.894,-.659,-.017);
      fold.rotation.z = side*.172;
      shape(fold,'soft','paper',0,0,0,.346,1.509,1.123);
      shape(fold,'soft','snow',side*.067,-.329,.228,.199,1.05,.598);
      shape(fold,'soft','snow',side*.069,-.587,-.322,.229,1.071,.566);
    }
    for (const y of [.058,.166]) {
      const ring = shape(mount,'ring',agal,0,y,0,1.501,1.172,1.021,agal==='ink'?'paint':'light');
      ring.rotation.x=-halfPi;
    }
  }

  function makeCrown(parent) {
    const crown = joint(parent, 'Crown', 0, .17, 0);
    shape(crown, 'rim', 'gold', 0, .1, 0, 1,1,1, 'metal');
    shape(crown, 'disk', 'sun', 0,-.1,0, .98,.14,.98, 'metal');
    shape(crown, 'disk', 'gold', 0,-.17,0, 1.01,.048,1.01, 'metal');
    for (let i = 0; i < 5; i++) {
      const s = Math.sin(tau*i/5), c = Math.cos(tau*i/5);
      shape(crown, 'ball', 'gold', .56*s,.39,.56*c, .105,.105,.105,'metal');
      shape(crown, 'gem', i ? 'aqua' : 'coral', .472*s,-.075,.472*c, .18,.22,.17,'light');
    }
    crown.rotation.z = -.1;
  }
  function headgear(a, style, y) {
    const mount = joint(a.head, 'Hat', 0, y, -.01);
    const { color, accent } = a;
    if ((a.gm && style === 'crown') || /ghutra|ghotra|agal|kandura/.test(style)) {
      ghutra(mount, a.loot.has('NEON_AGAL') ? 'mint' : 'ink');
      if (a.gm) makeCrown(joint(mount,'Royal',0,.247,0));
    } else if (/shayla|sheila|headset|designer/.test(style)) {
      shape(mount,'soft','navy',0,-.093,0,1.736,.466,1.051);
      for (const side of sides) {
        shape(mount,'soft','navy',side*.963,-.69,-.17,.258,1.61,.993).rotation.z=side*.19;
        shape(mount,'ball',accent,side*.977,-.543,.189,.308);
      }
      shape(mount,'slab',accent,0,.013,.436,1.348,.108,.254);
      shape(mount,'gem','rose',.536,.016,.549,.257,.29,.107,'light');
    } else if (/aviat|goggle|pilot/.test(style)) {
      shape(mount,'slab','ink',0,.043,.377,1.418,.161,.181);
      for (const side of sides) {
        shape(mount,'ring','gold',side*.287,.054,.397,.501,.419,1.011,'metal');
        shape(mount,'ball','sky',side*.287,.054,.393,.46,.411,.189);
      }
    } else if (/back|sport|neon.?cap/.test(style)) {
      mount.rotation.y=-.587;
      shape(mount,'dome',accent,0,-.009,0,1.373,.781,1.236);
      shape(mount,'disk',color,0,-.047,-.421,1.323,.155,1.525);
      shape(mount,'slab','ink',0,.071,.569,.611,.188,.157);
      shape(mount,'ball','rose',0,.39,0,.166);
    } else if (/cyber|circuit|architect/.test(style)) {
      for (const side of sides)
        shape(mount,'soft',accent,side*.436,.037,0,.096,.508,.291,'light').rotation.z=-side*.563;
      shape(mount,'gem','sky',0,.064,.178,.357,.341,.279,'metal');
    } else if (/spark|flash|retro|led/.test(style)) {
      for (const side of sides) {
        shape(mount,'peg','gold',side*.234,.142,0,.074,.493,.074).rotation.z=-side*.678;
        for (const angle of [0,halfPi]) shape(mount,'soft',accent,side*.392,.341,0,.104,.426,.109,'light').rotation.z=angle;
      }
    } else if (/crown|king/.test(style)) {
      makeCrown(mount);
    } else if (/wizard|cone|mage|magic/.test(style)) {
      shape(mount,'disk','iris',0,.03,0,1.45,.095,1.45);
      const cone = joint(mount,'Wizard hat',0,.018,0);
      cone.rotation.z = .2;
      shape(cone,'cone','iris',0,.47,0,1.1,.99,1.1);
      shape(cone,'disk','gold',0,.14,0,1,.095,1,'metal');
      shape(cone,'gem','gold',0,.36,.38,.23,.29,.12,'light');
      shape(cone,'ball','gold',0,.975,0,.16);
    } else if (/detect|noir|fedora|sherlock/.test(style)) {
      mount.rotation.z = .09;
      shape(mount,'disk','sand',0,.015,0,1.54,.085,1.19);
      shape(mount,'soft','sand',0,.18,0,1.02,.42,.88);
      shape(mount,'disk','ink',0,.12,0,1.11,.105,.99);
      shape(mount,'box','paper',-.34,.245,.38,.23,.27,.045).rotation.z = .21;
    } else if (/weld|visor|helmet|hard.?hat/.test(style)) {
      shape(mount,'dome','sun',0,-.024,0,1.34,.67,1.06);
      shape(mount,'slab','gold',0,.02,.13,1.51,.107,1.12);
      shape(mount,'soft','gold',0,.185,0,.153,.32,1);
      shape(mount,'slab','steel',0,.069,.504,1,.288,.125);
      shape(mount,'face','aqua',0,.075,.575,.76,.153,.045,'screen');
    } else if (/beanie|propell|rotor|cap/.test(style)) {
      shape(mount,'dome',accent,0,-.02,0,1.11,.59,.92);
      shape(mount,'disk',color,0,.048,0,1.16,.125,1);
      if (style === 'beanie') { shape(mount,'ball',accent,0,.36,0,.197); return; }
      a.rotor = joint(mount, 'Propeller',0,.413,0);
      shape(a.rotor,'peg','gold',0,-.081,0,.069,.25,.069);
      shape(a.rotor,'ball','coral',0,.01,0,.17);
      for (const side of sides)
        shape(a.rotor,'soft',side === 1 ? 'sky' : 'rose',.354*side,0,0,.61,.063,.215).rotation.x = side*.33;
    } else if (style !== 'none') {
      for (const side of sides) {
        shape(mount,'peg','steel',.21*side,.15,0,.055,.5,.055).rotation.z = -side*.61;
        shape(mount,'ball',accent,.354*side,.35,0,.158,.158,.158,'light');
      }
    }
  }

  function robot(a, avatar) {
    const { body, color, accent, gm, status } = a;
    const type = avatar.bodyType, tv = type === 'tv-head', sphere = type === 'orb', pod = type === 'capsule';
    const width = tv ? 1.89 : sphere ? 1.6 : pod ? 1.46 : 1.64;
    const height = tv ? 1.13 : sphere ? 1.5 : pod ? 1.67 : 1.27;
    const depth = tv ? .96 : sphere ? 1.4 : pod ? 1.23 : 1.07;
    const prop = String(avatar.prop || '').toLowerCase();
    a.head = joint(body, 'Head', 0,1.72,-.13);
    const { head } = a;
    head.rotation.x = -.28;
    shape(head, sphere ? 'dome' : pod ? 'capsule' : 'shell', color,0,0,0,width,height,depth);
    const mask = joint(head, 'Display',0,-.015,depth*.48);
    const fw = sphere ? 1.28 : width*.877, fh = tv ? .855 : .925;
    shape(mask,'face',gm ? 'gold' : accent,0,0,0,fw+.078,fh+.07,.195,'metal');
    shape(mask,'face','ink',0,0,.054,fw,fh,.193,'screen');
    a.eyes = joint(mask,'Expression',tv ? -.09 : 0, .036, .16);
    if (tv) for (const y of [-.14,.14])
      shape(mask,'ball',accent,.665,y,.138,.129);
    for (const side of sides) {
      const ear = joint(head,'Ear',side*width*.484,-.012,0);
      ear.rotation.z = halfPi;
      shape(ear,'peg','steel',0,0,0,.55,.207,.55);
      shape(ear,'peg',accent,0,-side*.108,0,.429,.118,.429);
      shape(ear,'peg',color,0,-side*.18,0,.269,.052,.269);
      if (gm) {
        shape(a.eyes,'soft','gold',side*.354,.022,.005,.705,.56,.105,'metal');
        shape(a.eyes,'soft','ink',side*.354,.022,.054,.65,.499,.105,'screen');
        for (const x of [-.091,.033])
          shape(a.eyes,'slab','sky',side*.354+x,.05,.113,.054,.341,.015,'light').rotation.z = -.55;
      } else if (status === 'BLOCKED') {
        for (const sign of sides)
          shape(a.eyes,'soft','coral',side*.292,.03,.013,.083,.35,.04,'light').rotation.z = sign*.79;
      } else {
        shape(a.eyes,'soft','aqua',side*.29,.03,.01,.185,.385,.071,'light');
        shape(a.eyes,'ball','snow',side*.29-.035,.132,.048,.079,.071,.017,'light');
        shape(mask,'soft','rose',side*.441,-.163,.158,.154,.063,.036,'light');
      }
    }
    const mouth = a.mouth = shape(mask,'smile',gm ? 'gold' : 'snow',tv ? -.085 : 0,-.137,.167,.219,.154,.153,'light');
    mouth.rotation.z = status === 'BLOCKED' ? 0 : Math.PI;
    if(gm)mouth.position.y=-.237;
    a.lip=shape(mask,'ball',gm?'gold':'rose',tv?-.085:0,-.15,.177,.19,.033,.046,'light');
    const roleHat = {Fenrir:'backwards-cap',Orus:'welding',Puck:'detective',Aoede:'shayla',Kore:'cyber',Zephyr:'aviator',Leda:'flash'};
    headgear(a, String(avatar.headwear || avatar.hat || (gm ? 'crown' : roleHat[a.voice]) || 'none').toLowerCase(), height*.444);
    if (/jet|pack|rocket/.test(prop) || a.voice==='Fenrir') for (const side of sides) {
      const tank = joint(body, 'Jetpack',side*.913,1.02,-.57);
      shape(tank,'capsule','steel',0,0,0,.42,1.085,.42);
      shape(tank,'peg',accent,0,.04,0,.44,.49,.44);
      shape(tank,'taper','gold',0,-.554,0,.339,.184,.339);
      shape(tank,'cone','aqua',0,-.754,0,.255,.302,.255,'light').rotation.z = Math.PI;
    }
    shape(body,'shell',color,0,.849,-.126,1.053,.91,.791);
    shape(body,'soft','steel',0,.942,.275,.66,.434,.133);
    shape(body,'gem',accent,0,.97,.363,.202,.28,.09,'light');
    a.arms = [];
    for (const side of sides) {
      shape(body,'soft','steel',side*.35,.374,.057,.418,.35,.601);
      const arm = joint(body,'Arm',side*.708,1.01,.025);
      a.arms.push(arm);
      shape(arm,'ball','steel',0,0,0,.412);
      shape(arm,'soft',color,side*.029,-.092,.246,.378,.36,.619);
      shape(arm,'ball',accent,-side*.049,-.1,.58,.463,.417,.462);
      shape(arm,'ball','snow',-side*.163,-.041,.644,.222,.201,.219);
    }
  }
  function station(a) {
    const { root, gm, color, accent } = a;
    const y = gm ? .51 : .068;
    const trim = gm ? 'gold' : color;
    // Contact patches stay local to moving stations without a second shadow pass.
    shape(root,'plane',0x03062a,.146,.004,.141,5.08,1,4.98,'shade');
    shape(root,'disk','ink',0,.057,0,3.37,.134,3.37);
    shape(root,'disk',trim,0,.139,0,3.311,.084,3.311,'light');
    shape(root,'disk','steel',0,.188 + y/2,0,3.235,y+.038,3.235);
    shape(root,'disk','rail',0,.205+y,0,3.065,.047,3.065);
    hoop(root,trim,.231+y,2.941);
    a.dial = joint(root,'Orbit',0,.24+y,0);
    for (let i=0; i<3; i++) {
      const angle = i*tau/3;
      const notch = shape(a.dial,'box',accent,1.466*Math.sin(angle),0,1.466*Math.cos(angle),.295,.031,.074,'light');
      notch.rotation.y = angle;
    }
    if (gm) {
      for (const side of sides) for (let j = 0; j < 3; j++) {
        const angle = side*(.307+j*.178);
        const vent = shape(root,'slab','gold',1.621*Math.sin(angle),.434,1.621*Math.cos(angle),.105,.229,.03,'light');
        vent.rotation.y = angle;
        vent.rotation.z = -.24;
      }
      shape(root,'gem','gold',0,.44,1.651,.434,.477,.111,'metal');
    }
    const workspace = joint(root,'Workstation',0,y+.227,0);
    shape(workspace,'plane','ink',0,.011,.265,3.54,1,2.644,'shade');
    shape(workspace,'shell','ink',0,.696,-.585,1.452,1.43,.553);
    shape(workspace,'shell',trim,0,.742,-.569,1.369,1.426,.529);
    shape(workspace,'shell','navy',0,.313,-.107,1.484,.41,1.154);
    a.body = joint(workspace,'Pilot');
    const desk = a.desk = joint(workspace,'Console',0,0,.806);
    shape(desk,'slab','steel',0,.245,0,2.082,.465,.684);
    shape(desk,'slab',trim,0,.444,0,2.754,.286,.999);
    shape(desk,'slab','ink',0,.541,.006,2.789,.14,1.002);
    shape(desk,'slab',trim,0,.627,0,2.803,.142,1.02);
    const goldKeys=a.loot.has('GOLD_KEYBOARD');
    shape(desk,'slab',goldKeys?0x8c4818:'navy',0,.708,.008,1.723,.099,.645);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 7; i++) {
        if (row === 2 && (i === 2 || i === 4)) continue;
        const space = row === 2 && i === 3;
        const keyColor = goldKeys ? (i%2?'gold':'sun') : space || i === 6 ? accent : (i+row)%3 ? 'rail' : 'sky';
        shape(desk,'box',keyColor,(i-3)*.213,.768,(row-1)*.163,space ? .602 : .172,.048,.12,'light');
      }
    }
    for (const side of sides) {
      shape(desk,'peg','ink',side*1.089,.705,.031,.297,.059,.297);
      shape(desk,'ball',side > 0 ? accent : 'coral',side*1.089,.757,.031,.215,.14,.215,'light');
    }
    shape(desk,'slab','ink',0,.459,.5,1.14,.147,.054);
    shape(desk,'slab',accent,0,.46,.533,.864,.061,.017,'light');
    a.marker = hoop(root, 'snow', .12, 3.55);
    a.marker.scale.setScalar(a.id === selected ? 3.55 : 0);
  }
  function accessories(a, avatar) {
    const { body, status, accent } = a;
    const prop = String(avatar.prop || '').toLowerCase();
    if (status === 'FIRED') return;
    if (a.gm || /double/.test(prop) || a.voice === 'Fenrir') {
      cup(body,-.971,1.118,.713,.821);
      if (!a.gm && winner?.id!==a.id) cup(body,.971,1.118,.713,.821);
    }
    if (/misbah|bead/.test(prop) || a.voice === 'Orus') {
      for (let i=0; i<11; i++) {
        const p=i*tau/11;
        shape(body,'ball',i%3?'mint':'gold',-.939+.195*Math.cos(p),.996+.357*Math.sin(p),.964,.119,.115,.119,'light');
      }
      shape(body,'taper','gold',-.938,.564,.964,.124,.205,.147,'metal');
    }
    if (/tablet|blueprint/.test(prop) || a.voice === 'Kore') {
      const pad=joint(body,'Blueprint',-.977,1.286,.679);
      pad.rotation.set(-.386,.28,.146);
      shape(pad,'slab','sky',0,0,0,.837,.94,.085,'light');
      shape(pad,'slab','navy',0,0,.051,.771,.876,.042);
      for(let i=0;i<3;i++) shape(pad,'box','aqua',-.021,i*.168-.16,.078,.592-i*.102,.054,.031,'light');
    }
    if (/cloud/.test(prop) || a.voice==='Zephyr') {
      hoop(body,'mint',2.762,1.255);
      for(let i=-1;i<=1;i++) shape(body,'ball','paper',i*.163+.677,2.625-.058*Math.abs(i),-.249,.306);
    }
    if (/spark|roller|flash/.test(prop) || a.voice==='Leda') for(const side of sides) {
      const boot=joint(body,'Wheel thruster',side*.927,.57,-.494);
      shape(boot,'peg','steel',0,0,0,.535,.516,.535);
      shape(boot,'ring','mint',0,0,.313,.406,.406,.791,'light');
      shape(boot,'cone','gold',0,-.398,0,.307,.476,.299,'light').rotation.z=Math.PI;
    }
    if(winner?.id===a.id)return;
    if (status === 'TESTING' || (!['IDLE','AWAY'].includes(status) && /magn|lens|loupe|glass/.test(prop))) {
      const glass = a.lens = joint(body,'Magnifier',1.085,1.529,.723);
      glass.rotation.x = -.31;
      shape(glass,'ring','gold',0,0,0,.797,.797,.797,'metal');
      shape(glass,'disk','aqua',0,0,0,.683,.046,.683,'glass').rotation.x = halfPi;
      shape(glass,'soft','navy',-.201,-.51,0,.158,.421,.16).rotation.z = -.413;
      shape(glass,'soft','snow',-.181,.106,.055,.061,.215,.04,'light').rotation.z = -.513;
    } else if (status === 'IDLE' || status === 'AWAY' || /coffee|mug|cup/.test(prop)) {
      const mug = a.mug = joint(body,'Espresso',.813,1.009,.785);
      shape(mug,'taper','paper',0,0,0,.628,.576,.628);
      shape(mug,'disk','sand',0,.292,0,.535,.022,.535);
      shape(mug,'ring','paper',.311,.036,0,.306,.338,.644);
      shape(mug,'gem',accent,0,-.002,.288,.24,.292,.043,'light');
    } else if (/wrench|spanner/.test(prop)) {
      const wrench = joint(body,'Spanner',.931,1.204,.741);
      wrench.rotation.z = -.406;
      shape(wrench,'peg','paper',0,0,0,.135,.802,.135,'metal');
      shape(wrench,'smile','paper',0,.416,0,.385,.419,.749,'metal').rotation.z = Math.PI;
      shape(wrench,'ring','paper',0,-.397,0,.171,.171,.451,'metal');
    } else if (/wand|star/.test(prop)) {
      const wand = joint(body,'Wand',.895,1.175,.757);
      wand.rotation.z = -.486;
      shape(wand,'peg','gold',0,0,0,.067,.93,.067);
      shape(wand,'gem','sun',0,.491,0,.33,.468,.339,'light');
    }
    if (status === 'THINKING' || /bulb|idea/.test(prop)) {
      a.bulb = joint(body,'Idea',-1.029,2.571,.014);
      shape(a.bulb,'plane','gold',0,0,.023,1.08,1,1.08,'haze').rotation.x = halfPi-elevation;
      shape(a.bulb,'ball','gold',0,0,0,.473,.535,.473,'light');
      shape(a.bulb,'peg','steel',0,-.279,0,.191,.153,.191);
      const halo = hoop(a.bulb,'sun',.013,.821);
      halo.rotation.x += .305;
    }
    if (status === 'BLOCKED') {
      a.beacon = joint(body,'Beacon',-.994,2.276,.25);
      a.flare = shape(body,'plane','coral',-.994,2.465,.392,1.281,1,1.281,'haze');
      a.flare.rotation.x = halfPi-elevation;
      shape(a.beacon,'disk','steel',0,0,0,.482,.161,.482);
      shape(a.beacon,'capsule','coral',0,.174,0,.378,.47,.378,'light');
      shape(a.beacon,'soft','snow',0,.21,.188,.129,.21,.041,'light');
    }
  }

  const clamp = t => Math.max(0, Math.min(1, t));
  const smooth = t => { const p = clamp(t); return p*p*(3-2*p); };
  const frac = n => n - Math.floor(n);
  const ambient = Array.from({ length: 46 }, (_, i) =>
    shape(rig,'gem', ['sky','iris','mint','snow'][i%4],0,0,0,.04,.04,.04,'light'));
  function particles(time) {
    sweep.rotation.z = time*1.26-.351;
    for (let i=0; i<ambient.length; i++) {
      const p = ambient[i], cycle = frac(i*.619 + time*.096);
      const angle = 2.39*i + .057*Math.sin(time*.44+i);
      const radius = 1.02 + .25*frac(i*.732);
      p.position.set(deck.position.x + Math.sin(angle)*deck.scale.x*radius,
        cycle*3.2-.58, deck.position.z + Math.cos(angle)*deck.scale.z*radius);
      const s = (.04 + .039*frac(i*.54))*Math.sin(cycle*Math.PI);
      p.scale.set(s,s*1.75,s);
      p.rotation.y = i+time;
    }
  }
  function effects(a) {
    const { body, status } = a;
    if (status === 'CODING') {
      a.sparks = Array.from({length:6},(_,i) =>
        shape(body,'box',i%2 ? 'aqua' : a.accent,0,0,0,.045,.09,.045,'light'));
    }
    if (status === 'BLOCKED') {
      a.smoke = Array.from({length:5},(_,i) =>
        shape(body,'ball',i%2 ? 'rail' : 'paper',0,0,0,.128));
    }
    if (status === 'TESTING' && a.lens) {
      a.laser = shape(a.lens,'box','mint',0,0,.067,.69,.044,.03,'light');
      a.scan = shape(body,'beam','mint',0,0,0,.43,.78,.39,'beam');
    }
    if (!a.event) return;
    const hub = joint(body.parent, 'Transition');
    if (a.event.kind === 'join') {
      const saucer = a.ufo = joint(hub,'Shuttle',0,3.721,0);
      shape(saucer,'disk','steel',0,0,0,2.064,.238,1.7);
      shape(saucer,'disk','mint',0,-.05,0,2.141,.063,1.768,'light');
      shape(saucer,'dome','sky',0,.125,0,1.31,.81,1.04);
      shape(saucer,'dome','aqua',-.246,.341,.304,.275,.173,.164,'light');
      for (let i=0; i<8; i++)
        shape(saucer,'ball','gold',Math.sin(i*tau/8)*.827,.141,Math.cos(i*tau/8)*.673,.119,.107,.111,'light');
      shape(saucer,'beam','aqua',0,-1.647,0,2.68,3.157,2.48,'beam');
      a.confetti = Array.from({length:24},(_,i) =>
        shape(hub,'box',['sun','rose','mint','sky','gold'][i%5],0,0,0,.1,.19,.053,'light'));
    } else {
      const box = a.carton = joint(body,'Packing box',0,1.12,.843);
      shape(box,'box','sand',0,0,0,1.072,.631,.814);
      shape(box,'box','paper',0,.005,.41,.162,.639,.04);
      shape(box,'box','paper',-.306,.016,.41,.218,.155,.04);
      a.flaps = sides.map(side => {
        const hinge = joint(box,'Flap',side*.523,.321,0);
        shape(hinge,'box',0xf6b766,-side*.261,0,0,.527,.044,.81);
        return hinge;
      });
      const vault = a.vault = joint(hub,'Archive vault',0,3.722,-.026);
      vault.rotation.x = .28;
      shape(vault,'disk','ink',0,0,0,1.73,.157,1.73);
      hoop(vault,'mint',.1,1.862);
      hoop(vault,'gold',.1,1.566);
      shape(vault,'disk','aqua',0,.073,0,1.121,.034,1.121,'light');
      const door = a.vaultDoor = joint(vault,'Hatch',-.86,.16,0);
      shape(door,'disk','steel',.86,0,0,1.671,.138,1.671);
      shape(door,'peg','gold',.86,.112,0,.371,.127,.371);
      for (let i = 0; i < 3; i++)
        shape(door,'slab','gold',.86,.128,0,1.038,.076,.091,'metal').rotation.y = i*Math.PI/3;
    }
  }
  function transition(a) {
    const t = a.event.elapsed, { body } = a;
    const room = (camera.top + sin*a.root.position.z) / cos - .4;
    const y = Math.min(3.78, room-.67);
    const offset = y < 3.16 ? -Math.sign(a.root.position.x || 1)*1.27 : 0;
    if (a.ufo) {
      const entry = smooth((t-.22)/.682);
      a.ufo.scale.setScalar(smooth(t/.213)*(1-smooth((t-.846)/.414)));
      a.ufo.position.set(offset, y+.085*Math.sin(t*7), 0);
      a.ufo.rotation.z = .079*Math.sin(t*7);
      body.position.x = offset*(1-entry);
      body.position.y = (y-1)*(1-entry)+.154*Math.sin(clamp((t-.9)/.28)*Math.PI);
      body.scale.setScalar(.05 + .95*entry);
      a.confetti.forEach((piece,i) => {
        const p = clamp((t-.778-frac(i*.73)*.142)/1.136);
        const angle = i*2.39, scale = Math.sin(p*Math.PI);
        piece.position.set(Math.cos(angle)*p*2.219,1.19 + p*(7+frac(i*.39)*2.5) - 9*p*p,Math.sin(angle)*p*1.744);
        piece.rotation.set(angle+p*12,i-p*7,p*16);
        piece.scale.set(.1*scale,.192*scale,.052*scale);
      });
    } else {
      const launch = smooth((t-.659)/.967);
      const packed = smooth(t/.337);
      a.carton.scale.setScalar(packed);
      a.carton.position.y = .838 + packed*.366;
      a.flaps.forEach((flap,i) => { flap.rotation.z = sides[i]*(-1.18+1.18*smooth((t-.22)/.327)); });
      a.arms.forEach((arm,i) => { arm.rotation.y = -sides[i]*.202; arm.rotation.x = -.313; });
      body.rotation.y = Math.PI * 4 * launch;
      body.position.x = offset*launch;
      body.position.y = (y-.02)*launch - .164*Math.sin(Math.PI*smooth((t-.418)/.367));
      body.scale.setScalar(1-launch);
      a.vault.position.set(offset,y,0);
      a.vault.scale.setScalar(smooth(t/.388)*(1-smooth((t-1.681)/.34)));
      a.vaultDoor.rotation.z = 1.41*smooth((t-.233)/.389)*(1-smooth((t-1.519)/.321));
    }
  }
  // A single beetle at the command aisle, or a formation of smaller scout bugs.
  function beetle(parent,major) {
    const root=joint(parent,major?'Cyber beetle':'Glitch bug');
    const carapace=major ? 0x872fc2 : 0x2ddda4;
    shape(root,'dome','ink',0,0,0,1.95,1.13,1.88);
    for(const side of sides) {
      const wing=shape(root,'dome',carapace,.418*side,.241,-.183,1.086,1.01,1.527);
      wing.rotation.z=-side*.281;
      for(let j=0;j<3;j++){
        const leg=joint(root,'Claw',side*.671,-.081,(j-1)*.541);
        leg.rotation.y=-side*(j-1)*.571;
        shape(leg,'soft','steel',side*.347,-.035,0,.821,.218,.231).rotation.z=side*.195;
        shape(leg,'ball','rose',side*.728,.076,0,.219);
        shape(leg,'cone','navy',side*.899,-.247,0,.236,.797,.199).rotation.z=side*(Math.PI+.428);
        if (major) shape(root,'cone',j===1?'sun':'coral',side*.761,.694,(j-1)*.485-.15,.303,.697,.312,'metal').rotation.z=-side*.43;
      }
    }
    const face=joint(root,'Bug mask',0,-.047,.694);
    face.rotation.x=-.404;
    shape(face,'face','coral',0,0,0,1.639,.969,.649);
    shape(face,'face','ink',0,-.008,.125,1.508,.854,.57,'screen');
    for(const side of sides){
      shape(face,'soft','coral',side*.336,.038,.419,.51,.226,.093,'light').rotation.z=side*.386;
      shape(face,'box','snow',side*.336,.033,.473,.066,.153,.021,'light');
      shape(face,'cone','paper',side*.375,-.421,.296,.265,.463,.29).rotation.z=side*(Math.PI-.419);
      const antenna=joint(face,'Antenna',side*.563,.566,-.089);
      antenna.rotation.z=-side*.615;
      shape(antenna,'peg','navy',0,.091,0,.097,.591,.097);
      shape(antenna,'ball','gold',0,.393,0,.187,.187,.187,'light');
    }
    if(major)shape(face,'cone','gold',0,.694,-.016,.333,.682,.414,'metal').rotation.x=.243;
    return root;
  }
  function battleSet(parent,b) {
    const hub=b.hub=joint(parent,'Battle ring');
    const swarm=b.swarm=joint(hub,'Invasion');
    b.shadow=shape(hub,'plane','ink',0,.03,0,4.173,1,2.842,'shade');
    b.boundary=hoop(hub,'coral',.069,3.948);
    b.bugs=Array.from({length:b.major?1:Math.max(2,Math.min(5,b.maximum+1))},
      ()=>beetle(swarm,b.major));
    b.impact=shape(hub,'plane','rose',0,1.191,.539,0,0,0,'haze');
    b.impact.rotation.x=halfPi-elevation;
    const hp=joint(swarm,'Health arc',0,.258,1.489);
    b.segments=Array.from({length:10},(_,i)=>
      shape(hp,'box','coral',(i-4.5)*.236,0,-.011*(i-4.5)**2,.197,.172,.08,'light'));
    if (b.dead>=0) {
      b.fountain=Array.from({length:43},(_,i)=>i%3===0 ?
        shape(hub,'peg','gold',0,0,0,.331,.087,.331,'metal') :
        shape(hub,'box',['snow','sun','mint','rose','sky'][i%5],0,0,0,.104,.249,.048,'light'));
    }
    b.shots=[];
    for(const a of actors.values()){
      if(!b.attackers.has(a.id))continue;
      const line=shape(parent,'box',a.accent,0,0,0,1,1,1,'light');
      const core=shape(parent,'box','aqua',0,0,0,1,1,1,'light');
      const glyph=joint(parent,'Code volley');
      for(const s of sides)for(const j of sides) {
        const mark=shape(glyph,'box',a.color,s*.199,j*.079,0,.083,.227,.071,'light');
        mark.rotation.z=s*j*.629;
      }
      b.shots.push({a,line,core,glyph});
    }
  }
  const muzzle=new T.Vector3(), bullseye=new T.Vector3();
  function fightFrame(b,time,still) {
    const hit=still ? 0 : clamp(1-b.hit/.341), launch=still?1:smooth(b.age/.538);
    const dead=b.dead>=0, end=dead ? clamp(b.dead/1.484) : 0;
    b.hub.position.set(0,0,4.449/sin);
    b.swarm.position.y=(1-launch)*5.736;
    b.swarm.scale.setScalar(dead ? 1-smooth(b.dead/.246) : .937+hit*.137);
    b.shadow.scale.x=dead?4.173*(1-end):4.173*launch;
    b.boundary.scale.setScalar(3.938*(1-end));
    b.segments.forEach((s,i)=>s.userData.draw.color.setHex(i<Math.ceil(b.hp/b.maximum*10)?colors.coral:colors.steel));
    b.bugs.forEach((bug,i)=>{
      const p=still?0:time;
      const spin=p*1.664+i*tau/b.bugs.length;
      bug.position.set((b.major?0:Math.cos(spin)*1.198)+Math.sin(p*37)*hit*.162,
        b.major?1.106+.072*Math.sin(p*4):.936+.277*Math.sin(spin),b.major?0:Math.sin(spin)*.813);
      bug.rotation.set(-.126,.216*Math.sin(p*2+i),.133*Math.sin(p*4+i)+hit*.235);
      bug.scale.setScalar(b.major ? 1.065 : .493);
    });
    const light = hit*4.791;
    b.impact.scale.set(light,1,light);
    for(const {a,line,core,glyph} of b.shots) {
      const fire=!dead && launch>.92 && (!grab?.dragging || grab.id!==a.id);
      if(!fire) {line.scale.x=0;core.scale.x=0;glyph.scale.setScalar(0);continue;}
      const vx=a.root.position.x<0 ? 1 : -1;
      const t=still ? .453 : frac(time*1.634+a.phase);
      a.body.localToWorld(muzzle.set(.649*vx,1.083,.768));
      bullseye.copy(b.hub.position);
      const target=b.bugs[Math.floor(a.phase)%b.bugs.length];
      bullseye.add(target.position);
      bullseye.y+=.048;
      connect(line,muzzle,bullseye,.075);
      connect(core,muzzle,bullseye,.036);
      core.position.y+=.03;
      glyph.position.lerpVectors(muzzle,bullseye,t);
      glyph.position.y+=.083;
      glyph.rotation.x=-elevation;
    }
    b.fountain?.forEach((p,i)=>{
      const f=clamp((end-frac(i*.43)*.151)/.846);
      const radius=f*(1.167+frac(i*.311)*2.547);
      p.position.set(Math.sin(i*2.39)*radius,.871+f*(7+frac(i*.212)*3.898)-10.131*f*f,Math.cos(i*2.39)*radius);
      p.rotation.set(f*9.71+i,f*11.26+i,f*6.281);
      const factor=Math.sin(Math.PI*f);
      if(i%3===0)p.scale.set(.346*factor,.092*factor,.346*factor);
      else p.scale.set(.128*factor,.261*factor,.052*factor);
    });
  }

  function weather(a,cleared) {
    const mount=a.weather=joint(a.root,cleared?'Rainbow':'Storm',1.044,3.09,.093);
    if(cleared) {
      for(let i=0;i<4;i++) {
        const size=1.04-.144*i;
        shape(mount,'smile',['coral','gold','mint','sky'][i],0,0,0,size,size,.615,'light');
      }
      shape(mount,'ball','gold',.394,.356,-.19,.414,.414,.417,'light');
      shape(mount,'plane','sun',.398,.37,-.24,1.413,1,1.413,'haze').rotation.x=halfPi-elevation;
      shape(mount,'beam','gold',0,-.43,0,.874,1.2,.554,'beam');
      return;
    }
    shape(mount,'soft','ink',0,0,0,1.123,.419,.43);
    for(let i=-1;i<=1;i++)shape(mount,'ball',i===1?'rail':'steel',i*.339,.22-.125*Math.abs(i),.01,.496);
    const bolt=a.bolt=joint(mount,'Lightning',0,-.193,.29);
    for(const s of sides)shape(bolt,'box','gold',-.036*s,s*.124,0,.108,.354,.1,'light').rotation.z=.541;
    shape(bolt,'plane','gold',0,0,.03,.774,1,.774,'haze').rotation.x=halfPi-elevation;
    a.drops=Array.from({length:7},()=>shape(mount,'box','sky',0,0,0,.036,.142,.04,'light'));
  }
  function parachute(a,crate) {
    const pack=joint(a.root,crate?'Golden supply crate':'Karak delivery');
    const canopy=joint(pack,'Silk canopy',0,.427,0);
    for (const s of sides) {
      const cord=shape(canopy,'box','paper',s*.447,.569,0,.035,1.217,.031,'light');
      cord.rotation.z=-s*.336;
    }
    shape(canopy,'dome',crate?'gold':'coral',0,1.144,0,1.593,.886,1.287);
    shape(canopy,'dome','paper',0,1.154,0,.651,.871,1.313);
    shape(canopy,'disk','sun',0,1.128,0,1.579,.063,1.295,'metal');
    let lid,flash;
    if (crate) {
      shape(pack,'slab',0xc56316,0,0,0,1.186,.814,.788);
      shape(pack,'slab','sun',0,-.312,0,1.2,.131,.802,'metal');
      lid=joint(pack,'Hinged lid',0,.356,-.387);
      shape(lid,'slab','gold',0,.064,.388,1.259,.296,.898,'metal');
      for(const side of sides)
        shape(pack,'box','sun',.41*side,.043,.024,.096,.766,.821,'metal');
      shape(pack,'slab','ink',0,.186,.39,.28,.256,.092);
      shape(pack,'gem','gold',0,.188,.452,.135,.142,.113,'light');
      flash=shape(pack,'plane','gold',0,.671,.359,1,1,1,'haze');
      flash.rotation.x=halfPi-elevation;
    } else cup(pack,0,0,0,1.26);
    const waves = sides.map(()=>hoop(a.root,'sun',.163,3.166));
    return {pack,canopy,lid,flash,waves};
  }
  function dropFrame(drop,time) {
    const {pack,canopy,lid,flash,waves}=drop;
    const land=smooth(time/1.124), open=smooth((time-1.165)/.414);
    const fade=smooth((time-2.311)/.421);
    pack.scale.setScalar((1-fade)*smooth(time/.231));
    canopy.scale.setScalar(1-smooth((time-.966)/.216));
    pack.position.set((lid?-1.472:1.04)+.374*Math.sin(time*7)*(1-land),(lid ? .536 : 1.417)+(1-land)*5.41,lid?1.487:.888);
    pack.rotation.z=(1-land)*.233*Math.cos(time*6);
    if (lid) {
      lid.rotation.x=-open*2.277;
      const size=3.249*Math.sin(open*Math.PI*.937);
      flash.scale.set(size,1,size);
    }
    waves.forEach((wave,i)=>{
      const waveAge=clamp((time-.964-i*.241)/2.299);
      const size=3.474*Math.sin(Math.PI*waveAge)**.174;
      wave.scale.setScalar(size);
      wave.position.y=.161+waveAge*1.288;
    });
  }
  function rewards(a) {
    const {body,head,root,loot}=a;
    if(loot.has('DIGITAL_BISHT')) {
      const cape=joint(body,'Embroidered bisht',0,.765,-.367);
      shape(cape,'slab',0x25193b,0,0,0,2.066,1.167,.77);
      for(const s of sides) {
        const sleeve=joint(cape,'Gold hem',s*.951,.102,.351);
        sleeve.rotation.z=.316*s;
        shape(sleeve,'soft',0x25193b,0,0,0,.571,1.114,1.161);
        shape(sleeve,'slab','gold',s*.173,0,.006,.094,1.077,1.159,'metal');
        shape(sleeve,'slab','sun',0,-.379,0,.551,.081,1.178,'light');
        shape(sleeve,'gem','gold',s*.113,.115,.583,.176,.313,.181,'light');
      }
    }
    if(loot.has('NEON_AGAL')&&!a.gm) {
      for(const y of [.714,.799])hoop(head,'mint',y,1.821);
    }
    if(loot.has('KARAK_JETPACK')) {
      a.exhaust=sides.map(s=>{
        const tank=joint(body,'Karak rocket',s*1.099,.946,-.361);
        tank.rotation.z=s*.231;
        cup(tank,0,.096,0,1.123);
        shape(tank,'disk','gold',0,-.231,0,.562,.163,.546,'metal');
        const flame=joint(tank,'Plume',0,-.304,0);
        shape(flame,'cone','coral',0,-.258,0,.398,.566,.392,'light').rotation.x=Math.PI;
        shape(flame,'cone','sun',0,-.144,.097,.288,.431,.286,'light').rotation.x=Math.PI;
        return flame;
      });
    }
    if(loot.has('GOLD_KEYBOARD')) {
      a.sparkles=Array.from({length:5},()=>shape(root,'gem','sun',0,0,0,.153,.213,.104,'light'));
    }
    if(loot.has('HOLO_FALCON')) {
      const orbit=a.falcon=joint(root,'Holographic falcon');
      shape(orbit,'dome','mint',0,0,0,.63,.616,.711);
      shape(orbit,'ball','snow',0,.263,.235,.516,.483,.541);
      shape(orbit,'cone','gold',0,.199,.56,.211,.274,.227).rotation.x=halfPi;
      a.wings=sides.map(s=>{
        shape(orbit,'ball','ink',s*.155,.277,.444,.119);
        const wing=joint(orbit,'Feathers',s*.176,.139,0);
        for(let i=0;i<3;i++) {
          const feather=shape(wing,'cone',i===1?'aqua':'sky',s*(.409-i*.058),.083,.174-i*.198,.209,.94-i*.094,.267,'light');
          feather.rotation.z=-s*1.28;
        }
        return wing;
      });
    }
  }
  function accessoryFrame(a,t) {
    if(a.exhaust)for(const f of a.exhaust)f.scale.y=.911+.311*Math.sin(t*17);
    if(a.sparkles)a.sparkles.forEach((p,i)=>{
      const f=frac(t*1.422+i*.317), size=Math.sin(f*Math.PI);
      p.scale.set(.112*size,.226*size,.116*size);
      p.position.set((i-2)*.393,1.17+.593*f,1.347);
    });
    if(a.falcon) {
      const f=t*1.43+.989;
      a.falcon.position.set(Math.sin(f)*1.721,3.026-.293*Math.sin(f*2),Math.cos(f)*1.209-.621);
      a.falcon.rotation.y=f+halfPi;
      a.falcon.scale.setScalar(.622);
      a.wings.forEach((w,i)=>w.rotation.z=sides[i]*Math.sin(t*7.7)*.641);
    }
  }
  // Scene events are driven by authoritative state. Never replay a historical award on load.
  let rain=null, spot=null, winner=null, alert=false, tier=1, stageTrim=[];
  const arrivals=new Map(), offered=new Set();
  const knownEvents=new Map();
  function changedEvent(type,id,timestamp){
    if(!id||knownEvents.get(type)===id)return false;
    knownEvents.set(type,id);
    if(knownEvents.size>96)knownEvents.delete(knownEvents.keys().next().value);
    const fresh=Number(timestamp)>Date.now()-3500;
    return !frozen() && (!!signature || fresh);
  }
  const list=value=>Array.isArray(value)?value:[];
  function readCelebrations(state,crew) {
    const p=state.project||{}, event=p.finisherEvent;
    const star=toLocalId(state.mvpBotId||crew.find(e=>e.avatar?.isMvp)?.id);
    const has=id=>crew.some(e=>e.id===id && e.status!=='FIRED');
    alert=!!p.redAlert;
    tier=Math.max(1,Math.min(4,Math.floor(+p.studioTier||1)));
    if(changedEvent('victory',event?.id||event?.timestamp,event?.timestamp)){
      const id=toLocalId(event?.botId);
      winner={id:has(id)?id:has(star)?star:'gm',age:0};
    }
    if(changedEvent('rain',p.karakRainAt,p.karakRainAt))rain={age:0};
    if(changedEvent('spot',p.spotlightAt,p.spotlightAt)&&has(star))spot={id:star,age:0};
    if(frozen()||!has(winner?.id))winner=null;
    if(frozen()||!has(spot?.id))spot=null;
    if(frozen())rain=null;
    for(const e of crew) {
      if(e.pokedAt && changedEvent('poke-'+e.id,e.pokedAt,e.pokedAt) && !pokes.has(e.id))pokes.set(e.id,0);
      e.equipment=new Set([...list(e.avatar?.loot),...list(e.loot)].filter(s=>typeof s==='string'));
    }
    for(const award of list(state.lootDrops)) {
      if(!award?.itemKey||!award.id) continue;
      const id=toLocalId(award.targetId);
      const e=crew.find(e=>e.id===id);
      const recent=!!signature || Number(award.timestamp)>Date.now()-3500;
      if(!offered.has(award.id) && recent && e && !frozen())
        arrivals.set(id,{id,item:award.itemKey,age:0});
      offered.add(award.id);
      if(offered.size>80)offered.delete(offered.values().next().value);
      e?.equipment.add(award.itemKey);
    }
    for(const [id,gift] of arrivals) {
      if(frozen()||!has(id))arrivals.delete(id);
      else if(gift.age<1.449)crew.find(e=>e.id===id).equipment.delete(gift.item);
    }
  }
  function celebrationKey(){
    return [tier,alert,winner?.id,spot?.id,!!rain,[...arrivals.keys()]];
  }
  function tickCelebrations(dt) {
    let changed=false;
    if(winner && (winner.age+=dt)>=3.5) {winner=null;changed=true;}
    if(spot && (spot.age+=dt)>=5.11) {spot=null;changed=true;}
    if(rain && (rain.age+=dt)>=4.479) {rain=null;changed=true;}
    for(const [id,g] of arrivals){
      g.age+=dt;
      if(g.age-dt<1.449 && g.age>=1.449)changed=true;
      if(g.age>=3.631){arrivals.delete(id);changed=true;}
    }
    return changed;
  }
  function stageSet() {
    stageTrim=[];
    for(const s of sides){
      const mount=joint(effectsLayer,'Arcade wing');
      const part={s,mount};
      stageTrim.push(part);
      if(tier>=2){
        shape(mount,'slab','steel',0,.208,0,.31,.391,6.451);
        shape(mount,'slab',tier>=4?'gold':'sky',0,.437,0,.228,.127,6.437,'light');
        for (let i=-2;i<=2;i++)shape(mount,'box','paper',0,.505,i*1.286,.236,.032,.377,'light');
      }
      if(tier>=3){
        for(const k of sides) {
          shape(mount,'peg','steel',0,.713,k*3.01,.478,1.321,.478);
          shape(mount,'peg','iris',0,1.371,k*3.01,.527,.36,.527,'light');
          shape(mount,'peg',tier===4?'gold':'sky',0,1.598,k*3.01,.571,.131,.561,'light');
        }
      }
      if(tier>=4) {
        part.gems=sides.map(k=>shape(mount,'gem','gold',0,2.193,k*3.01,.529,.804,.511,'metal'));
      }
      if(alert){
        shape(mount,'peg','ink',0,.791,0,.631,1.434,.639);
        const light=part.rotor=joint(mount,'Alert beacon',0,1.476,0);
        shape(light,'dome','coral',0,.184,0,.689,.733,.677,'light');
        shape(light,'ball','snow',0,.269,.251,.236,.284,.241,'light');
        part.flare=shape(mount,'plane','coral',0,1.784,.052,3.16,1,3.156,'haze');
        part.flare.rotation.x=halfPi-elevation;
      }
    }
  }
  function victorySet(a) {
    if(a.energy)a.energy.scale.setScalar(0);
    const cane=a.cane=joint(a.arms[1],'Yowla cane',-.045,-.09,.602);
    shape(cane,'peg','gold',0,0,0,.112,2.329,.114,'metal');
    for(const s of sides) {
      shape(cane,'peg','ink',0,s*.941,0,.128,.198,.13);
      shape(cane,'dome','sun',0,s*1.118,0,.174,.201,.167,'light');
    }
    const sparks=a.fanfare=joint(a.root,'Victory bolts',0,1.756,-.377);
    for (const s of sides) {
      const bolt=joint(sparks,'Golden lightning',s*1.858,.393,0);
      bolt.rotation.z=-s*.285;
      for (let i=-1;i<=1;i++) {
        const stick=shape(bolt,'box',i?'sun':'gold',i*s*.063,i*.404,0,.162,i ? .74 : .434,.131,'light');
        stick.rotation.z=i?-.646*s:1.413*s;
      }
      shape(bolt,'plane','gold',0,0,0,1.827,1,2.191,'haze').rotation.x=halfPi-elevation;
    }
    a.ribbons=Array.from({length:24},(_,i)=>shape(a.root,'box',['mint','coral','sun','sky'][i%4],0,0,0,.092,.198,.051,'light'));
  }
  function victoryPose(a) {
    const t=winner.age, u=smooth(t/.497)*(1-smooth((t-2.798)/.702));
    const swing=Math.sin(t*6.642), stride=Math.abs(Math.sin(t*6.642));
    a.body.rotation.z+=u*swing*.163;
    a.body.rotation.y+=u*swing*.427;
    a.body.position.y+=u*(.352+.366*stride);
    a.head.rotation.z-=u*swing*.274;
    a.arms[0].rotation.z=-u*(.786+.458*swing);
    a.arms[1].rotation.x=-u*(.784+.249*stride);
    const hand=a.arms[1];
    hand.rotation.y=.674*u;
    hand.position.x=.708+.057*u;
    a.cane.scale.setScalar(u);
    a.cane.quaternion.copy(hand.quaternion).invert();
    a.cane.rotateY(-a.root.rotation.y);
    a.cane.rotateX(-.342);
    a.cane.rotateZ(-t*5.781);
    a.fanfare.scale.setScalar(u*(.938+.114*stride));
    a.ribbons.forEach((p,i)=>{
      const f=frac(t*.492+.391*i), size=u*Math.sin(f*Math.PI);
      p.position.set(sides[i%2]*(1.264+1.128*frac(i*.691)),4.639*(1-f),1.31*Math.sin(3.27*i)-.486);
      p.rotation.set(i+.674*f,t*1.277,i+3.416*f);
      p.scale.set(.111*size,.239*size,.039*size);
    });
  }
  function frameWinner() {
    const a=winner && actors.get(winner.id);
    if(a) {
      const {x,z}=a.root.position;
      const t=winner.age;
      const focus=smooth(t/.632)*(1-smooth((t-2.817)/.683));
      const h=camera.top-camera.bottom;
      const target=Math.max(a.gm?7.806:6.666,6.111*height/width);
      const rise=(a.gm?2.529:1.811)-z*sin-(camera.top+camera.bottom)/2;
      camera.zoom=1+focus*Math.max(0,h/target-1);
      camera.position.x=x*focus;
      camera.position.y=sin*cameraDistance+cos*rise*focus;
      camera.position.z=cos*cameraDistance-sin*rise*focus;
      camera.updateProjectionMatrix();
    }
  }
  function decorate(a){
    if(winner?.id===a.id)victorySet(a);
    rewards(a);
    if(rain)a.delivery=parachute(a,false);
    if(arrivals.has(a.id))a.crate=parachute(a,true);
    if(winner?.id===a.id || spot?.id===a.id) {
      const mount=a.focus=joint(a.root,'Spotlight');
      shape(mount,'beam','sun',0,3.632,-.269,3.778,7.218,3.872,'beam');
      shape(mount,'plane','gold',0,.021,0,5.668,1,5.669,'haze');
      hoop(mount,'sun',.161,3.788);
    }
  }
  function sceneEffects(t) {
    edge.color.setHex(alert?0xff4153:0x63bcff);
    for(const part of stageTrim){
      part.mount.position.set(part.s*(deck.scale.x-.578),.022,deck.position.z);
      part.gems?.forEach((p,i)=>{p.rotation.y=t*1.81;p.position.y=2.23+.134*Math.sin(i+t*2);});
      if(part.rotor){
        part.rotor.rotation.y=t*4.317;
        const size=2.73+.868*Math.sin(t*4.317);
        part.flare.scale.set(size,1,size);
      }
    }
    for(const a of actors.values()){
      accessoryFrame(a,t);
      if(a.crate)dropFrame(a.crate,arrivals.get(a.id).age);
      if(a.delivery)dropFrame(a.delivery,Math.max(0,rain.age-((a.slot+1)%4)*.17));
    }
  }
  const effectsLayer=joint(rig,'Studio activity');
  const clearSkies = new Map();
  let battle=null, stormIds=new Set();
  function readActivity(state,crew) {
    readCelebrations(state,crew);
    const fight=state.bossFight;
    if(fight?.active && Number(fight.currentHp ?? 1)>0) {
      const major=fight.severity==='MEGA_BOSS';
      const hp=Math.max(1,Number(fight.currentHp)||1);
      const maximum=Math.max(hp,Number(fight.maxHp)||hp);
      if(!battle||battle.id!==fight.id||battle.major!==major||battle.dead>=0)
        battle={id:fight.id,major,hp,maximum,age:frozen()?1:0,dead:-1,hit:1};
      if(hp<battle.hp)battle.hit=0;
      battle.hp=hp; battle.maximum=maximum;
      const attackIds=(Array.isArray(fight.attackers)?fight.attackers:[]).map(v=>toLocalId(typeof v==='string'?v:v?.id));
      for(const e of crew)if(['FIGHTING_BOSS','FAZA_HELPING'].includes(e.status)||e.helpingTargetId)attackIds.push(e.id);
      battle.attackers=new Set(attackIds);
    } else if(battle) {
      if(frozen() || fight?.currentHp!==0)battle=null;
      else if(battle.dead<0) {battle.dead=0;battle.hp=0;battle.hit=0;}
    }
    const current = new Set(crew.filter(e=>e.hasStormCloud).map(e=>e.id));
    for(const id of stormIds)if(!current.has(id))clearSkies.set(id,0);
    for(const id of current)clearSkies.delete(id);
    stormIds=current;
    if(frozen())clearSkies.clear();
  }
  function buildActivity(){
    effectsLayer.clear();
    stageSet();
    if(battle)battleSet(effectsLayer,battle);
    for(const a of actors.values()) {
      decorate(a);
      if(stormIds.has(a.id)||clearSkies.has(a.id))weather(a,clearSkies.has(a.id));
    }
  }
  function activityKey() {
    return [celebrationKey(),battle?.id,battle?.major,battle?.dead>=0,battle?[...battle.attackers]:null,[...stormIds],[...clearSkies.keys()]];
  }
  function advanceActivity(dt) {
    let reset=tickCelebrations(dt);
    if(battle) {
      battle.age+=dt; battle.hit+=dt;
      if(battle.dead>=0 && (battle.dead+=dt)>=1.485) {battle=null;reset=true;}
    }
    for(const [id,t] of clearSkies) {
      if(t+dt>1.846){clearSkies.delete(id);reset=true;}
      else clearSkies.set(id,t+dt);
    }
    return reset;
  }
  function theatreFrame() {
    const still=frozen();
    const hit=battle && !still ? Math.max(clamp(1-battle.hit/.267),clamp(1-Math.abs(battle.age-.516)/.183)) : 0;
    camera.position.x=hit*.066*Math.sin(elapsed*69);
    camera.position.y=sin*cameraDistance+hit*.048*Math.cos(elapsed*46);
    camera.position.z=cos*cameraDistance;
    frameWinner();
    sceneEffects(still?0:elapsed);
    if(battle)fightFrame(battle,elapsed,still);
  }

  function tools(a) {
    const {root,gm,body}=a;
    a.voiceHalo=hoop(root,'mint',.173,3.628);
    a.voiceHalo.scale.setScalar(0);
    if(gm)return;
    a.floatShadow=shape(body.parent,'plane','ink',0,.016,0,2.56,1,1.805,'shade');
    a.splash=Array.from({length:6},(_,i)=>shape(body.parent,'ball',i%2?'sun':'paper',0,0,0,.111,.153,.117,'light'));
    a.faza=shape(rig,'box','mint',0,0,0,1,1,1,'light');
    a.attachments.push(a.faza);
  }
  const forward = new T.Vector3(0,0,1);
  const delta = new T.Vector3();
  const cursor = new T.Vector3();
  function connect(bar,from,to,thickness) {
    delta.subVectors(to,from);
    bar.scale.set(thickness,thickness,delta.length());
    bar.position.copy(from).lerp(to,.5);
    bar.quaternion.setFromUnitVectors(forward,delta.normalize());
  }
  function animatePilot(a, t, still) {
    const {body,head,gm}=a;
    const talking = speaker===a.id && volume>0;
    const v = talking && !still ? volume : 0;
    a.mouth.scale.set(.219+.081*v,.154+.109*v,.153);
    a.lip.scale.set(.188+.123*v,.019+.189*v,.046);
    a.lip.position.y = (gm ? -.257 : -.151)-v*.045;
    a.voiceHalo.scale.setScalar(talking ? 3.655+.128*v : 0);
    head.rotation.x -= v*.13;
    head.position.y=1.72+v*.096;
    a.marker.scale.setScalar(a.id===selected||a.id===grab?.target ? 3.55 : 0);
    if(a.weather) {
      const recovery=clearSkies.get(a.id);
      a.weather.position.x=a.root.position.x>0 ? -1.039 : 1.039;
      a.weather.position.y=3.121+(still?0:.08*Math.sin(t*2.4));
      a.weather.scale.setScalar(recovery===undefined ? .861 : 1-smooth((recovery-1.12)/.73));
      if(a.bolt)a.bolt.scale.setScalar(still?1:.363+.722*smooth(Math.sin(t*7)));
      a.drops?.forEach((p,i)=>{
        const u=frac(i*.323+(still?0:t*1.603));
        p.position.set(-.518+i*.163-.081*u,-.191-u*.693,.104);
        p.rotation.z=-.089;
      });
    }
    if(battle?.attackers.has(a.id)) {
      const turn=-Math.sign(a.root.position.x);
      head.rotation.y+=turn*.233;
      a.arms[turn===1?1:0].rotation.x=-.417;
    }
    if(gm) return;
    a.floatShadow.scale.setScalar(0);
    a.faza.scale.setScalar(0);
    const visiting = a.host && actors.get(a.host);
    const paired = visiting || a.partner;
    const moving=grab?.dragging && grab.id===a.id;
    if (!moving && paired && !a.event) {
      // Both pilots type at one desk. Desk coordinates are stable for labels and drops.
      const host=visiting||a;
      const side=visiting ? -1 : 1;
      const offset=cursor.set(.779*side,.341,-.147).applyAxisAngle(up,host.root.rotation.y);
      offset.add(host.root.position).sub(a.root.position).applyAxisAngle(up,-a.root.rotation.y);
      offset.y=.311+.023*Math.sin(still?0:t*13.1);
      body.position.copy(offset);
      body.scale.setScalar(.726);
      body.rotation.y=host.root.rotation.y-a.root.rotation.y-side*.119;
      if(visiting) {
        connect(a.faza,a.root.position,host.root.position,.051);
        a.faza.position.y=.09;
      }
    }
    if (moving) {
      const local=cursor.copy(grab.delta).applyAxisAngle(up,-a.root.rotation.y);
      body.position.copy(local);
      body.position.y=still ? .248 : .628+.108*Math.sin(t*10);
      body.rotation.z=still?0:.166*Math.sin(t*13);
      a.floatShadow.position.set(local.x,.016,local.z);
      a.floatShadow.scale.set(2.294+.22*Math.sin(still?0:t*8),1,1.714);
    }
    const age=pokes.get(a.id);
    const leap=age!==undefined && !moving && !still ? clamp(age/.831):0;
    const jump=Math.sin(Math.PI*leap);
    if(leap) {
      body.position.y+=jump*.894;
      body.rotation.z+=.162*jump;
      body.scale.y*=1+.181*Math.sin(leap*tau);
      a.arms.forEach(arm=>{arm.rotation.x-=.932*jump;});
    }
    a.splash.forEach((p,i)=>{
      p.scale.set(.107*jump,.167*jump,.083*jump);
      p.position.set(.637+Math.cos(i*2.39)*leap*1.128,1.19+jump*(1.16+i*.183),.852+Math.sin(i*2.39)*leap);
    });
  }

  const up=new T.Vector3(0,1,0);
  function pose(a, time, still) {
    const { body, head, status, arms } = a;
    const t = time + a.phase;
    const coding = status === 'CODING' || a.host || a.partner || status==='FAZA_HELPING', blocked = status === 'BLOCKED';
    const tap = still ? 0 : Math.sin(t*15.3);
    const drift = still ? 0 : Math.sin(t*2.19);
    // The desk springs under a landing. The pedestal and its projected name stay fixed.
    const cupAge = rain ? rain.age-((a.slot+1)%4)*.17-1.124 : -1;
    const impact = Math.max(cupAge, (pokes.get(a.id) ?? -1)-.708, (a.event?.elapsed ?? -1)-.921);
    const bounce = !still && impact>0 ? Math.exp(-impact*5.15)*Math.sin(impact*21) : 0;
    a.desk.position.y = a.gm ? 0 : (coding ? .032*Math.abs(tap):.014*drift)-.103*bounce;
    a.desk.rotation.z = a.gm ? 0 : (coding ? .014*tap:0)+.029*bounce;
    const blink = Math.min(1,Math.abs(frac(t*.244)-.41)*39);
    a.eyes.scale.y = still || a.gm || blocked ? 1 : .091+.909*blink;
    head.rotation.set(-.28 + (coding ? tap*.051 : drift*.042),
      still ? 0 : .094*Math.sin(t*1.625), blocked ? .16*(still ? 1 : Math.sin(t*7)) : drift*.034);
    body.rotation.set(0,0,blocked && !still ? .084*Math.sin(t*9.88) : 0);
    body.position.set(0,status === 'THINKING' ? .154+.111*drift :
      coding ? .044*Math.abs(tap) : .047*drift,0);
    body.scale.setScalar(1);
    arms.forEach((arm,i) => {
      const side = sides[i];
      arm.rotation.set(coding ? -.179-.251*side*tap : -.046*drift,
        coding ? -.265*side : 0, blocked ? side*(.144+.117*drift) : 0);
    });
    if (a.rotor) a.rotor.rotation.y = still ? -.21 : t*5.21;
    if (a.mug) {
      const sip = still ? 0 : smooth((Math.cos(t*1.204)-.258)/.66);
      a.mug.position.set(.813-.488*sip,1.098+.439*sip,.837);
      a.mug.rotation.x = -.443*sip;
      arms[1].rotation.y = -.389*sip;
      arms[1].rotation.x = -.79*sip;
    }
    if (a.lens) {
      const sweep = status === 'TESTING' && !still ? .5+.5*Math.sin(t*2.834) : 0;
      a.lens.position.set(1.085-.416*sweep,1.529+.204*sweep,.881);
      a.lens.rotation.z = -.284*sweep;
      if (a.laser) {
        a.laser.position.y = still ? 0 : .197*Math.sin(t*5.29);
        a.scan.position.set(a.lens.position.x-.12,a.lens.position.y-.434,.861);
        a.scan.rotation.z = -.315;
        arms[1].rotation.x = -.316-.238*sweep;
      }
    }
    if (a.bulb) {
      a.bulb.position.x = -1.071 + .129*drift;
      a.bulb.position.y = 2.571+.085*drift;
      a.bulb.rotation.y = still ? 0 : t*3;
    }
    if (a.beacon) {
      a.beacon.rotation.y = time*4;
      const pulse = still ? 1.21 : 1.211+.767*Math.sin(t*8.33);
      a.flare.scale.set(pulse,1,pulse);
      a.beacon.scale.setScalar(still ? 1 : 1+.144*Math.sin(t*8.33));
      a.smoke.forEach((p,i) => {
        const f = frac(i*.2+(still ? .1 : t*.81));
        p.position.set(1.014+.217*Math.sin(f*5),1.783+f*1.413,.173);
        p.scale.setScalar(.37*Math.sin(f*Math.PI));
      });
    }
    a.sparks?.forEach((p,i) => {
      const f = frac(i*.169 + (still ? .03 : t*1.826));
      const sign = sides[i%2];
      p.position.set(sign*(.482+.507*f),.838+.713*Math.sin(f*Math.PI),.831+.397*f);
      p.rotation.z = -sign*(.244+f*1.18);
      p.scale.set(.045,.194*(1-f),.045);
    });
    a.dial.rotation.y = still ? -.521 : t*.43;
    animatePilot(a,t,still);
    if(a.cane)victoryPose(a);
    if (a.event) transition(a);
  }

  let selected = null, width = 0, height = 0, disposed = false;
  let lastState = {}, lastAnchors = '', motionOff = !!reducedMotion;
  const actors = new Map(), hits = [];
  const ray = new T.Raycaster(), pointer = new T.Vector2();
  function makeActor(e) {
    const gm = e.id === 'gm', avatar = e.avatar || {};
    const a = {
      id: e.id, avatar, gm, attachments:[], voice:e.voiceName, loot: e.equipment, event: events.get(e.id), slot: actors.size-1, phase: actors.size*1.388, root: joint(rig, e.id), status: gm ? 'GM' : e.status,
      color: tint(avatar.primaryColor,gm ? 'sun' : 'mint'),
      accent: gm ? 'gold' : tint(avatar.accentColor,'sky')
    };
    station(a);
    if(!gm) {
      a.energy=joint(a.root,'Karak energy');
      shape(a.energy,'slab','ink',0,0,0,1.273,.198,.086);
      a.gauge=shape(a.energy,'slab','mint',0,0,.061,1.157,.099,.036,'light');
      shape(a.energy,'slab','gold',.658,0,0,.067,.085,.051,'light');
    }
    robot(a, avatar);
    accessories(a, avatar);
    effects(a);
    tools(a);
    const target = new T.Mesh(geo.box, enamel);
    target.scale.set(2.72,2.85,1.968);
    target.position.set(0,1.296,0);
    target.userData={ id:e.id,desk:true };
    a.root.add(target);
    const headHit = new T.Mesh(geo.box,enamel);
    headHit.scale.set(2.16,1.912,1.34);
    headHit.position.set(0,1.827,-.071);
    headHit.userData={id:e.id,pilot:true};
    a.body.add(headHit);
    if (a.status !== 'FIRED') hits.push(target,headHit);
    return a;
  }
  // Larger teams use paired desks around a clear command aisle. Depth is
  // already in screen space, so a row leaves room for a pilot and its label.
  function teamSeating(count,aspect,narrow) {
    const columns=Math.max(narrow?1:2,Math.round((Math.sqrt((count+2)*Math.min(aspect,2.1))-1)/2));
    const rows=narrow ? Math.ceil((count+2)/(columns*2+1)) : Math.max(3,Math.ceil(count/(columns*2)));
    const rear=Math.floor((rows-1)/2), pitch=5.35;
    // The crown has a taller silhouette than a pilot's hat.
    const depth=row=>row*pitch-(narrow && row<0 ? .95 : 0);
    const depths=Array.from({length:rows},(_,i)=>i-rear);
    // Fill the outside of the table before the two seats closest to the GM.
    const order=[...depths.filter(r=>r!==0),0];
    const points=[];
    // Widen the two wings on taller layouts without adding a row or scaling the pilots.
    const spacing=narrow ? 4.28*Math.max(1,Math.min(1.5,rows*aspect/(2*columns))) : 4.53;
    for(let col=columns;col>0;col--) {
      for(const row of order) {
        const x=spacing*col+(!narrow && row===0 ? 1 : 0);
        for(const sign of sides)if(points.length<count)points.push([sign*x,depth(row)]);
      }
    }
    // On phones put the display and tea behind the team. Reserve the central
    // desks at depths 0 and 1 for the director and the battle respectively.
    if(narrow)for(const row of depths) {
      if(row!==0 && row!==1 && points.length<count)points.push([0,depth(row)]);
    }
    return {points,back:depth(-rear-1)};
  }
  function composition(count, aspect) {
    const pair=(x,z)=>[[-x,z],[x,z]];
    const narrow=aspect<1.28 && count>=4;
    const mobile = [
      [],[],[],[], [...pair(2.13,-4.92),...pair(2.13,4.88)],
      [...pair(2.13,-4.92),...pair(4.29,.12),[0,4.96]],
      [...pair(2.13,-4.92),...pair(4.29,.12),...pair(2.13,4.88)],
      [...pair(4.08,-4.85),[0,-5.25],...pair(4.23,.12),...pair(2.13,4.87)],
      [...pair(4.08,-4.85),[0,-5.25],...pair(4.23,.12),...pair(4.08,4.91),[0,5.194]],
    ];
    const wide = [
      [],[[4.257,.813]],pair(4.428,.665),[...pair(4.311,-1.869),[-4.136,3.221]],
      [...pair(4.366,-2.442),...pair(4.253,2.58)],
      [...pair(4.185,-3.54),[-7.183,.145],...pair(4.344,2.685)],
      [...pair(4.079,-3.517),...pair(7.273,.264),...pair(4.17,3.71)],
      [...pair(4.091,-3.775),...pair(8.141,-1.914),...pair(4.09,3.236),[-7.973,3.157]],
      [...pair(4.091,-3.775),...pair(8.141,-1.914),...pair(4.09,3.236),...pair(7.973,3.157)],
      // The display shares the back row with the ninth desk. Keep the two
      // side seats clear of the GM, and retain a center aisle for tea/battles.
      [...pair(7.62,-5.22),...pair(9.65,0),...pair(3.81,5.22),...pair(8.36,5.22),[-3.48,-5.15]]
    ];
    const fixed=(narrow ? mobile : wide)[count];
    const team=fixed ? null : teamSeating(count,aspect,narrow);
    const points=fixed ?? team.points;
    const spread=1+Math.min(.459, Math.max(0,(aspect-1.511)*.488));
    for (const point of points) point[0]*=spread;
    points.unshift([0,0]);
    const movie = narrow ? [-1.992,team?.back ?? -9.16] : count===9 ? [2.56*spread,-5.15] : [0,-5.315];
    const corner = narrow ? [2.73,team?.back ?? -9.058] : [0,4.101];
    if (battle && narrow && !team) {
      for(const p of points)if(p[1]>4 && Math.abs(p[0])===2.13)p[0]=Math.sign(p[0])*3.513;
      if(count===5)points[5]=corner;
      if(count>=8)points[8]=corner;
    }
    const all = [...points,movie,corner,[0,4.446]];
    const edgeX=Math.max(...all.map(p=>Math.abs(p[0])));
    const rear=Math.min(...all.map(p=>p[1]));
    const front=Math.max(...all.map(p=>p[1]));
    const cz=(rear+front)*.5, edgeZ=(front-rear)*.5;
    // The rounded deck follows |x|^(2/.555) + |z|^(2/.555) = 1.
    // Keep the full pedestal inside the corners, including its outer rim.
    const cornerScale=team ? 1.02*Math.pow(2,deckCurve/2) : 0;
    const rx=Math.max(3.898,edgeX+2.422,(edgeX+1.7)*cornerScale);
    const rz=Math.max(edgeZ+1.997,(edgeZ+.96)*cornerScale);
    deck.position.set(0,0,cz/sin);
    deck.scale.set(rx,1,rz/sin);
    theatre.position.set(movie[0],.012,movie[1]/sin);
    tea.position.set(corner[0],.012,corner[1]/sin);
    const spareCorner = narrow && (!fixed || (count!==5 && count<8));
    tea.scale.setScalar(battle && !spareCorner ? 0 : 1);
    const captionSpace=!narrow && count>=9 ? 1.08 : 0;
    const top=captionSpace+Math.max(rz-cz+.61,3.012-movie[1],...points.map(p=>4.182-p[1]));
    const bottom=Math.min(-front-2.615,-cz-rz-.61);
    const span=Math.max(top-bottom,(2*rx+.657)/aspect);
    const center=(top+bottom)*.5;
    // Pull the orthographic camera back only if the near row would clip.
    cameraDistance=Math.max(40,(Math.abs(cz)+rz)*cos/sin+8);
    camera.far=Math.max(100,2*cameraDistance+10);
    camera.top=center+span*.5; camera.bottom=center-span*.5;
    camera.left=-span*aspect*.5; camera.right=span*aspect*.5;
    camera.zoom=1;
    camera.position.set(0,sin*cameraDistance,cos*cameraDistance);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    return { points, span };
  }
  function layout() {
    const {points,span}=composition(actors.size-1,width/height);
    let index = 0;
    const anchors = [];
    for (const a of actors.values()) {
      const [x, z] = points[index++];
      a.root.position.set(x,0,z/sin);
      a.root.rotation.y = -.322*Math.sign(x);
      a.root.scale.setScalar(a.gm ? 1.19 : 1);
    }
    for (const a of actors.values()) {
      const {x,z:zWorld}=a.root.position, z=zWorld*sin;
      const uv = new T.Vector3(x, 0, z/sin + (a.gm ? 2.02 : 1.709)).project(camera);
      a.body.position.set(0,0,0);
      a.body.rotation.set(0,0,0);
      a.body.scale.setScalar(1);
      a.head.rotation.set(-.28,0,0);
      a.head.position.y=1.72;
      if (a.rotor) a.rotor.rotation.y = -.21;
      // Project the upper silhouette, including hats, for the DOM speech bubbles.
      a.head.updateWorldMatrix(true, true);
      let ceiling = -Infinity;
      const bounds = new T.Box3();
      a.head.traverse(part => {
        const kind = part.userData.draw?.kind;
        if (!kind) return;
        if (!geo[kind].boundingBox) geo[kind].computeBoundingBox();
        bounds.copy(geo[kind].boundingBox).applyMatrix4(part.matrixWorld);
        ceiling = Math.max(ceiling, bounds.max.y*cos - bounds.min.z*sin);
      });
      if(a.energy) {
        const top = Math.max(3.112,ceiling + z-.163);
        a.energy.position.set(0,(top+.164)/cos,0);
        a.energy.rotation.set(-elevation,-a.root.rotation.y,0,'YXZ');
        ceiling=top+.26-z;
      }
      const labelTop = Math.max(0, Math.floor((camera.top-ceiling-.061) * height/span));
      anchors.push({
        id: a.id, x: Math.round((uv.x+1)*width/2), y: Math.round((1-uv.y)*height/2),
        top: labelTop, visible: !winner && a.event?.kind !== 'leave'
      });
      pose(a, elapsed, frozen());
    }
    const key = JSON.stringify(anchors);
    if (key !== lastAnchors) {
      lastAnchors = key;
      onAnchors?.(anchors);
    }
    particles(elapsed);
    draw();
  }
  let elapsed = 0, raf = 0, previousTime = 0, signature = '';
  const events = new Map();
  let hires = new Set();
  const frozen = () => motionOff || !!lastState.paused;
  // Only the canvas drawing buffer adapts. Labels, raycasts and camera framing
  // remain in CSS pixels. Do not mistake intentional idle pacing for GPU lag.
  let focused=true, inView=true, paneVisible=true, received=false, needsLayout=false;
  let lastView='', activeUntil=0, pressure=0, recovery=0;
  const present=()=>!disposed && !document.hidden && paneVisible && inView && width>0 && height>0;
  const nativeRatio=()=>Math.min(window.devicePixelRatio || 1,1.75);
  function setRatio(value) {
    if(renderer.getPixelRatio()!==value) renderer.setPixelRatio(value);
    pressure=recovery=0;
  }
  function adaptResolution(dt) {
    pressure=dt>.043 && dt<1 ? pressure+1 : 0;
    recovery=dt<.024 ? recovery+1 : 0;
    const ratio=renderer.getPixelRatio();
    if(pressure>=8) {
      // Keep at least 1 physical pixel per CSS pixel on high-density screens.
      const floor=nativeRatio()>1 ? 1 : .82;
      setRatio(Math.min(ratio,Math.max(floor,ratio*.82)));
    } else if(recovery>=90) setRatio(Math.min(nativeRatio(),ratio/.82));
  }
  function animate(now) {
    raf = 0;
    if (!present() || !focused || frozen()) return;
    const dt = (now - previousTime)/1000;
    const quiet = now>activeUntil && !speaker && !grab && !battle && !winner && !rain &&
      !spot && !alert && !events.size && !pokes.size && !arrivals.size && !clearSkies.size;
    // Allow a little timestamp jitter at 60 Hz. Stay on requestAnimationFrame
    // so interactions and speech can wake the next frame without a timer.
    if (dt >= (quiet ? .049 : .0155)) {
      if(!quiet)adaptResolution(dt);
      else pressure=recovery=0;
      previousTime = now;
      const speed = winner ? .313 : lastState.turbo ? 1.44 : 1;
      elapsed += Math.min(dt,.125)*speed;
      for(const [id,age] of pokes) {
        if(age+dt>.831)pokes.delete(id);
        else pokes.set(id,age+dt);
      }
      let expired = advanceActivity(dt);
      for (const [id, event] of events) {
        event.elapsed += dt;
        if (event.elapsed > 2.084) { events.delete(id); expired = true; }
      }
      if (expired) { update(lastState); return; }
      particles(elapsed);
      for (const a of actors.values()) pose(a, elapsed, false);
      draw();
    }
    raf = requestAnimationFrame(animate);
  }
  function schedule() {
    if (!present() || !focused || frozen() || !received) {
      pressure=recovery=0;
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf) {
      previousTime = performance.now();
      raf = requestAnimationFrame(animate);
    }
  }
  function update(state) {
    if (disposed) return;
    lastState = state;
    received=true;
    if(!present()) {needsLayout=true;schedule();return;}
    refreshRadar(state);
    const employees = list(state.employees).filter(e=>e?.id);
    const roster = employees.filter(e =>
      e.id && e.id !== 'gm' && e.visible !== false && !e.archived && !['FIRED','ARCHIVED'].includes(e.status)
    );
    // A rapid undo/re-hire supersedes its previous launch without leaving a second rig.
    for (const e of roster) if (events.get(e.id)?.kind === 'leave') events.delete(e.id);
    // Keep a departing pilot in the former slot while the archive door closes.
    const arrivals = new Set(roster.filter(e => e.status === 'HIRED').map(e => e.id));
    if (frozen()) events.clear();
    else {
      for (const id of arrivals)
        if (!hires.has(id)) events.set(id, { kind:'join', elapsed:0 });
      for (const e of employees) {
        if (e.status !== 'FIRED' || !actors.has(e.id)) continue;
        const a = actors.get(e.id);
        if (a.gm || a.event?.kind === 'leave') continue;
        events.set(e.id, { kind:'leave', elapsed:0, employee: { ...e, avatar:a.avatar }, slot:a.slot });
      }
    }
    hires = arrivals;
    const leaving = Array.from(events.values()).filter(e => e.kind === 'leave');
    const visible = roster.slice();
    for (const e of leaving.sort((a,b) => a.slot-b.slot)) visible.splice(e.slot,0,e.employee);
    for (const id of events.keys()) if (!visible.some(e => e.id === id)) events.delete(id);
    const crew = [{...state.gm,id:'gm'}, ...visible.map(e=>({...e}))];
    readActivity(state,crew);
    const key = JSON.stringify([crew.map(e => [e.id,e.status,e.avatar,e.voiceName,[...e.equipment],events.get(e.id)?.kind]),activityKey()]);
    // Heartbeats and speech transcripts often change with no 3D change.
    const view=JSON.stringify([selected,frozen(),radarKey,battle?.hp,battle?.maximum,
      crew.map(e=>[e.karakEnergy,e.pairedWithId,e.helpingTargetId,e.pokedAt])]);
    if(signature===key && view===lastView && !needsLayout){schedule();return;}
    lastView=view;
    needsLayout=false;
    activeUntil=performance.now()+10000;
    if(frozen())setRatio(nativeRatio());
    if (signature !== key) {
      signature = key;
      for (const a of actors.values()) rig.remove(a.root,...a.attachments);
      actors.clear();
      hits.length = 0;
      hits.push(panelHit);
      for (const e of crew) actors.set(e.id, makeActor(e));
      buildActivity();
      collect();
    }
    for(const a of actors.values()) { a.host=null; a.partner=null; }
    for(const e of crew) {
      const a=actors.get(e.id), b=actors.get(e.helpingTargetId||e.pairedWithId);
      if(a.cane || b?.cane)continue;
      if(!b||a.gm||b.gm||a===b||a.event||b.event||a.host||b.host||a.partner||b.partner)continue;
      if(e.status!=='FAZA_HELPING' && !e.helpingTargetId)continue;
      a.host=b.id; b.partner=a.id;
    }
    if(grab && (winner || state.paused || (!grab.preview && !actors.has(grab.id)))) cancelGrab();
    if(frozen())pokes.clear();
    for (const a of actors.values()) {
      a.marker.scale.setScalar(a.id === selected ? 3.55 : 0);
      if (!a.energy) continue;
      const level=crew[a.slot+1]?.karakEnergy;
      const k=Number.isFinite(level) ? clamp(level/100) : 1;
      a.gauge.scale.x=1.157*k;
      a.gauge.position.x=.5785*(k-1);
      a.gauge.userData.draw.color.setHex(k>.55?colors.mint:k>.25?colors.gold:colors.coral);
    }
    layout();
    schedule();
  }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (disposed || (width === w && height === h)) return;
    width = w; height = h;
    if (!width || !height) { schedule(); return; }
    setRatio(nativeRatio());
    renderer.setSize(width, height, false);
    needsLayout=true;
    if(received)update(lastState);
  }
  // Input proxies stay on the desks. A second box follows the head, so a
  // visitor at a shared console is still selectable independently.
  const toLocalId = id => id;
  const plane = new T.Plane(new T.Vector3(0,1,0),0);
  const surface = new T.Vector3();
  const pokes = new Map();
  let grab = null, speaker = null, volume = 0;
  function pointerLocation(e) {
    const box=canvas.getBoundingClientRect();
    pointer.set((e.clientX-box.left)/box.width*2-1,1-(e.clientY-box.top)/box.height*2);
    ray.setFromCamera(pointer,camera);
    ray.ray.intersectPlane(plane,surface);
  }
  function objectUnderPointer(e, desksOnly = false) {
    pointerLocation(e);
    const result=ray.intersectObjects(hits,false);
    if (desksOnly) return result.find(h=>h.object.userData.desk)?.object;
    return result.find(h=>h.object.userData.pilot)?.object || result[0]?.object;
  }
  function repaint() {
    if (!present() || !actors.size) return;
    for(const a of actors.values()) pose(a,elapsed,frozen());
    draw();
  }
  function start(e) {
    if (e.button!==0 || !e.isPrimary || grab || disposed || winner) return;
    const item=objectUnderPointer(e);
    if(!item)return;
    grab={pointer:e.pointerId, id:item.userData.id, preview:item===panelHit, x:e.clientX, y:e.clientY,
      origin:surface.clone(),delta:new T.Vector3(),dragging:false,target:null};
    canvas.setPointerCapture?.(e.pointerId);
  }
  function move(e) {
    if (!grab) {
      if (e.pointerType==='mouse') {
        const item=objectUnderPointer(e);
        onHover?.(item?.userData.id || null);
        canvas.style.cursor = item ? item===panelHit||item.userData.id==='gm'?'pointer':'grab':'';
      }
      return;
    }
    if (e.pointerId!==grab.pointer) return;
    const a=actors.get(grab.id);
    const moved=Math.hypot(e.clientX-grab.x,e.clientY-grab.y)>7;
    if (!grab.dragging && !moved) return;
    if (!a || a.gm || a.event || lastState.paused) { grab.cancelled=true;return; }
    grab.dragging=true;
    canvas.style.cursor='grabbing';
    const id=objectUnderPointer(e,true)?.userData.id;
    grab.target=id && id!==a.id && id!=='gm' ? id : null;
    grab.delta.copy(surface).sub(grab.origin);
    if (frozen()) repaint();
  }
  function cancelGrab() {
    if(!grab)return;
    const old=grab;
    grab=null;
    if(canvas.hasPointerCapture?.(old.pointer))canvas.releasePointerCapture(old.pointer);
    canvas.style.cursor='';
    if(old.dragging)repaint();
  }
  function release(e) {
    if (!grab || e.pointerId!==grab.pointer) return;
    if (Math.hypot(e.clientX-grab.x,e.clientY-grab.y)>7) move(e);
    const old=grab;
    cancelGrab();
    if(old.cancelled)return;
    if (old.preview) { onPreview?.();return; }
    const a=actors.get(old.id);
    if(!a || a.status==='FIRED') return;
    if (old.dragging) {
      const b = actors.get(old.target);
      if (!lastState.paused && b && !b.gm && b.status!=='FIRED')
        onAction?.('DRAG_PAIR_FAZA',{helperId:a.id,targetId:b.id});
      return;
    }
    if (!a.gm && !lastState.paused && a.status==='IDLE') {
      if(!motionOff)pokes.set(a.id,0);
      onAction?.('POKE_BOT',{id:a.id});
    }
    onSelect?.(a.id);
  }
  const bindings=[
    ['pointerdown',start],['pointermove',move],['pointerup',release],
    ['pointercancel',cancelGrab],['lostpointercapture',cancelGrab],['pointerleave',()=>onHover?.(null)]
  ];
  function visibleChange() {
    if(disposed)return;
    if(!present() || !focused)cancelGrab();
    if(present() && needsLayout && received)update(lastState);
    else schedule();
  }
  function blur(){focused=false;visibleChange();}
  function focus(){focused=true;activeUntil=performance.now()+10000;visibleChange();}
  const viewport=typeof IntersectionObserver==='function' ? new IntersectionObserver(entries=>{
    const next=entries[entries.length-1]?.isIntersecting;
    if(typeof next!=='boolean' || next===inView)return;
    inView=next;
    visibleChange();
  }) : null;
  viewport?.observe(container);
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  document.addEventListener('visibilitychange',visibleChange);
  window.addEventListener('blur',blur);
  window.addEventListener('focus',focus);
  resize();
  for(const [type,fn] of bindings)canvas.addEventListener(type,fn);

  const api = {
    update,
    setVisible(value) {
      if (paneVisible === !!value || disposed) return;
      paneVisible = !!value;
      visibleChange();
    },
    select(id) {
      if (selected === id || disposed) return;
      selected = id;
      update(lastState);
    },
    setSpeech(id,amplitude=0) {
      if (disposed) return;
      const previous=speaker;
      volume=Number.isFinite(amplitude)?clamp(amplitude):0;
      speaker=volume>0?toLocalId(id):null;
      // In reduced motion only the speaker indicator changes.
      if(frozen() && previous!==speaker)repaint();
    },
    setReducedMotion(value) {
      if (motionOff === !!value || disposed) return;
      motionOff = !!value;
      update(lastState);
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange',visibleChange);
      window.removeEventListener('blur',blur);
      window.removeEventListener('focus',focus);
      viewport?.disconnect();
      observer.disconnect();
      cancelGrab();
      for(const [type,fn] of bindings)canvas.removeEventListener(type,fn);
      for (const { mesh } of batches.values()) mesh.dispose();
      for (const map of maps) map.dispose();
      for (const geometry of Object.values(geo)) geometry.dispose();
      for (const material of new Set(Object.values(finishes))) material.dispose();
      renderer.dispose();
      canvas.remove();
    }
  };
  api.dispose = api.destroy;
  return api;
}
