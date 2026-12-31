// Reglas del juego, sin gráficos ni navegador: el estado es JSON puro y todo
// jugador entra por `inputs`, para que un servidor pueda ejecutar lo mismo.
const Sim = (() => {
  const R = 11, FR = 0.5, SPEED = 5.4, GRAV = 12, VY = 2, HAND = 1.7, MATCH = 120;
  // v: velocidad al volar. slow: velocidad al cargarlo. lift: segundos para alzarlo.
  const TYPES = [
    { id: 'botella', name: 'Botella', con: 'una botella', dmg: 10, v: 22, slow: 1, lift: 0.1, r: 0.28, n: 3, back: 3 },
    { id: 'sandia', name: 'Sandía', con: 'una sandía', dmg: 20, v: 18, slow: 0.92, lift: 0.15, r: 0.42, n: 3, back: 3 },
    { id: 'silla', name: 'Silla', con: 'una silla', dmg: 35, v: 15, slow: 0.82, lift: 0.25, r: 0.5, n: 3, back: 4 },
    { id: 'barril', name: 'Barril', con: 'un barril', dmg: 50, v: 12.5, slow: 0.7, lift: 0.35, r: 0.55, n: 2, back: 5 },
    { id: 'tele', name: 'Televisor', con: 'un televisor', dmg: 60, v: 11, slow: 0.62, lift: 0.45, r: 0.6, n: 2, back: 6 },
    { id: 'refri', name: 'Refrigerador', con: 'un refrigerador', dmg: 100, v: 9, slow: 0.42, lift: 0.7, r: 0.7, n: 1, back: 12 },
  ];
  // Espada: siempre la llevas, no se lanza. at: cuándo pega. guard: hasta cuándo desvía objetos
  const SWORD = { name: 'Espada', con: 'la espada', dmg: 15, reach: 2.1, arc: 1.25, at: 0.12, guard: 0.32, cd: 0.5 };
  // Escudo: cubre de frente mientras se mantiene. Se cansa, y si se agota te deja aturdido un momento
  const SHIELD = { arc: 1.25, slow: 0.4, drain: 0.22, regen: 0.3, pass: 0.25, big: 0.5, broken: 0.9 };
  const FORCE = 4.6; // hasta dónde alcanzas a atraer un objeto
  // Bots. spd: velocidad. err: error al apuntar. wait: lentitud. cut: ganas de espada
  const LEVELS = {
    facil: { name: 'Fácil', spd: 0.68, err: 1.2, wait: 2.8, dodge: 0.05, cut: 0.7, parry: 0, melee: 0.1 },
    medio: { name: 'Intermedio', spd: 0.79, err: 0.72, wait: 1.7, dodge: 0.22, cut: 1.6, parry: 0.12, melee: 0.2 },
    dificil: { name: 'Difícil', spd: 0.88, err: 0.42, wait: 1, dodge: 0.45, cut: 2.4, parry: 0.35, melee: 0.3 },
  };
  const PILLARS = [[-4.6, -4.6], [4.6, -4.6], [-4.6, 4.6], [4.6, 4.6]].map(([x, z]) => ({ x, z, r: 0.85 }));
  const airTime = (VY + Math.sqrt(VY * VY + 2 * GRAV * HAND)) / GRAV;
  const range = t => TYPES[t].v * airTime;

  function rnd(s) { // mulberry32: el azar vive en el estado y se puede repetir
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  function freeSpot(s) {
    let p;
    do {
      const a = rnd(s) * 6.283, r = Math.sqrt(rnd(s)) * (R - 1.5);
      p = { x: Math.cos(a) * r, z: Math.sin(a) * r };
    } while (PILLARS.some(q => dist(p, q) < q.r + 1));
    return p;
  }

  function create(seed, players) {
    const s = { rng: seed | 0, left: MATCH, over: false, f: [], o: [], ev: [] };
    players.forEach((p, i) => {
      const a = Math.PI / 2 + i * 6.283 / players.length;
      s.f.push({ name: p.name, bot: !!p.bot, lvl: p.lvl || 'dificil', sw: 9, cut: true, block: false, en: 1, x: Math.cos(a) * 8, z: Math.sin(a) * 8, vx: 0, vz: 0, kx: 0, kz: 0,
        dx: -Math.cos(a), dz: -Math.sin(a), hp: 100, hold: -1, lift: 0, stun: 0, dead: 0, safe: 1.5, ko: 0, deaths: 0,
        ai: { think: 0, target: -1, want: -1, wait: 1, side: 1, dodge: 0, melee: false, guard: false, cover: 0 } });
    });
    TYPES.forEach((t, k) => { for (let i = 0; i < t.n; i++) s.o.push({ k, st: 'floor', ...freeSpot(s), y: 0, vx: 0, vy: 0, vz: 0, by: -1, t: 0 }); });
    return s;
  }

  // Objeto que atraerías ahora: el más cercano, con preferencia por el que miras. O -1
  function reach(s, i) {
    const f = s.f[i]; let best = -1, bs = 1e9;
    s.o.forEach((o, j) => {
      if (o.st !== 'floor') return;
      const d = dist(f, o); if (d > FORCE || blocked(f, o)) return;
      const look = d < 0.8 ? 1 : ((o.x - f.x) * f.dx + (o.z - f.z) * f.dz) / d, sc = d + (1 - look) * 1.6;
      if (sc < bs) { bs = sc; best = j; }
    });
    return best;
  }

  const blocked = (a, b) => PILLARS.some(p => {
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
    return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) < p.r + 0.3;
  });

  // Dirección del tiro. Sin apuntar: busca un rival. Apuntando: corrige apenas.
  function aim(s, i, ax, az) {
    const f = s.f[i], man = !!(ax || az), l = man ? Math.hypot(ax, az) : 1;
    const dx = man ? ax / l : f.dx, dz = man ? az / l : f.dz;
    const v = f.hold >= 0 ? TYPES[s.o[f.hold].k].v : 15;
    const far = f.hold >= 0 ? range(s.o[f.hold].k) + 1 : 12;
    let out = { x: dx, z: dz, target: -1 }, best = 1e9;
    s.f.forEach((e, j) => {
      if (j === i || e.dead > 0) return;
      const d = dist(f, e); if (d > far || d < 0.01) return;
      const t = d / v * 0.8, ex = e.x + e.vx * t - f.x, ez = e.z + e.vz * t - f.z, el = Math.hypot(ex, ez) || 1;
      const off = Math.acos(Math.max(-1, Math.min(1, (ex * dx + ez * dz) / el)));
      if (off > (man ? 0.2 : 1.9)) return;
      const sc = d + off * 4 + (blocked(f, e) ? 8 : 0);
      if (sc < best) { best = sc; out = { x: ex / el, z: ez / el, target: j }; }
    });
    return out;
  }

  function think(s, i, dt) {
    const f = s.f[i], ai = f.ai, L = LEVELS[f.lvl], inp = { x: 0, z: 0, act: false };
    ai.think -= dt; ai.wait -= dt; ai.dodge -= dt; ai.cover -= dt;
    if (ai.think <= 0 || ai.target < 0 || s.f[ai.target].dead > 0) {
      ai.think = 2 + rnd(s) * 2; ai.melee = rnd(s) < L.melee; ai.side = rnd(s) < 0.5 ? -1 : 1;
      let b = 1e9; ai.target = -1;
      s.f.forEach((e, j) => { if (j !== i && !(e.dead > 0)) { const q = dist(f, e) + rnd(s) * 8; if (q < b) { b = q; ai.target = j; } } });
    }
    let gx = 0, gz = 0;
    if (f.hold < 0) {
      if (ai.want < 0 || s.o[ai.want].st !== 'floor') {
        let b = 1e9; ai.want = -1;
        s.o.forEach((o, j) => { if (o.st === 'floor') { const q = dist(f, o) + rnd(s) * 5; if (q < b) { b = q; ai.want = j; } } });
      }
      if (ai.melee && ai.target >= 0) { gx = s.f[ai.target].x - f.x; gz = s.f[ai.target].z - f.z; }
      else if (ai.want >= 0) {
        const o = s.o[ai.want]; gx = o.x - f.x; gz = o.z - f.z;
        if (dist(f, o) < 3 && reach(s, i) === ai.want && ai.wait <= 0) { inp.act = true; ai.wait = (0.5 + rnd(s) * 0.9) * L.wait; }
      }
      if (s.f.some((e, j) => j !== i && !(e.dead > 0) && !(e.safe > 0) && dist(f, e) < SWORD.reach - 0.2) && rnd(s) < L.cut * dt) inp.sword = true;
    } else if (ai.target >= 0) {
      const e = s.f[ai.target], d = dist(f, e), k = s.o[f.hold].k, far = Math.min(range(k) * 0.75, 9), see = !blocked(f, e);
      gx = e.x - f.x; gz = e.z - f.z;
      if (d < far && see) {
        if (d < far * 0.55) { gx = -gx; gz = -gz; }
        const l = Math.hypot(gx, gz) || 1, px = -gz / l * ai.side, pz = gx / l * ai.side;
        gx = gx / l * 0.4 + px; gz = gz / l * 0.4 + pz;
        if (ai.wait <= 0 && f.lift <= 0 && !(e.safe > 0)) {
          const t = d / TYPES[k].v * rnd(s), a = Math.atan2(e.z + e.vz * t - f.z, e.x + e.vx * t - f.x) + (rnd(s) - 0.5) * L.err;
          inp.act = true; inp.raw = true; inp.ax = Math.cos(a); inp.az = Math.sin(a); ai.wait = (0.5 + rnd(s) * 0.7) * L.wait;
        }
      }
    }
    // A veces esquiva lo que viene volando
    for (const o of s.o) if (o.st === 'fly' && o.by !== i) {
      const rx = f.x - o.x, rz = f.z - o.z, v = Math.hypot(o.vx, o.vz) || 1, along = (rx * o.vx + rz * o.vz) / v, side = (rx * -o.vz + rz * o.vx) / v;
      if (along > 0 && along < 7 && Math.abs(side) < 1.2) {
        if (ai.dodge <= -0.6) { ai.dodge = rnd(s) < L.dodge ? 0.4 : -0.1; ai.guard = rnd(s) < L.parry; }
        if (ai.guard && f.en > 0.3) ai.cover = 0.25;
        else if (ai.dodge > 0) { const q = side < 0 ? -1 : 1; gx = -o.vz / v * q; gz = o.vx / v * q; }
      }
    }
    if (ai.cover <= 0 && f.en > 0.4 && s.f.some((e, j) => j !== i && !(e.dead > 0) && e.sw < 0.05 && dist(f, e) < 2.6) && rnd(s) < L.parry * 0.4) ai.cover = 0.5;
    inp.shield = ai.cover > 0;
    const l = Math.hypot(gx, gz);
    if (l > 0.15) {
      gx /= l; gz /= l;
      for (const p of PILLARS) { // rodea las columnas
        const px = p.x - f.x, pz = p.z - f.z, d = Math.hypot(px, pz);
        if (d < p.r + 1.3 && (px * gx + pz * gz) / d > 0.4) {
          const q = px * gz - pz * gx > 0 ? 1 : -1;
          gx = -pz / d * q; gz = px / d * q;
        }
      }
      inp.x = gx * L.spd; inp.z = gz * L.spd;
    }
    return inp;
  }

  function keepIn(p, r) { // no atraviesa columnas ni el muro
    for (const q of PILLARS) {
      const d = dist(p, q), m = q.r + r;
      if (d < m) { const n = d || 1; p.x = q.x + (p.x - q.x) / n * m; p.z = q.z + (p.z - q.z) / n * m; }
    }
    const d = Math.hypot(p.x, p.z);
    if (d > R - r) { p.x *= (R - r) / d; p.z *= (R - r) / d; }
  }

  function lose(s, o) { o.st = 'gone'; o.t = TYPES[o.k].back; }

  // k: tipo de objeto, o -1 si fue la espada
  function hurt(s, j, by, k, dmg, ux, uz, y) {
    const e = s.f[j];
    e.hp = Math.max(0, e.hp - dmg); e.stun = 0.12 + dmg / 250;
    e.kx = ux * (3 + dmg / 9); e.kz = uz * (3 + dmg / 9);
    s.ev.push({ e: 'hit', i: j, by, k, dmg, x: e.x, z: e.z, y });
    if (e.hp > 0) return;
    if (e.hold >= 0) { const h = s.o[e.hold]; h.st = 'floor'; h.x = e.x; h.z = e.z; h.y = 0; h.vx = h.vz = 0; keepIn(h, TYPES[h.k].r); e.hold = -1; }
    e.dead = 3; e.deaths++; s.f[by].ko++;
    s.ev.push({ e: 'ko', i: j, by, k, x: e.x, z: e.z });
  }

  const guarding = f => f.sw < SWORD.guard && f.hold < 0 && !(f.dead > 0);
  const facing = (f, p, arc) => { const d = dist(f, p) || 1; return ((p.x - f.x) * f.dx + (p.z - f.z) * f.dz) / d > Math.cos(arc); };

  // Un objeto llega a un luchador: lo golpea, o la espada lo detiene
  function meet(s, o, j) {
    const f = s.f[j], T = TYPES[o.k], v = Math.hypot(o.vx, o.vz) || 1, ux = o.vx / v, uz = o.vz / v;
    if (f.block && ux * f.dx + uz * f.dz < -Math.cos(SHIELD.arc)) {
      s.ev.push({ e: 'block', i: j, k: o.k, x: f.x + f.dx * 0.6, z: f.z + f.dz * 0.6 });
      if (T.dmg < 50) Object.assign(o, { vx: -o.vx * 0.2, vz: -o.vz * 0.2, vy: 3, by: j }); // rebota y cae
      else { hurt(s, j, o.by, o.k, Math.round(T.dmg * (T.dmg < 100 ? SHIELD.pass : SHIELD.big)), ux, uz, o.y); lose(s, o); }
      tire(s, j, T.dmg / 130);
      return;
    }
    if (guarding(f) && T.dmg < 100 && ux * f.dx + uz * f.dz < 0.2) {
      s.ev.push({ e: 'parry', i: j, k: o.k, x: f.x + f.dx, z: f.z + f.dz });
      if (T.dmg < 50) { // vuelve hacia donde miras, y ahora es tuyo
        Object.assign(o, { by: j, x: f.x + f.dx * 0.8, z: f.z + f.dz * 0.8, y: HAND, vx: f.dx * v * 0.8, vz: f.dz * v * 0.8, vy: VY });
        return;
      }
      hurt(s, j, o.by, o.k, Math.round(T.dmg / 2), ux, uz, o.y); // lo pesado se frena a medias
    } else hurt(s, j, o.by, o.k, T.dmg, ux, uz, o.y);
    lose(s, o);
  }

  function tire(s, j, n) {
    const f = s.f[j]; f.en -= n;
    if (f.en <= 0) { f.en = 0; f.block = false; f.stun = Math.max(f.stun, SHIELD.broken); s.ev.push({ e: 'break', i: j, x: f.x, z: f.z }); }
  }

  function slash(s, i) {
    const f = s.f[i];
    s.f.forEach((e, j) => {
      if (j === i || e.dead > 0 || e.safe > 0 || dist(f, e) > SWORD.reach || !facing(f, e, SWORD.arc) || blocked(f, e)) return;
      const d = dist(f, e) || 1, ux = (e.x - f.x) / d, uz = (e.z - f.z) / d;
      if (e.block && facing(e, f, SHIELD.arc)) {
        f.kx = -ux * 4; f.kz = -uz * 4; e.kx = ux * 2; e.kz = uz * 2;
        s.ev.push({ e: 'block', i: j, k: -1, x: e.x - ux * 0.6, z: e.z - uz * 0.6 }); tire(s, j, 0.14);
      } else if (guarding(e) && facing(e, f, 1)) { // chocan las espadas
        e.kx = ux * 5; e.kz = uz * 5; f.kx = -ux * 5; f.kz = -uz * 5;
        s.ev.push({ e: 'parry', i: j, k: -1, x: (e.x + f.x) / 2, z: (e.z + f.z) / 2 });
      } else hurt(s, j, i, -1, SWORD.dmg, ux, uz, 1.2);
    });
  }

  function step(s, inputs, dt) {
    s.ev = [];
    if (s.over) return s;
    s.left -= dt;
    if (s.left <= 0) { s.left = 0; s.over = true; s.ev.push({ e: 'end' }); return s; }

    s.f.forEach((f, i) => {
      if (f.dead > 0) {
        f.dead -= dt;
        if (f.dead <= 0) {
          let p = freeSpot(s), b = -1; // reaparece lejos de los demás
          for (let n = 0; n < 6; n++) { const q = freeSpot(s), m = Math.min(...s.f.map((e, j) => j === i || e.dead > 0 ? 99 : dist(e, q))); if (m > b) { b = m; p = q; } }
          Object.assign(f, p, { dead: 0, hp: 100, sw: 9, cut: true, block: false, en: 1, safe: 1.5, vx: 0, vz: 0, kx: 0, kz: 0, stun: 0 });
          s.ev.push({ e: 'back', i });
        }
        return;
      }
      f.safe -= dt; f.stun -= dt; f.lift -= dt; f.sw += dt;
      const inp = f.bot ? think(s, i, dt) : inputs[i] || { x: 0, z: 0 };
      let x = inp.x || 0, z = inp.z || 0; const l = Math.hypot(x, z);
      if (l > 1) { x /= l; z /= l; }
      // El escudo mira solo hacia lo que te amenaza: un objeto en vuelo o el rival más cercano
      f.block = !!inp.shield && f.stun <= 0 && f.sw >= SWORD.guard && f.en > (f.block ? 0 : 0.15);
      if (f.block) tire(s, i, SHIELD.drain * dt); else f.en = Math.min(1, f.en + SHIELD.regen * dt);
      if (f.block) {
        f.safe = 0; let b = 7, to = null;
        for (const o of s.o) if (o.st === 'fly' && o.by !== i && (f.x - o.x) * o.vx + (f.z - o.z) * o.vz > 0) { const d = dist(f, o) * 0.5; if (d < b) { b = d; to = o; } }
        s.f.forEach((e, j) => { const d = dist(f, e); if (j !== i && !(e.dead > 0) && d < b) { b = d; to = e; } });
        if (to) { const d = dist(f, to) || 1; f.dx = (to.x - f.x) / d; f.dz = (to.z - f.z) / d; }
      }
      let sp = SPEED * (f.hold >= 0 ? TYPES[s.o[f.hold].k].slow : 1);
      if (f.stun > 0) sp *= 0.15;
      if (f.hold >= 0 && f.lift > 0) sp *= 0.4;
      if (f.sw < SWORD.guard) sp *= 0.7;
      if (f.block) sp *= SHIELD.slow;
      const ease = 1 - Math.exp(-14 * dt), fade = Math.exp(-6 * dt);
      f.vx += (x * sp - f.vx) * ease; f.vz += (z * sp - f.vz) * ease;
      f.kx *= fade; f.kz *= fade;
      f.x += (f.vx + f.kx) * dt; f.z += (f.vz + f.kz) * dt;
      if (l > 0.15 && f.sw > SWORD.guard && !f.block) { f.dx = x / Math.hypot(x, z); f.dz = z / Math.hypot(x, z); }

      if (inp.sword && f.hold < 0 && !f.block && f.stun <= 0 && f.sw >= SWORD.cd) {
        f.sw = 0; f.cut = false; f.safe = 0;
        let b = SWORD.reach + 0.5; // gira solo hacia el rival que tengas al lado
        s.f.forEach((e, j) => { const d = dist(f, e); if (j !== i && !(e.dead > 0) && d < b) { b = d; f.dx = (e.x - f.x) / (d || 1); f.dz = (e.z - f.z) / (d || 1); } });
        s.ev.push({ e: 'slash', i });
      }
      if (!f.cut && f.sw >= SWORD.at) { f.cut = true; if (f.hold < 0 && f.stun <= 0) slash(s, i); }

      if (inp.act && f.stun <= 0 && !(f.block && f.hold < 0)) {
        if (f.hold < 0) {
          const j = reach(s, i);
          if (j >= 0) { const o = s.o[j]; o.st = 'held'; o.by = i; f.hold = j; f.lift = TYPES[o.k].lift + dist(f, o) * 0.05; s.ev.push({ e: 'grab', i, k: o.k }); }
        } else if (f.lift <= 0) {
          const o = s.o[f.hold], T = TYPES[o.k], d = inp.raw ? { x: inp.ax, z: inp.az } : aim(s, i, inp.ax, inp.az);
          Object.assign(o, { st: 'fly', by: i, x: f.x + d.x * 0.4, z: f.z + d.z * 0.4, y: HAND, vx: d.x * T.v, vz: d.z * T.v, vy: VY, t: 0 });
          f.hold = -1; f.dx = d.x; f.dz = d.z; f.safe = 0;
          s.ev.push({ e: 'throw', i, k: o.k });
        }
      }
    });

    for (let i = 0; i < s.f.length; i++) for (let j = i + 1; j < s.f.length; j++) {
      const a = s.f[i], b = s.f[j]; if (a.dead > 0 || b.dead > 0) continue;
      const d = dist(a, b) || 0.01, m = FR * 2 - d;
      if (m > 0) { const x = (b.x - a.x) / d * m / 2, z = (b.z - a.z) / d * m / 2; a.x -= x; a.z -= z; b.x += x; b.z += z; }
    }
    s.f.forEach(f => keepIn(f, FR));

    for (const o of s.o) {
      const T = TYPES[o.k];
      if (o.st === 'held') { const f = s.f[o.by]; o.x = f.x; o.z = f.z; }
      else if (o.st === 'gone') {
        o.t -= dt;
        if (o.t <= 0) Object.assign(o, freeSpot(s), { st: 'drop', y: 14, vx: 0, vy: 0, vz: 0, by: -1 });
      } else if (o.st === 'drop') {
        o.vy -= GRAV * dt; o.y += o.vy * dt;
        if (o.y <= 0) { o.y = 0; o.st = 'floor'; s.ev.push({ e: 'land', k: o.k, x: o.x, z: o.z }); }
      } else if (o.st === 'fly') {
        o.vy -= GRAV * dt; o.x += o.vx * dt; o.z += o.vz * dt; o.y += o.vy * dt;
        const j = s.f.findIndex((e, n) => n !== o.by && !(e.dead > 0) && !(e.safe > 0) && dist(e, o) < FR + T.r * 0.8 + (guarding(e) ? 0.5 : 0));
        if (j >= 0) { meet(s, o, j); continue; }
        if (PILLARS.some(p => dist(p, o) < p.r + T.r * 0.5)) { s.ev.push({ e: 'crash', k: o.k, x: o.x, z: o.z, y: o.y }); lose(s, o); continue; }
        const d = Math.hypot(o.x, o.z);
        if (d > R - T.r) { // rebota en el muro
          const nx = o.x / d, nz = o.z / d, v = o.vx * nx + o.vz * nz;
          if (v > 0) { o.vx = (o.vx - 2 * v * nx) * 0.35; o.vz = (o.vz - 2 * v * nz) * 0.35; s.ev.push({ e: 'crash', k: o.k, x: o.x, z: o.z, y: o.y }); }
        }
        if (o.y <= 0) { o.y = 0; o.st = 'floor'; s.ev.push({ e: 'land', k: o.k, x: o.x, z: o.z }); }
      } else if (o.vx || o.vz) { // resbala en la arena
        const q = Math.exp(-5 * dt); o.x += o.vx * dt; o.z += o.vz * dt; o.vx *= q; o.vz *= q;
        if (Math.hypot(o.vx, o.vz) < 0.1) o.vx = o.vz = 0;
        keepIn(o, T.r);
      }
    }
    return s;
  }

  const ranking = s => s.f.map((f, i) => ({ i, name: f.name, ko: f.ko, deaths: f.deaths })).sort((a, b) => b.ko - a.ko || a.deaths - b.deaths);
  return { R, TYPES, SWORD, SHIELD, LEVELS, PILLARS, MATCH, HAND, range, create, step, reach, aim, ranking };
})();
if (typeof module !== 'undefined') module.exports = Sim;
