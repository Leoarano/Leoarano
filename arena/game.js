{
const $ = id => document.getElementById(id), T = Sim.TYPES, ME = 0;
const COLORS = [0x2f86e0, 0xd8342f, 0x9a4fd0, 0x22a87f], hex = c => '#' + c.toString(16).padStart(6, '0');
const PLAYERS = [{ name: 'Tú' }, { name: 'Brutus', bot: true }, { name: 'Casio', bot: true }, { name: 'Máximo', bot: true }], BODY = ['knight', 'barbarian', 'mage', 'rogue'];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, tool = k => k < 0 ? Sim.SWORD : T[k];

// Preferencias: dificultad y mano, recordadas en este aparato
const pref = { lvl: 'facil', side: 'diestro' };
try { Object.assign(pref, JSON.parse(localStorage.getItem('coliseo') || '{}')); } catch {}
if (!Sim.LEVELS[pref.lvl]) pref.lvl = 'facil';
$('lvl').innerHTML = Object.entries(Sim.LEVELS).map(([k, v]) => `<input type="radio" name="lvl" id="l-${k}" value="${k}"><label for="l-${k}">${v.name}</label>`).join('');
$('l-' + pref.lvl).checked = true; $(pref.side === 'zurdo' ? 'zurdo' : 'diestro').checked = true;
const setSide = () => $('game').classList.toggle('zurdo', pref.side === 'zurdo'); setSide();
$('start').addEventListener('change', e => { pref[e.target.name] = e.target.value; setSide(); try { localStorage.setItem('coliseo', JSON.stringify(pref)); } catch {} });
$('types').innerHTML = [T[0], Sim.SWORD, ...T.slice(1)].map(t => `<li>${t.name}<b>${t.dmg}</b></li>`).join('');

// ---------- Escena ----------
const ren = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio || 1, 1.75);
ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.02;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xe9bd84, 30, 80);
const cam = new THREE.PerspectiveCamera(40, 1, .5, 140);
Models.sky(scene, ren);
scene.add(new THREE.HemisphereLight(0xcfe6ff, 0xb87a45, .55));
const sun = new THREE.DirectionalLight(0xffdfae, 3.3); sun.position.set(-13, 19, 6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 5, far: 45 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
scene.add(sun);
let world;

let W = 1, H = 1, away = 18;
function size() {
  W = $('game').clientWidth; H = $('game').clientHeight; ren.setPixelRatio(ratio); ren.setSize(W, H, false);
  cam.aspect = W / H; cam.updateProjectionMatrix();
  away = Math.max(15.5, Math.min(27, 10.5 / (2 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect)));
}
const ro = new ResizeObserver(size); ro.observe($('game')); size();

const flat = (g, c, o) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m; };
const rings = COLORS.map((c, i) => flat(new THREE.RingGeometry(.6, i ? .7 : .78, 32), c, i ? .7 : .95));
const ringO = flat(new THREE.RingGeometry(.75, .95, 28), 0xffffff, .95), ringE = flat(new THREE.RingGeometry(.7, .92, 28), 0xe01f2d, .95);
const lineG = new THREE.PlaneGeometry(.34, 1); lineG.translate(0, .5, 0); const line = flat(lineG, 0xffffff, .65);

// Estela de la espada, escudo desplegado y halo de la Fuerza
const fan = document.createElement('canvas'); fan.width = 128; fan.height = 8; { const x = fan.getContext('2d'), q = x.createLinearGradient(0, 0, 128, 0); q.addColorStop(0, '#fff0'); q.addColorStop(.75, '#fff9'); q.addColorStop(1, '#fff'); x.fillStyle = q; x.fillRect(0, 0, 128, 8); }
const fanT = new THREE.CanvasTexture(fan), orb = document.createElement('canvas'); orb.width = orb.height = 128; { const x = orb.getContext('2d'), q = x.createRadialGradient(64, 64, 20, 64, 64, 64); q.addColorStop(0, '#9fd8ff55'); q.addColorStop(.7, '#6fc2ff88'); q.addColorStop(1, '#6fc2ff00'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); }
const orbT = new THREE.CanvasTexture(orb), glow = (map, color, side) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
const trail = COLORS.map(() => { const g = new THREE.RingGeometry(.75, 2.1, 28, 1, -.5, 2.6), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (Math.atan2(p.getY(i), p.getX(i)) + .5) / 2.6, .5); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, glow(fanT, 0xfff0c8)); scene.add(m); return m; });
const wards = COLORS.map(() => { const g = new THREE.CylinderGeometry(.95, .95, 1.5, 24, 1, true, -1.1, 2.2), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x7fcbff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); scene.add(m); return m; });
const halos = COLORS.map(() => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbT, color: 0x5ab4ff, transparent: true, depthWrite: false })); h.visible = false; scene.add(h); return h; });
// Sombras simples para cuando el celular no puede con las reales
const blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5a2a10, transparent: true, opacity: .32, depthWrite: false }), 24); blobs.frustumCulled = false; scene.add(blobs);
const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(.17, .17, .17), new THREE.MeshLambertMaterial(), 140); bits.frustumCulled = false; scene.add(bits);
const bit = Array.from({ length: 140 }, () => ({ t: 0 })), col = new THREE.Color(); let bitN = 0;
bit.forEach((_, i) => bits.setColorAt(i, col.setHex(0xffffff)));
const DUST = [0x1f8f5a, 0xe8384a, 0xd9853b, 0x9a5a2a, 0x59c7d6, 0xe9f1f0];
function burst(x, y, z, c, n, pow) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, v = pow * (.4 + Math.random());
    bit[bitN] = { t: .7, x, y, z, vx: Math.cos(a) * v, vy: 2 + Math.random() * pow, vz: Math.sin(a) * v };
    bits.setColorAt(bitN, col.setHex(c)); bitN = (bitN + 1) % 140;
  }
  bits.instanceColor.needsUpdate = true;
}

// ---------- Sonido, generado al momento ----------
let ac, noise, mute = false;
function wake() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    ac.resume()?.catch?.(() => {});
  } catch { ac = null; }
}
function snd(kind, f0, f1, len, vol) {
  if (!ac || mute || ac.state !== 'running') return;
  const t = ac.currentTime, g = ac.createGain(); let s;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  if (kind === 'n') { s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); s.connect(f).connect(g); }
  else { s = ac.createOscillator(); s.type = kind; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + len); s.connect(g); }
  g.connect(ac.destination); s.start(t); s.stop(t + len);
}
$('mute').onclick = () => { mute = !mute; $('mute').setAttribute('aria-pressed', mute); };

// ---------- Controles ----------
const stick = { id: null, x: 0, z: 0, ox: 0, oy: 0 }, act = { id: null, x: 0, z: 0, ox: 0, oy: 0, fire: false, held: false }, keys = {}; let guard = null, cutNow = false;
let playing = false, count = 0;
const knob = () => $('knob').style.transform = `translate(${stick.x * 42}px,${stick.z * 42}px)`;
function letGo() { Object.assign(stick, { id: null, x: 0, z: 0 }); $('stick').style.cssText = ''; knob(); }
function lower() { guard = null; $('shield').classList.remove('on'); }
function dropAct() { Object.assign(act, { id: null, x: 0, z: 0, held: false }); $('act').classList.remove('on'); }
$('game').addEventListener('pointerdown', e => {
  if (!playing || e.target.closest('button') || stick.id !== null) return;
  e.preventDefault();
  Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY });
  $('stick').style.left = e.clientX + 'px'; $('stick').style.top = e.clientY + 'px';
});
$('act').addEventListener('pointerdown', e => {
  if (!playing || act.id !== null) return;
  e.preventDefault(); $('act').classList.add('on');
  // Agarrar responde al tocar; lanzar espera a que sueltes, para poder apuntar
  if (sim.f[ME].hold < 0) act.fire = true;
  Object.assign(act, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, z: 0, held: sim.f[ME].hold >= 0 });
});
addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) {
    const x = (e.clientX - stick.ox) / 46, y = (e.clientY - stick.oy) / 46, l = Math.max(1, Math.hypot(x, y));
    stick.x = x / l; stick.z = y / l; if (Math.hypot(x, y) < .15) stick.x = stick.z = 0; knob();
  } else if (e.pointerId === act.id && act.held) {
    const x = e.clientX - act.ox, y = e.clientY - act.oy, on = Math.hypot(x, y) > 22; act.x = on ? x : 0; act.z = on ? y : 0;
  }
});
$('shield').addEventListener('pointerdown', e => { if (!playing || guard !== null) return; e.preventDefault(); guard = e.pointerId; $('shield').classList.add('on'); });
$('cut').addEventListener('pointerdown', e => { if (!playing) return; e.preventDefault(); cutNow = true; $('cut').classList.add('on'); setTimeout(() => $('cut').classList.remove('on'), 120); });
let shot = null;
addEventListener('pointerup', e => {
  if (e.pointerId === stick.id) letGo();
  if (e.pointerId === guard) lower();
  if (e.pointerId === act.id) { if (act.held) { act.fire = true; shot = { x: act.x, z: act.z }; } dropAct(); }
});
addEventListener('pointercancel', e => { if (e.pointerId === stick.id) letGo(); if (e.pointerId === guard) lower(); if (e.pointerId === act.id) dropAct(); });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (!playing || e.ctrlKey || e.metaKey) return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.code === 'Space' && !e.repeat) { act.fire = true; shot = null; }
  if (e.code === 'KeyF' && !e.repeat) cutNow = true;
  keys[e.code] = 1;
});
addEventListener('keyup', e => { delete keys[e.code]; });
addEventListener('blur', () => { for (const k in keys) delete keys[k]; letGo(); lower(); dropAct(); });
function read() {
  const x = (keys.KeyD || keys.ArrowRight || 0) - (keys.KeyA || keys.ArrowLeft || 0), z = (keys.KeyS || keys.ArrowDown || 0) - (keys.KeyW || keys.ArrowUp || 0);
  return { x: x || stick.x, z: z || stick.z, shield: guard !== null || !!(keys.ShiftLeft || keys.ShiftRight) };
}

// Con la mano: cerrar el puño junto a un objeto lo atrae, abrirla lo lanza,
// y mover rápido el puño sin objeto es un espadazo
let wasFist = false, letFly = false, pull = 0, swings = 0, slashFor = 0;
function hand(dt) {
  const h = Hand.state, out = { act: false, sword: false }; if (!h.on || !h.seen) return out;
  const has = sim.f[ME].hold >= 0;
  if (!wasFist && h.fist) pull = .45;
  if (wasFist && !h.fist && has) letFly = true;
  if (h.fist || !has) letFly = false;
  if (!h.fist || has) pull = 0;
  wasFist = h.fist;
  if (swings !== h.swings) { swings = h.swings; if (!has) { slashFor = .22; pull = 0; } }
  slashFor -= dt;
  out.act = has ? letFly : pull > 0 && Sim.reach(sim, ME) >= 0; out.sword = !has && slashFor > 0; pull -= dt;
  return out;
}

// ---------- Partida ----------
let sim, men = [], stuff = [], tags = [], fars = [], joy = 0, shake = 0, buffer = 0;
const near = document.createElement('div'); near.id = 'near'; near.innerHTML = '<span></span>';
function begin(players) {
  men.concat(stuff).forEach(o => scene.remove(o));
  sim = Sim.create((Math.random() * 2 ** 31) | 0, players);
  men = COLORS.map((c, i) => { const g = Models.fighter(BODY[i], c); scene.add(g); return g; });
  stuff = sim.o.map((o, i) => { const g = new THREE.Group(); g.add(Models.things[T[o.k].id]()); g.rotation.y = i * 2.4; scene.add(g); return g; });
  $('tags').innerHTML = '';
  tags = players.map((p, i) => { const d = document.createElement('div'); d.className = 'tag' + (i === ME ? ' me' : ''); d.innerHTML = `${p.name}<u><i></i></u>`; $('tags').append(d); return d; });
  fars = players.map((p, i) => { const d = document.createElement('div'); d.className = 'far'; d.style.borderLeftColor = hex(COLORS[i]); $('tags').append(d); return d; });
  $('tags').append(near);
  $('feed').innerHTML = ''; $('big').textContent = ''; score();
}
function score() {
  $('score').innerHTML = Sim.ranking(sim).map(r => `<div class="${r.i === ME ? 'me' : ''}"><i style="background:${hex(COLORS[r.i])}"></i><span>${r.name}</span><b>${r.ko}</b></div>`).join('');
}
const roster = all => PLAYERS.map((p, i) => ({ ...p, bot: all || !!p.bot, lvl: all ? 'medio' : pref.lvl }));
function play() {
  wake(); begin(roster(false)); playing = true; count = 3; act.fire = wasFist = letFly = cutNow = false; pull = slashFor = 0; swings = Hand.state.swings; lower(); shot = null; letGo(); dropAct();
  $('start').hidden = $('end').hidden = true; $('hud').hidden = false; $('tags').hidden = false;
  document.activeElement?.blur();
}
$('again').onclick = play;
const noHand = () => { Hand.stop(); $('cam').hidden = true; $('game').classList.remove('mano'); };
$('play').onclick = () => { noHand(); play(); };
const HELP = 'Con la mano: puño para atraer un objeto, ábrela para lanzarlo, y mueve el puño para dar espadazos. El video no sale de tu aparato.';
$('menu').onclick = () => { noHand(); say(HELP); $('end').hidden = true; $('start').hidden = false; begin(roster(true)); $('tags').hidden = true; };
const say = m => { $('note').textContent = m; };
$('playhand').onclick = async () => {
  wake(); $('play').disabled = $('playhand').disabled = true;
  say('Permite la cámara. Si la página se recarga, vuelve a tocar el botón.');
  try {
    await Hand.start($('vid'), p => say(`Cargando el detector de manos: ${Math.round(p * 100)} %`));
    say(HELP); $('cam').hidden = false; $('cam').style.height = Math.min(130, $('cam').querySelector('video').offsetWidth * $('vid').videoHeight / $('vid').videoWidth || 93) + 'px'; $('game').classList.add('mano'); play();
  } catch (e) {
    console.warn(e);
    say(e.name === 'NotAllowedError' ? 'No hay permiso para la cámara. Actívalo en los ajustes. Si abriste un enlace dentro de otra app, ábrelo en Chrome o Safari.'
      : e.name === 'NotFoundError' ? 'No encuentro una cámara en este aparato. Puedes jugar tocando la pantalla.'
      : e.name === 'NotReadableError' ? 'Otra aplicación está usando la cámara. Ciérrala y vuelve a intentar.'
      : 'No se pudo cargar el detector de manos. Revisa tu conexión y vuelve a intentar.');
  }
  $('play').disabled = $('playhand').disabled = false;
};
function finish() {
  playing = false; lower(); letGo(); dropAct();
  const r = Sim.ranking(sim), place = r.findIndex(x => x.i === ME);
  $('won').innerHTML = place ? `Quedaste<br>${place + 1}.º` : '¡Ganaste!';
  $('rank').innerHTML = r.map((x, i) => `<li class="${x.i === ME ? 'me' : ''}"><b>${i + 1}</b><span>${x.name}</span><b>${x.ko} KO</b></li>`).join('');
  setTimeout(() => { $('hud').hidden = $('tags').hidden = true; $('end').hidden = false; }, 1400);
}

const v3 = new THREE.Vector3();
function screen(x, y, z) { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H, v3.z < 1]; }
function pop(x, y, z, txt, cls = '') {
  const p = screen(x, y, z), d = document.createElement('div'); d.className = 'pop ' + cls; d.style.transform = `translate(${p[0]}px,${p[1]}px)`; d.innerHTML = `<span>${txt}</span>`;
  $('tags').append(d); setTimeout(() => d.remove(), 900);
}
function events() {
  for (const e of sim.ev) {
    const big = e.k !== undefined ? tool(e.k).dmg / 100 : 0, mine = e.i === ME || e.by === ME;
    if (e.e === 'hit') {
      burst(e.x, 1.2, e.z, e.k < 0 ? 0xffe2a0 : DUST[e.k], 8 + big * 22, 3 + big * 3);
      if (playing) pop(e.x, 2.3, e.z, '-' + e.dmg);
      if (sim.f[e.i].hp > 0) men[e.i].userData.once('ouch', 1.7, .08);
      if (mine) { shake = Math.max(shake, .1 + big * .5); if (e.i === ME && playing) navigator.vibrate?.(30 + big * 120); if (e.k < 0) snd('n', 3200, 700, .16, .45); snd('n', 900 - big * 600, 120, .2 + big * .2, .7); snd('square', 190 - big * 90, 45, .2 + big * .2, .3); }
      else snd('n', 500, 120, .15, .12);
    } else if (e.e === 'ko') {
      joy = 1; score(); snd('n', 700, 1100, 1.3, .22);
      const a = sim.f[e.by].name, b = sim.f[e.i].name, w = tool(e.k).con;
      $('feed').innerHTML = `<p>${e.by === ME ? `¡Noqueaste a ${b} con ${w}!` : e.i === ME ? `${a} te noqueó con ${w}` : `${a} noqueó a ${b} con ${w}`}</p>`;
    } else if (e.e === 'slash') { const u = men[e.i].userData; u.n = (u.n + 1) % 3; u.once('cut' + u.n, 2.6, .2); u.slash = .28; u.flip = u.n % 2; if (e.i === ME) snd('n', 1500, 4200, .13, .3); }
    else if (e.e === 'parry' || e.e === 'block') {
      burst(e.x, 1.2, e.z, 0xffe9a8, 12, 4); men[e.i].userData.flash = .3; if (e.i === ME) { shake = Math.max(shake, .12); if (playing) { pop(e.x, 2.3, e.z, e.e === 'block' ? 'Bloqueado' : 'Desviado', 'def'); navigator.vibrate?.(25); } }
      const v = mine ? .22 : .08; snd('triangle', 1900, 1500, .35, v); snd('square', 2750, 2300, .14, v * .4);
    } else if (e.e === 'break') { burst(e.x, 1.2, e.z, 0x9fdcff, 18, 4); if (e.i === ME && playing) { pop(e.x, 2.3, e.z, 'Escudo agotado', 'def'); snd('n', 1800, 200, .4, .5); } }
    else if (e.e === 'throw') { men[e.i].userData.once('toss', 2.6, .42); if (e.i === ME) snd('n', 500, 1800 - big * 1200, .22, .3); }
    else if (e.e === 'grab') { if (e.i === ME) { snd('sine', 160, 480 - big * 180, .4, .3); snd('sine', 243, 730 - big * 260, .4, .15); } }
    else if (e.e === 'crash') { burst(e.x, e.y, e.z, DUST[e.k], 9, 3); snd('n', 700, 200, .15, .12); }
    else if (e.e === 'land') { burst(e.x, .1, e.z, 0xd9a866, 4 + big * 8, 2); if (big > .4) snd('sine', 90, 40, .2, .2); }
    else if (e.e === 'end') { $('big').textContent = '¡Fin!'; joy = 1; snd('n', 700, 1100, 1.6, .25); finish(); }
  }
}

const put = (el, x, y, extra = '') => el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${extra}`;
function text(el, s) { if (el.textContent !== s) el.textContent = s; }
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const eye = new THREE.Vector3(0, 9, 20), look = new THREE.Vector3(), goal = new THREE.Vector3(), m4 = new THREE.Matrix4();

function draw(t, dt, wait) {
  const champ = sim.over ? Sim.ranking(sim)[0].i : -1;
  sim.f.forEach((f, i) => {
    const g = men[i], u = g.userData, down = f.dead > 0, spin = f.sw < .3 || f.block ? 30 : 14;
    g.position.set(f.x, 0, f.z); g.rotation.y = turn(g.rotation.y, Math.atan2(f.dx, f.dz), 1 - Math.exp(-spin * dt));
    g.visible = down ? f.dead > .6 : !(f.safe > 0 && playing && count <= 0 && Math.sin(t * 28) < -.3);
    u.tick(dt, Math.hypot(f.vx, f.vz), f.hold >= 0, f.block, down, i === champ);
    rings[i].visible = playing && !down; rings[i].position.set(f.x, .035, f.z);
    const s = trail[i], k = u.slash = Math.max(0, (u.slash || 0) - dt); s.visible = k > 0; if (k) { s.position.set(f.x, 1.05, f.z); s.rotation.y = g.rotation.y + Math.PI + (u.flip ? .8 : -.8) * (1 - k / .28) * 1.4 - .75; s.scale.z = 1; s.material.opacity = k / .28; }
    const w = wards[i]; u.flash = Math.max(0, (u.flash || 0) - dt); w.material.opacity += ((f.block ? .38 : 0) + u.flash * 1.8 - w.material.opacity) * Math.min(1, dt * 20); w.visible = w.material.opacity > .01 && !down; w.position.set(f.x, .95, f.z); w.rotation.y = g.rotation.y;
    halos[i].visible = f.hold >= 0 && g.visible;
  });
  sim.o.forEach((o, i) => {
    const g = stuff[i], inner = g.children[0], ty = T[o.k]; g.visible = o.st !== 'gone';
    if (o.st === 'held') { // flota a un costado, sostenido por la Fuerza
      const f = sim.f[o.by], q = men[o.by].rotation.y, fx = Math.sin(q), fz = Math.cos(q), far = .95 + ty.r * .5, k = 1 - Math.exp(-(9 - ty.dmg * .04) * dt);
      v3.set(f.x + fx * far * .75 + fz * far * .75, 1.05 + ty.r * .3 + Math.sin(t * 3 + i) * .1, f.z + fz * far * .75 - fx * far * .75); g.position.lerp(v3, k); g.rotation.y += dt * 1.1; inner.rotation.x += (Math.sin(t * 2 + i) * .18 - inner.rotation.x) * k;
      const h = halos[o.by], s = (1.5 + ty.r * 2.2) * (1 + Math.sin(t * 6) * .04); h.position.copy(g.position); h.position.y += ty.r * 1.1; h.scale.set(s, s, 1); g.visible = men[o.by].visible;
      if (Math.random() < dt * 14) { burst(g.position.x, g.position.y + ty.r, g.position.z, 0x8fd2ff, 1, .8); }
    } else if (o.st === 'fly') { g.position.lerp(v3.set(o.x, o.y, o.z), 1 - Math.exp(-30 * dt)); inner.rotation.x += dt * (5 + ty.v * .5); g.rotation.y = Math.atan2(o.vx, o.vz); }
    else { g.position.set(o.x, o.y, o.z); inner.rotation.x = Math.atan2(Math.sin(inner.rotation.x), Math.cos(inner.rotation.x)) * Math.exp(-18 * dt); }
  });

  blobs.visible = !sun.castShadow;
  if (blobs.visible) {
    let n = 0; const blob = (x, z, k) => { m4.makeScale(k, 1, k).setPosition(x, .03, z); blobs.setMatrixAt(n++, m4); };
    sim.f.forEach((f, i) => { if (men[i].visible) blob(f.x, f.z, .6); });
    sim.o.forEach(o => { if (o.st !== 'gone' && o.st !== 'held') blob(o.x, o.z, T[o.k].r * 1.35); });
    blobs.count = n; blobs.instanceMatrix.needsUpdate = true;
  }
  let live = false;
  bit.forEach((b, i) => {
    if (b.t > 0) { b.t -= dt; b.vy -= 13 * dt; b.x += b.vx * dt; b.y = Math.max(.08, b.y + b.vy * dt); b.z += b.vz * dt; live = true; }
    const s = Math.max(0, Math.min(1, b.t * 3)); m4.makeScale(s, s, s); if (s) m4.setPosition(b.x, b.y, b.z); bits.setMatrixAt(i, m4);
  });
  bits.visible = live; bits.instanceMatrix.needsUpdate = true;
  joy *= Math.exp(-.9 * dt); world.tick(t, dt, joy);

  // Cámara
  const me = sim.f[ME], menu = !$('start').hidden;
  if (menu) { const a = calm ? .2 : Math.sin(t * .13) * .32; goal.set(Math.sin(a) * 9.6 - 1, 3.4, Math.cos(a) * 9.6); look.set(1.6, 2.7, 0); eye.lerp(goal, 1); }
  else {
    const cx = Math.max(-7, Math.min(7, me.x)), cz = Math.max(-8, Math.min(6.5, me.z));
    goal.set(cx, away * .72, cz + away * .68); const k = 1 - Math.exp(-6 * dt); eye.lerp(goal, k); look.lerp(v3.set(cx, .6, cz - .4), k);
  }
  cam.position.copy(eye); shake *= Math.exp(-7 * dt);
  if (!calm && shake > .01) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; }
  cam.lookAt(look); cam.updateMatrixWorld();

  // Ayudas sobre la arena
  const alive = playing && !(me.dead > 0), has = me.hold >= 0, j = alive && !has ? Sim.reach(sim, ME) : -1;
  ringO.visible = j >= 0; near.hidden = j < 0;
  if (j >= 0) { const o = sim.o[j]; ringO.position.set(o.x, .05, o.z); const p = screen(o.x, 1.5, o.z); put(near, p[0], p[1]); text(near.firstChild, `${T[o.k].name} · ${T[o.k].dmg}`); }
  line.visible = ringE.visible = false;
  if (alive && has) {
    const a = Sim.aim(sim, ME, act.x, act.z), k = sim.o[me.hold].k; line.visible = true;
    line.position.set(me.x + a.x * .8, .05, me.z + a.z * .8); line.rotation.z = Math.atan2(-a.x, -a.z); line.scale.y = Sim.range(k) - .8;
    if (a.target >= 0) { ringE.visible = true; ringE.position.set(sim.f[a.target].x, .05, sim.f[a.target].z); }
  }

  if (!$('hud').hidden) {
    sim.f.forEach((f, i) => {
      const p = screen(f.x, 2.25, f.z), off = p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H;
      tags[i].hidden = f.dead > 0 || off; if (!tags[i].hidden) { put(tags[i], p[0], p[1] - 26); tags[i].querySelector('i').style.width = f.hp + '%'; }
      fars[i].hidden = i === ME || f.dead > 0 || !off;
      if (!fars[i].hidden) {
        const c = screen(me.x, 1, me.z), q = screen(f.x, 1, f.z), dx = q[0] - c[0], dy = q[1] - c[1];
        const k = Math.min((dx > 0 ? W - 18 - c[0] : 18 - c[0]) / (dx || 1e-6), (dy > 0 ? H - 22 - c[1] : 22 - c[1]) / (dy || 1e-6));
        put(fars[i], c[0] + dx * k, c[1] + dy * k, ` rotate(${Math.atan2(dy, dx)}rad)`);
      }
    });
    const s = Math.ceil(sim.left); text($('time'), `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); $('time').classList.toggle('low', s <= 10);
    $('shield').style.setProperty('--e', me.en.toFixed(2)); $('cut').classList.toggle('idle', has);
    const lbl = has ? 'Lanzar' : 'Atraer', sub = has ? T[sim.o[me.hold].k].name : '', b = $('act');
    if (b.dataset.k !== lbl + sub) { b.dataset.k = lbl + sub; b.innerHTML = lbl + (sub ? `<small>${sub}</small>` : ''); }
    b.classList.toggle('idle', !has && j < 0);
    if (!sim.over) {
      const msg = wait ? 'Muestra tu mano' : count > 0 ? String(Math.ceil(count)) : sim.left > Sim.MATCH - .8 ? '¡A pelear!' : me.dead > 0 ? '¡KO!' : '';
      if ($('big').dataset.m !== msg) { $('big').dataset.m = msg; $('big').innerHTML = msg + (msg === '¡KO!' ? '<small>Vuelves en 3 segundos</small>' : ''); if (count > 0 && !wait) snd('square', 330, 320, .12, .12); else if (msg === '¡A pelear!') snd('square', 660, 650, .3, .15); }
    }
  }
}

let last = 0, slow = 0, frames = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const raw = (ms - last) / 1000; last = ms; const dt = Math.min(.05, Math.max(.001, raw));
  // Si el celular va lento, baja la calidad antes que los cuadros
  if (raw < .2) { frames++; slow += raw; if (frames === 90) { if (slow / 90 > .024) { if (ratio > 1.3) { ratio = 1.25; size(); world.thin(); } else if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } else if (ratio > 1) { ratio = 1; size(); world.thin(); } else if (sun.castShadow) sun.castShadow = false; else if (ratio > .7) { ratio = .7; size(); } } frames = slow = 0; } }
  const h = Hand.poll(ms, dt), wait = h.on && !h.seen && count > 2.9;
  if (h.on) {
    $('dot').style.display = h.seen ? '' : 'none'; $('dot').style.left = h.px * 100 + '%'; $('dot').style.top = h.py * 100 + '%';
    text($('hs'), !h.seen ? 'Sin mano' : h.fist ? 'Puño' : 'Abierta'); $('cam').classList.toggle('fist', h.seen && h.fist); $('cam').classList.toggle('lost', !h.seen);
  }
  if (playing && count > 0) { if (!wait) count -= dt; act.fire = cutNow = false; swings = h.swings; wasFist = h.fist; }
  else if (!sim.over) {
    const n = Math.ceil(dt * 60 - .01), inp = read();
    if (act.fire) buffer = .25; else buffer -= dt; // perdona tocar un instante antes de tiempo
    if (cutNow) slashFor = .2; act.fire = cutNow = false; const mano = hand(dt); if (!h.on) { mano.sword = slashFor > 0; slashFor -= dt; }
    for (let i = 0; i < n; i++) {
      const before = sim.f[ME].hold;
      Sim.step(sim, [{ ...inp, sword: playing && mano.sword, act: playing && (buffer > 0 || (mano.act && i === 0)), ax: shot?.x, az: shot?.z }], dt / n);
      if (sim.f[ME].hold !== before || sim.f[ME].dead > 0) { buffer = 0; shot = null; }
      if (sim.f[ME].sw < .02) slashFor = 0;
      events(); if (sim.over) break;
    }
    if (buffer <= 0) shot = null;
    if (sim.over && !$('start').hidden) begin(roster(true));
  }
  draw(ms / 1000, dt, wait);
  ren.render(scene, cam);
}
(async () => {
  try { await Models.load(p => say(`Cargando el coliseo: ${Math.round(p * 100)} %`)); }
  catch (e) { console.warn(e); say('No se pudo cargar el juego. Revisa tu conexión y recarga la página.'); return; }
  world = Models.arena(scene); begin(roster(true)); $('tags').hidden = true; // detrás del menú pelean bots
  say(HELP); $('play').disabled = $('playhand').disabled = false; ren.compile(scene, cam); requestAnimationFrame(frame);
})();
window.__game = { get sim() { return sim; }, info: ren.info.render };
}
