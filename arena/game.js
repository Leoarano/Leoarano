{
const $ = id => document.getElementById(id), T = Sim.TYPES, ME = 0;
const COLORS = [0x2478d4, 0xd8342f, 0x7d3fb0, 0x1f9e78], hex = c => '#' + c.toString(16).padStart(6, '0');
const PLAYERS = [{ name: 'Tú' }, { name: 'Brutus', bot: true }, { name: 'Máximo', bot: true }, { name: 'Casio', bot: true }];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

$('types').innerHTML = T.map(t => `<li><span>${t.name}</span><u style="width:${t.dmg}%"></u><b>${t.dmg}</b></li>`).join('');

// ---------- Escena ----------
const ren = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio || 1, 1.75);
ren.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x7cc7df); scene.fog = new THREE.Fog(0xf0c98d, 34, 75);
const cam = new THREE.PerspectiveCamera(52, 1, .5, 120);
scene.add(new THREE.HemisphereLight(0xfff3dd, 0xc98a50, 1.9));
const sun = new THREE.DirectionalLight(0xffedc8, 2.6); sun.position.set(-10, 22, 7); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 5, far: 45 }); sun.shadow.bias = -.002;
scene.add(sun);
const world = Models.arena(scene);

let W = 1, H = 1, away = 18;
function size() {
  W = $('game').clientWidth; H = $('game').clientHeight; ren.setPixelRatio(ratio); ren.setSize(W, H, false);
  cam.aspect = W / H; cam.updateProjectionMatrix();
  away = Math.max(14, Math.min(21, 10.5 / (2 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect)));
}
const ro = new ResizeObserver(size); ro.observe($('game')); size();

const flat = (g, c, o) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m; };
const mine = flat(new THREE.RingGeometry(.62, .78, 28), 0xffffff, .9), ringO = flat(new THREE.RingGeometry(.75, .95, 28), 0xffffff, .95), ringE = flat(new THREE.RingGeometry(.7, .92, 28), 0xe01f2d, .95);
const lineG = new THREE.PlaneGeometry(.34, 1); lineG.translate(0, .5, 0); const line = flat(lineG, 0xffffff, .65);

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
const stick = { id: null, x: 0, z: 0, ox: 0, oy: 0 }, act = { id: null, x: 0, z: 0, ox: 0, oy: 0, fire: false, held: false }, keys = {};
let playing = false, count = 0;
const knob = () => $('knob').style.transform = `translate(${stick.x * 42}px,${stick.z * 42}px)`;
function letGo() { Object.assign(stick, { id: null, x: 0, z: 0 }); $('stick').style.cssText = ''; knob(); }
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
let shot = null;
addEventListener('pointerup', e => {
  if (e.pointerId === stick.id) letGo();
  if (e.pointerId === act.id) { if (act.held) { act.fire = true; shot = { x: act.x, z: act.z }; } dropAct(); }
});
addEventListener('pointercancel', e => { if (e.pointerId === stick.id) letGo(); if (e.pointerId === act.id) dropAct(); });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (!playing || e.ctrlKey || e.metaKey) return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.code === 'Space' && !e.repeat) { act.fire = true; shot = null; }
  keys[e.code] = 1;
});
addEventListener('keyup', e => { delete keys[e.code]; });
addEventListener('blur', () => { for (const k in keys) delete keys[k]; letGo(); dropAct(); });
function read() {
  const x = (keys.KeyD || keys.ArrowRight || 0) - (keys.KeyA || keys.ArrowLeft || 0), z = (keys.KeyS || keys.ArrowDown || 0) - (keys.KeyW || keys.ArrowUp || 0);
  if (x || z || stick.id !== null) return { x: x || stick.x, z: z || stick.z }; // el dedo o el teclado mandan
  return { x: Hand.state.x, z: Hand.state.z };
}

// Con la mano: puño = tener algo, abrir = lanzarlo. Se insiste hasta que ocurra
let wasFist = false, letFly = false;
function handAct() {
  const h = Hand.state; if (!h.on || !h.seen) return false;
  const has = sim.f[ME].hold >= 0;
  if (wasFist && !h.fist && has) letFly = true;
  if (h.fist || !has) letFly = false;
  wasFist = h.fist;
  return has ? letFly : h.fist && Sim.reach(sim, ME) >= 0;
}

// ---------- Partida ----------
let sim, men = [], stuff = [], tags = [], fars = [], joy = 0, shake = 0, buffer = 0;
const near = document.createElement('div'); near.id = 'near'; near.innerHTML = '<span></span>';
function begin(players) {
  men.concat(stuff).forEach(o => scene.remove(o));
  sim = Sim.create((Math.random() * 2 ** 31) | 0, players);
  men = COLORS.map(c => { const g = Models.fighter(c); scene.add(g); return g; });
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
function play() {
  wake(); begin(PLAYERS); playing = true; count = 3; act.fire = wasFist = letFly = false; shot = null; letGo(); dropAct();
  $('start').hidden = $('end').hidden = true; $('hud').hidden = false; $('tags').hidden = false;
  document.activeElement?.blur();
}
$('again').onclick = play;
$('play').onclick = () => { Hand.stop(); $('cam').hidden = true; play(); };
$('menu').onclick = () => { Hand.stop(); $('cam').hidden = true; $('end').hidden = true; $('start').hidden = false; begin(PLAYERS.map(p => ({ ...p, bot: true }))); };
const say = m => { $('note').textContent = m; };
$('playhand').onclick = async () => {
  wake(); $('play').disabled = $('playhand').disabled = true;
  say('Permite la cámara. Si la página se recarga, vuelve a tocar el botón.');
  try {
    await Hand.start($('vid'), p => say(`Cargando el detector de manos: ${Math.round(p * 100)} %`));
    say('Listo.'); $('cam').hidden = false; $('cam').style.height = Math.min(112, 92 * $('vid').videoHeight / $('vid').videoWidth) + 'px'; play();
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
  playing = false; letGo(); dropAct();
  const r = Sim.ranking(sim), place = r.findIndex(x => x.i === ME);
  $('won').innerHTML = place ? `Quedaste<br>${place + 1}.º` : '¡Ganaste!';
  $('rank').innerHTML = r.map((x, i) => `<li class="${x.i === ME ? 'me' : ''}"><b>${i + 1}</b><span>${x.name}</span><b>${x.ko} KO</b></li>`).join('');
  setTimeout(() => { $('hud').hidden = $('tags').hidden = true; $('end').hidden = false; }, 1400);
}

const v3 = new THREE.Vector3();
function screen(x, y, z) { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H, v3.z < 1]; }
function pop(x, y, z, txt) {
  const p = screen(x, y, z), d = document.createElement('div'); d.className = 'pop'; d.style.transform = `translate(${p[0]}px,${p[1]}px)`; d.innerHTML = `<span>${txt}</span>`;
  $('tags').append(d); setTimeout(() => d.remove(), 900);
}
function events() {
  for (const e of sim.ev) {
    const big = e.k !== undefined ? T[e.k].dmg / 100 : 0;
    if (e.e === 'hit') {
      burst(e.x, 1.4, e.z, DUST[e.k], 8 + big * 22, 3 + big * 3);
      if (playing) pop(e.x, 2.4, e.z, '-' + T[e.k].dmg);
      men[e.i].userData.hurt = .25;
      if (e.i === ME || e.by === ME) { shake = Math.max(shake, .15 + big * .5); if (e.i === ME && playing) navigator.vibrate?.(30 + big * 120); snd('n', 900 - big * 600, 120, .2 + big * .2, .7); snd('square', 190 - big * 90, 45, .2 + big * .2, .3); }
      else snd('n', 500, 120, .15, .15);
    } else if (e.e === 'ko') {
      joy = 1; score(); snd('n', 700, 1100, 1.3, .22);
      const a = sim.f[e.by].name, b = sim.f[e.i].name, w = T[e.k].con;
      $('feed').innerHTML = `<p>${e.by === ME ? `¡Noqueaste a ${b} con ${w}!` : e.i === ME ? `${a} te noqueó con ${w}` : `${a} noqueó a ${b} con ${w}`}</p>`;
    } else if (e.e === 'throw') { men[e.i].userData.toss = .3; if (e.i === ME) snd('n', 500, 1800 - big * 1200, .22, .3); }
    else if (e.e === 'grab') { if (e.i === ME) snd('triangle', 260 - big * 120, 520 - big * 260, .12, .35); }
    else if (e.e === 'crash') { burst(e.x, e.y, e.z, DUST[e.k], 9, 3); snd('n', 700, 200, .15, .12); }
    else if (e.e === 'land') { burst(e.x, .1, e.z, 0xe0ac62, 4 + big * 8, 2); if (big > .4) snd('sine', 90, 40, .2, .2); }
    else if (e.e === 'end') { $('big').textContent = '¡Fin!'; joy = 1; snd('n', 700, 1100, 1.6, .25); finish(); }
  }
}

const put = (el, x, y, extra = '') => el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${extra}`;
function text(el, s) { if (el.textContent !== s) el.textContent = s; }
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const eye = new THREE.Vector3(0, 9, 20), look = new THREE.Vector3(), goal = new THREE.Vector3(), m4 = new THREE.Matrix4();

function draw(t, dt, wait) {
  sim.f.forEach((f, i) => {
    const g = men[i], u = g.userData, sp = Math.hypot(f.vx, f.vz), has = f.hold >= 0, down = f.dead > 0;
    u.walk = (u.walk || 0) + sp * dt * 2.6; u.toss = Math.max(0, (u.toss || 0) - dt); u.hurt = Math.max(0, (u.hurt || 0) - dt);
    g.position.set(f.x, 0, f.z); g.rotation.y = turn(g.rotation.y, Math.atan2(f.dx, f.dz), 1 - Math.exp(-16 * dt));
    const fall = down ? Math.min(1, (3 - f.dead) * 4) : 0;
    u.body.rotation.x = -fall * 1.5 - u.hurt * 1.6 + (sp > 1 ? .1 : 0); u.body.position.y = fall * .25 + Math.abs(Math.sin(u.walk)) * .06;
    g.visible = down ? f.dead > 1 : !(f.safe > 0 && playing && count <= 0 && Math.sin(t * 28) < -.3);
    const sw = Math.sin(u.walk) * Math.min(1, sp / 3) * .8;
    u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw;
    u.arms.forEach((a, k) => { a.rotation.x = has ? -2.9 : u.toss ? -1.4 : (k ? sw : -sw); a.rotation.z = has ? 0 : (k ? .22 : -.22); });
  });
  sim.o.forEach((o, i) => {
    const g = stuff[i], inner = g.children[0]; g.visible = o.st !== 'gone' && !(o.st === 'held' && !men[o.by].visible);
    if (o.st === 'held') {
      const f = sim.f[o.by], up = 1 - Math.max(0, f.lift) / T[o.k].lift; g.position.set(o.x + f.dx * (1 - up) * .8, 1.98 * up, o.z + f.dz * (1 - up) * .8);
      g.rotation.y = men[o.by].rotation.y; inner.rotation.x = 0;
    } else {
      g.position.set(o.x, o.y, o.z);
      if (o.st === 'fly') { inner.rotation.x += dt * (5 + T[o.k].v * .5); g.rotation.y = Math.atan2(o.vx, o.vz); } else inner.rotation.x *= Math.exp(-18 * dt);
    }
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
  joy *= Math.exp(-.9 * dt); world.cheer(t, joy);

  // Cámara
  const me = sim.f[ME], menu = !$('start').hidden;
  if (menu) { const a = calm ? 1.2 : t * .12; goal.set(Math.sin(a) * 9.5, 5.6, Math.cos(a) * 9.5); look.set(0, 1.5, 0); eye.lerp(goal, 1); }
  else {
    const cx = Math.max(-7, Math.min(7, me.x)), cz = Math.max(-7.5, Math.min(6, me.z));
    goal.set(cx, away * .82, cz + away * .58); const k = 1 - Math.exp(-6 * dt); eye.lerp(goal, k); look.lerp(v3.set(cx, .5, cz + .8), k);
  }
  cam.position.copy(eye); shake *= Math.exp(-7 * dt);
  if (!calm && shake > .01) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; }
  cam.lookAt(look); cam.updateMatrixWorld();

  // Ayudas sobre la arena
  const alive = playing && !(me.dead > 0), has = me.hold >= 0, j = alive && !has ? Sim.reach(sim, ME) : -1;
  mine.visible = alive; mine.position.set(me.x, .04, me.z);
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
      const p = screen(f.x, f.hold >= 0 ? 2.5 + (T[sim.o[f.hold].k].dmg > 90 ? 2 : 1.1) : 2.5, f.z), off = p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H;
      tags[i].hidden = f.dead > 0 || off; if (!tags[i].hidden) { put(tags[i], p[0], p[1] - 26); tags[i].querySelector('i').style.width = f.hp + '%'; }
      fars[i].hidden = i === ME || f.dead > 0 || !off;
      if (!fars[i].hidden) {
        const c = screen(me.x, 1, me.z), q = screen(f.x, 1, f.z), dx = q[0] - c[0], dy = q[1] - c[1];
        const k = Math.min((dx > 0 ? W - 18 - c[0] : 18 - c[0]) / (dx || 1e-6), (dy > 0 ? H - 190 - c[1] : 150 - c[1]) / (dy || 1e-6));
        put(fars[i], c[0] + dx * k, c[1] + dy * k, ` rotate(${Math.atan2(dy, dx)}rad)`);
      }
    });
    const s = Math.ceil(sim.left); text($('time'), `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); $('time').classList.toggle('low', s <= 10);
    const lbl = has ? 'Lanzar' : 'Agarrar', sub = has ? T[sim.o[me.hold].k].name : '', b = $('act');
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
  if (raw < .2) { frames++; slow += raw; if (frames === 90) { if (slow / 90 > .024) { if (ratio > 1) { ratio = 1; size(); } else if (sun.castShadow) sun.castShadow = false; else if (ratio > .7) { ratio = .7; size(); } } frames = slow = 0; } }
  const h = Hand.poll(ms), wait = h.on && !h.seen && count > 2.9;
  if (h.on) {
    $('dot').style.display = h.seen ? '' : 'none'; $('dot').style.left = h.px * 100 + '%'; $('dot').style.top = h.py * 100 + '%';
    text($('hs'), !h.seen ? 'Sin mano' : h.fist ? 'Puño' : 'Abierta'); $('cam').classList.toggle('fist', h.seen && h.fist);
    if (stick.id === null) $('knob').style.transform = `translate(${h.x * 42}px,${h.z * 42}px)`;
  }
  if (playing && count > 0) { if (!wait) count -= dt; act.fire = false; }
  else if (!sim.over) {
    const n = Math.ceil(dt * 60 - .01), inp = read();
    if (act.fire) buffer = .25; else buffer -= dt; // perdona tocar un instante antes de tiempo
    act.fire = false;
    for (let i = 0; i < n; i++) {
      const before = sim.f[ME].hold, byHand = handAct();
      Sim.step(sim, [{ ...inp, act: playing && (buffer > 0 || byHand), ax: shot?.x, az: shot?.z }], dt / n);
      if (sim.f[ME].hold !== before || sim.f[ME].dead > 0) { buffer = 0; shot = null; }
      events(); if (sim.over) break;
    }
    if (buffer <= 0) shot = null;
    if (sim.over && !$('start').hidden) begin(PLAYERS.map(p => ({ ...p, bot: true })));
  }
  draw(ms / 1000, dt, wait);
  ren.render(scene, cam);
}
begin(PLAYERS.map(p => ({ ...p, bot: true }))); // detrás del menú pelean bots
$('tags').hidden = true;
requestAnimationFrame(frame);
window.__game = { get sim() { return sim; } };
}
