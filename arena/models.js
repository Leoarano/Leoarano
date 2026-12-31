// Todo lo que se ve: coliseo, luchadores y objetos.
// Los .glb de modelos/ son de KayKit, por Kay Lousberg (CC0).
const Models = (() => {
  const { MeshStandardMaterial: Std, Mesh, Group, Vector2: V2, Vector3: V3 } = THREE;
  const mat = (color, rough = .85, metal = 0, more = {}) => new Std({ color, roughness: rough, metalness: metal, ...more });
  const M = { marble: mat(0xf0e4cf, .55), gold: mat(0xe8ab3a, .32, .85), bronze: mat(0x9a6233, .4, .8), wood: mat(0x5b341b, .8), dark: mat(0x1b110d, 1), red: mat(0xa81c26, .8, 0, { side: THREE.DoubleSide }), iron: mat(0x4a4744, .45, .8) };
  const mesh = (g, m, x = 0, y = 0, z = 0, cast = true) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o; };
  const lathe = (pts, m, n = 24) => mesh(new THREE.LatheGeometry(pts.map(p => new V2(p[0], p[1])), n), m);
  const box = (w, h, d, m, x, y, z, r = 0) => mesh(r ? new THREE.RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const group = (...a) => { const g = new Group(); if (a.length) g.add(...a); return g; };

  // ---------- Texturas dibujadas aquí ----------
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d', { willReadFrequently: true }), w, h); return c; };
  const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  // Ruido suave que se repite sin costuras
  function noise(n, cells) {
    const g = Array.from({ length: cells * cells }, rand), out = new Float32Array(n * n), s = t => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * cells, v = y / n * cells, i = u | 0, j = v | 0, a = s(u - i), b = s(v - j), I = (i + 1) % cells, J = (j + 1) % cells;
      out[y * n + x] = (g[j * cells + i] * (1 - a) + g[j * cells + I] * a) * (1 - b) + (g[J * cells + i] * (1 - a) + g[J * cells + I] * a) * b;
    }
    return out;
  }
  const layers = (n, ...o) => { const r = new Float32Array(n * n); for (const [c, w] of o) { const q = noise(n, c); for (let i = 0; i < r.length; i++) r[i] += q[i] * w; } return r; };
  // Relieve: convierte alturas en un mapa de normales
  function relief(h, n, k) {
    return tex(canvas(n, n, g => {
      const im = g.createImageData(n, n), d = im.data, at = (x, y) => h[((y + n) % n) * n + (x + n) % n];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
        d[i] = (dx / l * .5 + .5) * 255; d[i + 1] = (dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
    }), false);
  }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // Sillares de piedra: color y relieve a la vez
  function masonry(n, rows, cols, light, dark) {
    const grain = layers(n, [8, .5], [32, .3], [128, .4]), h = new Float32Array(n * n), tone = Array.from({ length: rows * (cols + 1) }, rand), rh = n / rows, cw = n / cols;
    const color = canvas(n, n, g => {
      const im = g.createImageData(n, n), d = im.data;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const r = y / rh | 0, xx = (x + (r % 2) * cw / 2) % n, c = xx / cw | 0, ex = Math.min(xx % cw, cw - xx % cw), ey = Math.min(y % rh, rh - y % rh), e = Math.min(1, Math.min(ex, ey) / (n / 90)), i = y * n + x, q = grain[i];
        h[i] = e * .8 + q * .5;
        const v = mix(dark, light, Math.max(0, Math.min(1, tone[r * cols + c] * .55 + q * .6 - .1))), s = .5 + e * .5; d[i * 4] = v[0] * s; d[i * 4 + 1] = v[1] * s; d[i * 4 + 2] = v[2] * s; d[i * 4 + 3] = 255;
      }
      g.putImageData(im, 0, 0);
    });
    return { map: tex(color), normalMap: relief(h, n, 3) };
  }
  const tiled = (t, x, y, more = {}) => { const a = {}; for (const k in t) { a[k] = t[k].clone(); a[k].repeat.set(x, y); a[k].needsUpdate = true; } return new Std({ ...a, roughness: .9, ...more }); };

  function sand() {
    const n = 1024, big = layers(n, [3, .6], [9, .4], [40, .22], [256, .3]);
    const color = canvas(n, n, (g, w) => {
      const im = g.createImageData(w, w), d = im.data;
      for (let i = 0; i < big.length; i++) { const v = mix([176, 122, 66], [236, 190, 122], Math.max(0, Math.min(1, big[i] * 1.25 - .45))); d[i * 4] = v[0]; d[i * 4 + 1] = v[1]; d[i * 4 + 2] = v[2]; d[i * 4 + 3] = 255; }
      g.putImageData(im, 0, 0);
      g.translate(w / 2, w / 2); g.lineCap = 'round';
      for (let i = 0; i < 130; i++) { const a = rand() * 7, r = 40 + rand() * 440, l = .03 + rand() * .16; g.strokeStyle = rand() < .5 ? '#7a4a2233' : '#ffe0a02e'; g.lineWidth = 2 + rand() * 5; g.beginPath(); g.arc(0, 0, r, a, a + l); g.stroke(); }
      for (let i = 0; i < 16; i++) { g.fillStyle = '#6b231a1c'; const x = (rand() - .5) * 700, y = (rand() - .5) * 700; for (let k = 0; k < 7; k++) { g.beginPath(); g.ellipse(x + rand() * 34, y + rand() * 34, 4 + rand() * 14, 4 + rand() * 11, rand() * 3, 0, 7); g.fill(); } }
      // Sombra acumulada junto al muro
      const s = g.createRadialGradient(0, 0, w * .4, 0, 0, w * .5); s.addColorStop(0, '#4a240a00'); s.addColorStop(1, '#4a240aa8'); g.fillStyle = s; g.fillRect(-w / 2, -w / 2, w, w);
    });
    const N = 512, normal = relief(layers(N, [10, 1.2], [40, .7], [170, .5]), N, 1.7); normal.repeat.set(8, 8);
    return new Std({ map: tex(color), normalMap: normal, normalScale: new V2(.75, .75), roughness: 1 });
  }

  // ---------- Objetos ----------
  const lib = {};
  const FILES = ['knight', 'barbarian', 'rogue', 'mage', 'botella', 'silla', 'barril', 'refri'];
  async function load(progress) {
    const L = new THREE.GLTFLoader(); let n = 0;
    await Promise.all(FILES.map(async f => {
      const g = await L.loadAsync('modelos/' + f + '.glb'); lib[f] = g; progress(++n / FILES.length);
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.material.roughness = .72; o.material.metalness = 0; } });
    }));
  }
  // Une en una sola pieza lo que comparte material: se ve igual y se dibuja con menos órdenes
  function bake(g) {
    const by = new Map(); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(); let ok = true;
    g.traverse(o => { if (o.isSkinnedMesh || o.isInstancedMesh || o.isSprite || o.isPoints || o.isLight || !o.visible) ok = false; });
    if (!ok) return g;
    g.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material)) return; const m = o.material;
      const k = [m.type, m.color?.getHex(), m.roughness, m.metalness, m.map?.uuid, m.normalMap?.uuid, m.emissive?.getHex(), m.emissiveIntensity, m.side, m.flatShading, m.transparent, m.opacity, m.vertexColors, o.castShadow, o.receiveShadow].join();
      by.has(k) ? by.get(k).push(o) : by.set(k, [o]);
    });
    for (const list of by.values()) {
      if (list.length < 2) continue;
      const q = THREE.mergeGeometries(list.map(o => { const a = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), b = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) if (a.attributes[n]) b.setAttribute(n, a.attributes[n]); const mx = inv.clone().multiply(o.matrixWorld); b.applyMatrix4(mx); if (mx.determinant() < 0) { for (const n in b.attributes) { const t = b.attributes[n], s = t.itemSize; for (let i = 0; i < t.count; i += 3) for (let c = 0; c < s; c++) { const u = t.array[(i + 1) * s + c]; t.array[(i + 1) * s + c] = t.array[(i + 2) * s + c]; t.array[(i + 2) * s + c] = u; } } } return b; }));
      if (!q) continue;
      const o = new Mesh(q, list[0].material); o.castShadow = list[0].castShadow; o.receiveShadow = list[0].receiveShadow; list.forEach(x => x.parent.remove(x)); g.add(o);
    }
    return g;
  }
  const kit = (f, s) => { const o = lib[f].scene.clone(); o.scale.setScalar(s); return group(o); };
  const things = {
    botella: () => kit('botella', 1.05), silla: () => kit('silla', 1.12), barril: () => kit('barril', 1.12), refri: () => kit('refri', .84),
    sandia: () => {
      const t = tex(canvas(512, 128, (g, w, h) => { g.fillStyle = '#4aa53b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) for (let y = 0; y < h; y += 2) { g.fillStyle = i % 2 ? '#1d6a2b' : '#144f23'; g.fillRect(i * w / 9 + 14 + Math.sin(y * .28 + i) * 6 + rand() * 4, y, 26 + rand() * 7, 2); } }));
      const b = mesh(new THREE.SphereGeometry(.46, 28, 20), new Std({ map: t, roughness: .35 }), 0, .44, 0); b.scale.set(1, .95, 1.2);
      const stem = mesh(new THREE.TorusGeometry(.07, .022, 6, 10, 4), M.wood, 0, .93, 0); return group(b, stem);
    },
    tele: () => {
      const wood = mat(0x7b4021, .45), g = group(box(1.32, .98, .85, wood, 0, .62, 0, .09), box(.94, .76, .08, mat(0xd8c7a4, .5), -.13, .62, .41, .04), box(.8, .62, .08, mat(0x0c1a22, .12, 0, { emissive: 0x3fb7c9, emissiveIntensity: .55 }), -.13, .62, .43, .04), box(.22, .32, .04, M.dark, .48, .45, .42));
      for (const y of [.88, .72]) { const k = mesh(new THREE.CylinderGeometry(.06, .07, .08, 14), M.gold, .48, y, .44); k.rotation.x = Math.PI / 2; g.add(k); }
      for (const q of [-1, 1]) { const a = mesh(new THREE.CylinderGeometry(.014, .02, .66, 6), M.iron, q * .19, 1.38, 0); a.rotation.z = -q * .55; g.add(a, mesh(new THREE.SphereGeometry(.035, 8, 6), M.iron, q * .365, 1.66, 0)); for (const z of [-.3, .3]) g.add(box(.09, .18, .09, M.wood, q * .52, .09, z)); }
      return bake(g);
    },
  };

  // ---------- Luchadores ----------
  function galea(color) { // casco romano con penacho
    const m = mat(0xd9a441, .3, .8, { side: THREE.DoubleSide }), g = new Group();
    const dome = mesh(new THREE.SphereGeometry(.47, 24, 14, 0, 6.2832, 0, 1.62), m); dome.scale.set(1, .95, 1.02);
    const brim = mesh(new THREE.TorusGeometry(.465, .035, 8, 28), m, 0, 0, 0); brim.rotation.x = Math.PI / 2;
    const neck = mesh(new THREE.CylinderGeometry(.47, .58, .2, 20, 1, true, Math.PI / 2, Math.PI), m, 0, -.1, -.01);
    g.add(dome, brim, neck, plume(color)); bake(g); g.position.set(0, .47, 0); return g;
  }
  function plume(color) {
    const s = new THREE.Shape(); for (let i = 0; i <= 14; i++) { const a = .25 + i / 14 * 2.75, r = .66 + (i % 2 ? .03 : 0); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    for (let i = 14; i >= 0; i--) { const a = .25 + i / 14 * 2.75; s.lineTo(Math.cos(a) * .47, Math.sin(a) * .47); }
    const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .025, bevelThickness: .03, bevelSegments: 2 }); g.translate(0, 0, -.05);
    const o = mesh(g, mat(color, .9)); o.rotation.y = -Math.PI / 2; return o;
  }
  // Une las partes del cuerpo que comparten esqueleto: menos trabajo para el celular
  const welded = {};
  function weld(root) {
    const list = []; root.traverse(o => { if (o.isSkinnedMesh && !/_Cape/.test(o.name)) list.push(o); }); if (list.length < 2) return;
    const a = list[0], id = a.geometry.uuid, same = list.every(o => o.skeleton.bones.length === a.skeleton.bones.length && o.skeleton.bones.every((b, i) => b === a.skeleton.bones[i]) && o.material === a.material);
    if (!same) return;
    const g = welded[id] ||= THREE.mergeGeometries(list.map(o => { const q = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) q.setAttribute(k, o.geometry.attributes[k]); q.setIndex(o.geometry.index); return q; }));
    if (!g) return; a.geometry = g; list.slice(1).forEach(o => o.parent.remove(o));
  }
  const UPPER = /^(spine|chest|head|upperarm|lowerarm|wrist|hand)/, part = (c, up) => { const a = c.clone(); a.tracks = a.tracks.filter(t => UPPER.test(t.name) === up); return a; };
  function fighter(file, color) {
    const root = THREE.cloneSkinned(lib[file].scene), g = group(root), u = g.userData, bone = {}; root.scale.setScalar(.92);
    root.traverse(o => { if (o.isBone || /^(hand|upper|lower|head|chest)/.test(o.name)) bone[o.name.replace('.', '')] = o; });
    root.traverse(o => { if (/_Shield$/.test(o.name)) o.visible = false; });
    const kind = file === 'knight' || file === 'mage' ? 'Rectangle_Shield' : 'Round_Shield'; let shield = root.getObjectByName(kind);
    if (!shield) { shield = lib.knight.scene.getObjectByName(kind).clone(); bone.handslotl.add(shield); }
    shield.visible = true;
    root.traverse(o => { if (/_Cape$/.test(o.name) && o.isMesh) o.material = mat(color, .9, 0, { side: THREE.DoubleSide }); });
    weld(root);
    if (file === 'rogue' || file === 'mage') bone.head.add(galea(color));
    if (file === 'knight') { const p = plume(color); p.position.set(0, .56, -.02); bone.head.add(p); }
    const mx = u.mx = new THREE.AnimationMixer(root), clip = n => lib.knight.animations.find(a => a.name === n), A = u.A = {};
    const act = (k, c, once) => { const a = A[k] = mx.clipAction(c); if (once) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } else { a.play(); a.setEffectiveWeight(0); } return a; };
    act('idleUp', part(clip('Unarmed_Idle'), true)); act('idleLo', part(clip('Unarmed_Idle'), false)); act('runUp', part(clip('Running_A'), true)); act('runLo', part(clip('Running_A'), false));
    act('guardUp', part(clip('Blocking'), true)); act('toss', part(clip('Throw'), true), true); act('ouch', part(clip('Hit_A'), true), true); act('die', clip('Death_A'), true); act('cheer', clip('Cheer'));
    u.run = 0; u.top = 0; u.hot = null; u.carry = 0; u.guard = 0; u.dead = false;
    u.once = (k, speed, from = 0) => { u.hot?.stop(); const a = u.hot = A[k]; a.reset(); a.time = from; a.timeScale = speed; a.setEffectiveWeight(1); a.play(); u.top = 1; };

    // La Fuerza: extiende el brazo hacia el objeto que flota
    const q = new THREE.Quaternion(), p = new THREE.Quaternion(), w = new THREE.Quaternion(), d = new V3(), to = new V3();
    const point = (b, x, y, z, k) => { b.parent.updateWorldMatrix(true, false); b.updateWorldMatrix(false, false); b.parent.getWorldQuaternion(p); b.getWorldQuaternion(q); d.set(0, 1, 0).applyQuaternion(q); to.set(x, y, z).normalize().applyQuaternion(g.quaternion); w.setFromUnitVectors(d, to).multiply(q).premultiply(p.invert()); b.quaternion.slerp(w, k); };
    u.tick = (dt, speed, carrying, blocking, down, win) => {
      const ease = 1 - Math.exp(-12 * dt); u.run += (Math.min(1, speed / 2.5) - u.run) * ease; u.carry += ((carrying ? 1 : 0) - u.carry) * (1 - Math.exp(-18 * dt));
      u.guard += ((blocking ? 1 : 0) - u.guard) * (1 - Math.exp(-22 * dt));
      if (u.hot && (u.hot.time >= u.hot.getClip().duration * .8 || !u.hot.isRunning())) { u.top = Math.max(0, u.top - dt * 7); if (!u.top) { u.hot.stop(); u.hot = null; } }
      if (down !== u.dead) { u.dead = down; if (down) { u.hot?.stop(); u.hot = null; u.top = 0; A.die.reset().play(); A.die.timeScale = 1.5; } else A.die.stop(); }
      const body = down ? 0 : 1, joy = win && !down ? 1 : 0, rest = body * (1 - joy), W = (k, v) => A[k].setEffectiveWeight(v);
      if (down) W('die', 1);
      W('cheer', joy); W('idleLo', (1 - u.run) * rest); W('runLo', u.run * rest); const arms = rest * (1 - u.top) * (1 - u.guard); W('idleUp', (1 - u.run) * arms); W('runUp', u.run * arms); W('guardUp', rest * (1 - u.top) * u.guard); u.hot?.setEffectiveWeight(u.top * rest);
      A.runLo.timeScale = A.runUp.timeScale = .75 + speed * .11; mx.update(dt);
      if (u.carry * (1 - u.guard) > .02 && !down && !u.top) { const k = u.carry * (1 - u.guard); point(bone.upperarmr, -.35, .75, 1, k); point(bone.lowerarmr, -.05, 1.1, 1, k); }
    };
    return g;
  }

  // ---------- Coliseo ----------
  function flames(scene) { // fuego: dos planos que siempre miran a la cámara
    const t = tex(canvas(64, 128, g => { for (const [c, r, y] of [['255,90,10', 30, 84], ['255,170,40', 21, 90], ['255,245,190', 11, 98]]) { const s = g.createRadialGradient(32, y, 0, 32, y, r); s.addColorStop(0, `rgba(${c},1)`); s.addColorStop(1, `rgba(${c},0)`); g.save(); g.translate(0, y); g.scale(1, 1.9); g.translate(0, -y * 1.02); g.fillStyle = s; g.fillRect(0, 0, 64, 128); g.restore(); } }));
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; const list = [];
    return { add(x, y, z, s = 1) { for (let i = 0; i < 2; i++) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); f.position.set(x, y + .3 * s, z); f.userData = { s, p: rand() * 9, y: y + .3 * s }; scene.add(f); list.push(f); } },
      tick(time) { for (const f of list) { const { s, p, y } = f.userData, k = Math.sin(time * 11 + p) * .12 + Math.sin(time * 23 + p * 2) * .08; f.scale.set((1 - k) * .72 * s, (1.25 + k * 2) * s, 1); f.position.y = y + k * .2; f.material.rotation = Math.sin(time * 7 + p) * .1; } } };
  }

  function arena(scene) {
    const R = Sim.R + .1, fire = flames(scene), put = (o, a, r, y) => { o.position.set(Math.cos(a) * r, y, Math.sin(a) * r); o.rotation.y = -a - Math.PI / 2; scene.add(o); return o; };
    const stone = masonry(512, 4, 3, [232, 206, 164], [176, 138, 96]), old = masonry(512, 6, 4, [214, 164, 112], [150, 98, 60]);
    const floor = mesh(new THREE.CircleGeometry(R, 72), sand(), 0, 0, 0, false); floor.rotation.x = -Math.PI / 2; scene.add(floor);

    // Muro: solo se ve por dentro, así el lado cercano no tapa la pelea
    const wall = mesh(new THREE.CylinderGeometry(R, R, 2.3, 96, 1, true), tiled(old, 25, 1, { side: THREE.BackSide }), 0, 1.15, 0, false); scene.add(wall);
    const trim = (y, h, d) => { const o = lathe([[R, y], [R - d, y + h * .25], [R - d, y + h * .75], [R, y + h]], new Std({ color: 0xefdcb8, roughness: .6, side: THREE.BackSide }), 96); o.castShadow = false; scene.add(o); };
    trim(0, .3, .1); trim(2.05, .32, .16);

    // Gradas con pasillos
    const pts = [[R, 2.36], [R + 1, 2.36]]; for (let i = 0; i < 7; i++) pts.push([R + 1 + i * 1.1, 2.9 + i * .8], [R + 2.1 + i * 1.1, 2.9 + i * .8]);
    const flat = pts.slice(1).flatMap((p, i) => [pts[i], p]); // aristas vivas
    const seats = lathe(flat, tiled(stone, 38, 8, { side: THREE.DoubleSide }), 96); seats.castShadow = false; scene.add(seats);
    const step = []; for (let k = 0; k < 8; k++) for (let i = 0; i < 14; i++) { const a = (k + .5) * Math.PI / 4, r = R + 1.1 + i * .55, b = new THREE.BoxGeometry(1.1, .4, .6); b.rotateY(-a - Math.PI / 2); b.translate(Math.cos(a) * r, 2.75 + i * .4, Math.sin(a) * r); step.push(b); }
    scene.add(mesh(THREE.mergeGeometries(step), mat(0xd9bd90, .9), 0, 0, 0, false));

    // Dos pisos de arcos
    const top = R + 9.3, n = 44, w = 2 * Math.PI * top / n, shape = h => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); const o = new THREE.Path(), q = w * .3; o.moveTo(-q, .5); o.lineTo(q, .5); o.lineTo(q, h * .52); o.absarc(0, h * .52, q, 0, Math.PI, false); o.lineTo(-q, .5); s.holes.push(o); return new THREE.ExtrudeGeometry(s, { depth: .8, bevelEnabled: false, curveSegments: 8 }); };
    const parts = [], posts = [], cap = [];
    for (let k = 0; k < n; k++) for (const [y, h] of [[8.2, 4.4], [12.9, 3.6]]) {
      const a = k / n * Math.PI * 2, g = shape(h); g.rotateY(-a - Math.PI / 2); g.translate(Math.cos(a) * top, y, Math.sin(a) * top); parts.push(g);
      const b = (k + .5) / n * Math.PI * 2, r = top - .75, c = new THREE.CylinderGeometry(.2, .24, h - .5, 8); c.translate(Math.cos(b) * r, y + h / 2, Math.sin(b) * r); posts.push(c);
      for (const q of [y + .15, y + h - .15]) { const e = new THREE.BoxGeometry(.62, .28, .62); e.rotateY(-b); e.translate(Math.cos(b) * r, q, Math.sin(b) * r); cap.push(e); }
    }
    const facade = tiled(stone, .22, .22); scene.add(mesh(THREE.mergeGeometries(parts), facade, 0, 0, 0, false), mesh(THREE.mergeGeometries([...posts, ...cap]), mat(0xf3e3c6, .7), 0, 0, 0, false));
    for (const y of [12.6, 16.5]) { const c = lathe([[top + 1, y], [top - .7, y], [top - 1, y + .2], [top - 1, y + .4], [top + 1, y + .4]], mat(0xf0dcb6, .7, 0, { side: THREE.DoubleSide }), 96); c.castShadow = false; scene.add(c); }

    // Toldos
    for (let k = 0; k < 24; k++) { const a = (k + .5) / 24 * Math.PI * 2, g = new THREE.PlaneGeometry(3.4, 5.4, 6, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 5.4 + .5; p.setX(i, p.getX(i) * (1 - (1 - v) * .35)); p.setZ(i, -Math.sin(v * Math.PI) * .7 + Math.cos(p.getX(i) * 1.6) * .12); } g.computeVertexNormals(); g.rotateX(1.33); const o = mesh(g, k % 2 ? M.red : mat(0xf2dfb9, .9, 0, { side: THREE.DoubleSide }), 0, 0, 0, false); put(o, a, top - 2.9, 16); }

    // Estandartes, puertas y antorchas del muro
    const cloth = tex(canvas(256, 512, g => {
      g.fillStyle = '#a5161f'; g.fillRect(0, 0, 256, 512); for (let i = 0; i < 2600; i++) { g.fillStyle = rand() < .5 ? '#00000010' : '#ffffff0c'; g.fillRect(rand() * 256, rand() * 512, 1, 16); }
      g.strokeStyle = g.fillStyle = '#f0b93f'; g.lineWidth = 9; g.strokeRect(16, 16, 224, 440); g.font = '700 62px Georgia,serif'; g.textAlign = 'center'; g.fillText('SPQR', 128, 396);
      for (const q of [-1, 1]) for (let i = 0; i < 9; i++) { const a = Math.PI / 2 + q * (.35 + i * .27), x = 128 + Math.cos(a) * 72, y = 205 + Math.sin(a) * 78; g.save(); g.translate(x, y); g.rotate(a + q * .9); g.beginPath(); g.ellipse(0, 0, 19, 8, 0, 0, 7); g.fill(); g.restore(); }
      g.beginPath(); g.moveTo(128, 160); for (let i = 1; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 17 : 42; g.lineTo(128 + Math.cos(a) * r, 202 + Math.sin(a) * r); } g.fill();
      for (let i = 0; i < 16; i++) g.fillRect(i * 16 + 3, 474, 9, 38);
    }));
    const flag = new THREE.PlaneGeometry(1.15, 2, 10, 6), fp = flag.attributes.position; for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin(fp.getX(i) * 9) * .05 * (1 - fp.getY(i))); flag.computeVertexNormals();
    const flagM = new Std({ map: cloth, roughness: .85, side: THREE.DoubleSide });
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12;
      if (i % 4 === 0) {
        const d = group(), hole = new THREE.Shape(); hole.moveTo(-1.05, 0); hole.lineTo(1.05, 0); hole.lineTo(1.05, 1); hole.absarc(0, 1, 1.05, 0, Math.PI, false); d.add(mesh(new THREE.ShapeGeometry(hole, 16), M.dark, 0, 0, .02, false));
        for (let k = 0; k < 13; k++) { const t = Math.PI * k / 12, b = box(.3, .38, .34, M.marble, Math.cos(t) * 1.2, 1 + Math.sin(t) * 1.2, .06); b.rotation.z = t - Math.PI / 2; d.add(b); }
        for (const q of [-1, 1]) d.add(box(.34, 1, .34, M.marble, q * 1.2, .5, .06));
        for (let k = -4; k <= 4; k++) d.add(box(.06, 1 + Math.sqrt(Math.max(0, 1.1 - (k * .23) ** 2)), .06, M.iron, k * .23, .5 + Math.sqrt(Math.max(0, 1.1 - (k * .23) ** 2)) / 2, .1)); for (const y of [.4, .9, 1.4]) d.add(box(y > 1.2 ? 1.8 : 2.1, .06, .06, M.iron, 0, y, .13));
        d.traverse(o => { o.castShadow = false; }); put(d, a, R - .06, 0);
      } else if (i % 4 === 2) { const o = mesh(flag, flagM, 0, 0, 0, false); put(o, a, R - .22, 1.12); const bar = mesh(new THREE.CylinderGeometry(.045, .045, 1.4, 8), M.gold, 0, 0, 0, false); bar.geometry.rotateZ(Math.PI / 2); put(bar, a, R - .22, 2.13); }
      else { const b = lathe([[0, 0], [.05, 0], [.07, .35], [.2, .5], [.22, .6], [0, .6]], M.bronze, 12); put(b, a, R - .3, 1); fire.add(Math.cos(a) * (R - .3), 1.62, Math.sin(a) * (R - .3), .6); }
    }

    // Palco del emperador
    const p = group(box(5.4, 2.6, 2.8, tiled(stone, 1.4, .7), 0, 1.3, 0), box(5.7, .22, 3.1, M.marble, 0, 2.65, 0), box(5.8, .3, 3.2, M.gold, 0, 5.85, 0));
    for (const x of [-2.5, 2.5]) for (const z of [-1.3, 1.3]) p.add(pillar(.17, 3, x, 2.75, z));
    const roof = mesh(new THREE.CylinderGeometry(3.1, 3.1, 3.1, 3, 1), M.red, 0, 6.75, 0); roof.geometry.rotateX(Math.PI / 2); roof.geometry.rotateZ(Math.PI); roof.scale.set(1.05, .42, 1); roof.position.y = 6.62; p.add(roof);
    p.add(box(1.3, 2.1, .25, M.red, 0, 3.8, -.6, .08), box(1.3, .5, 1, M.gold, 0, 3, -.1, .06)); const front = mesh(new THREE.PlaneGeometry(2.6, 1.7), flagM, 0, 1.5, 1.43); p.add(front);
    const cesar = THREE.cloneSkinned(lib.mage.scene); cesar.position.set(0, 3.2, .15); cesar.scale.setScalar(1.15); p.add(cesar); p.traverse(o => { o.castShadow = false; }); put(p, -Math.PI / 2, R + 2.1, 2);
    const ruler = new THREE.AnimationMixer(cesar), rest = ruler.clipAction(lib.knight.animations.find(a => a.name === 'Unarmed_Idle')), clap = ruler.clipAction(lib.knight.animations.find(a => a.name === 'Cheer')); rest.play(); clap.play();

    // Columnas de la arena
    function pillar(r, h, x, y, z) {
      const s = new THREE.Shape(), N = 20; for (let i = 0; i <= N * 4; i++) { const a = i / (N * 4) * 6.2832, q = r * (1 - .07 * Math.abs(Math.sin(a * N / 2))); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
      const g = new THREE.ExtrudeGeometry(s, { depth: h * .84, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
      return group(mesh(g, M.marble, x, y + h * .07, z), mesh(new THREE.LatheGeometry([[0, 0], [r * 1.4, 0], [r * 1.4, h * .03], [r * 1.18, h * .045], [r * 1.25, h * .07], [0, h * .07]].map(q => new V2(...q)), 24), M.marble, x, y, z), mesh(new THREE.LatheGeometry([[0, 0], [r, 0], [r * 1.12, h * .02], [r * 1.02, h * .03], [r * 1.45, h * .08], [r * 1.5, h * .1], [0, h * .1]].map(q => new V2(...q)), 24), M.marble, x, y + h * .9, z));
    }
    const posts2 = [];
    for (const q of Sim.PILLARS) {
      const c = group(pillar(.66, 3, 0, .2, 0), box(1.75, .24, 1.75, tiled(stone, .6, .1), 0, .12, 0, .03), box(1.7, .2, 1.7, M.marble, 0, 3.28, 0, .03), lathe([[0, 0], [.2, 0], [.14, .12], [.5, .36], [.56, .46], [.46, .44], [0, .3]], M.bronze, 20)); c.children[3].position.y = 3.38;
      const band = mesh(new THREE.TorusGeometry(.67, .05, 8, 28), M.gold, 0, 2.45, 0); band.rotation.x = Math.PI / 2; c.add(band); c.position.set(q.x, 0, q.z); scene.add(c); fire.add(q.x, 3.2, q.z, 1); c.scale.setScalar(.85); const own = new Map(); c.traverse(o => { if (o.isMesh) { if (!own.has(o.material)) own.set(o.material, o.material.clone()); o.material = own.get(o.material); } }); posts2.push({ q, g: c, m: [...own.values()], v: 1 });
    }

    // Piedras sueltas
    const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.1, 0), mat(0xb08a5e, 1, 0, { flatShading: true }), 220), m = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V3();
    for (let i = 0; i < 220; i++) { const a = rand() * 7, r = R * Math.sqrt(.2 + rand() * .75), s = .3 + rand() * rand() * 1.5; rocks.setMatrixAt(i, m.compose(new V3(Math.cos(a) * r, .02, Math.sin(a) * r), Q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, 0)), S.set(s, s * .6, s))); } rocks.receiveShadow = true; scene.add(rocks);

    // Público: túnicas de colores y piel, con los brazos en alto
    const tunic = new THREE.LatheGeometry([[.27, 0], [.25, .3], [.2, .55], [.1, .66], [0, .68]].map(q => new V2(...q)), 9);
    const ball = new THREE.IcosahedronGeometry(.17, 1); ball.translate(0, .82, 0); const hair = new THREE.SphereGeometry(.185, 8, 4, 0, 7, 0, 1.5); hair.rotateX(-.35); hair.translate(0, .85, -.01);
    const arm = q => { const g = new THREE.CylinderGeometry(.045, .055, .48, 5); g.translate(0, .24, 0); g.rotateZ(-q * .45); g.translate(q * .2, .52, 0); return g.toNonIndexed(); };
    const N = 640, SEC = 16, who = [], soft = () => mat(0xffffff, 1), sets = [[tunic, [0xf4e8d0, 0xb3262e, 0xe2a63a, 0x3f7f8c, 0xf4e8d0, 0xc9713a, 0x7d4a86, 0xdfcfae]], [THREE.mergeGeometries([ball, arm(1), arm(-1)]), [0xe3ab7e, 0xc48a5e, 0x8d5a3a, 0xd59b6e]], [hair, [0x2a1a12, 0x4c2f1c, 0x6e4a2a, 0x8a8178]]].map(([g, c]) => { const m = soft(); return [Array.from({ length: SEC }, () => { const o = new THREE.InstancedMesh(g, m, N / SEC); o.boundingSphere = new THREE.Sphere(); return o; }), c]; });
    const C = new THREE.Color(); for (let i = 0; i < N; i++) {
      let row, a; do { row = rand() * 7 | 0; a = ((i / (N / SEC) | 0) + rand()) / SEC * Math.PI * 2; } while ((row < 4 && Math.abs(Math.atan2(Math.cos(a), -Math.sin(a))) < .19) || Math.abs(((a + Math.PI * 8) % (Math.PI / 4)) - Math.PI / 8) < .036);
      const r = R + 1.62 + row * 1.1; who.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: 2.9 + row * .8, a: -a - Math.PI / 2, p: rand() * 7, s: .92 + rand() * .25 }); for (const [o, c] of sets) o[i / (N / SEC) | 0].setColorAt(i % (N / SEC), C.setHex(c[rand() * c.length | 0]).multiplyScalar(.8 + rand() * .3));
    }
    // El público va por sectores: el que no se ve no se anima ni se dibuja
    const PER = N / SEC, seen = Array(SEC).fill(true);
    for (const [l] of sets) l.forEach((o, n) => { const a = (n + .5) / SEC * Math.PI * 2; o.boundingSphere.set(new V3(Math.cos(a) * (R + 5), 5.5, Math.sin(a) * (R + 5)), 7.5); o.castShadow = o.receiveShadow = false; o.onBeforeRender = () => { seen[n] = true; }; scene.add(o); });
    const Y = new V3(0, 1, 0), P = new V3(); let half = 0;
    function tick(t, dt, joy) {
      fire.tick(t); half ^= 1; clap.setEffectiveWeight(Math.min(1, joy * 1.5)); rest.setEffectiveWeight(1 - Math.min(1, joy * 1.5)); ruler.update(dt);
      for (let n = 0; n < SEC; n++) {
        if (!seen[n]) continue; seen[n] = false;
        for (let j = half; j < PER; j += 2) { const v = who[n * PER + j], y = v.y + Math.abs(Math.sin(t * (2.5 + joy * 5) + v.p)) * (.03 + joy * .4); m.compose(P.set(v.x, y, v.z), Q.setFromAxisAngle(Y, v.a + Math.sin(t + v.p) * .25), S.setScalar(v.s)); for (const [l] of sets) l[n].setMatrixAt(j, m); }
        for (const [l] of sets) l[n].instanceMatrix.needsUpdate = true;
      }
    }
    tick(0, 0, 0); seen.fill(true); tick(0, 0, 0);
    scene.children.filter(o => o.type === 'Group' && !posts2.some(c => c.g === o)).forEach(bake);
    // La columna que te tapa se vuelve transparente
    const clear = (p, dt) => { for (const c of posts2) { const dz = c.q.z - p.z, hide = Math.abs(c.q.x - p.x) < 1.3 && dz > 0 && dz < 4; c.v += ((hide ? .3 : 1) - c.v) * Math.min(1, dt * 10); const see = c.v < .98; for (const k of c.m) { if (k.transparent !== see) { k.transparent = see; k.needsUpdate = true; } k.opacity = see ? c.v : 1; } } };
    return { tick, clear, thin: () => { for (const [l] of sets) for (const o of l) o.count = PER >> 1; } }; // menos público si el aparato va justo
  }

  // Cielo cálido, que además ilumina metales y mármol
  function sky(scene, ren) {
    const t = tex(canvas(512, 256, (g, w, h) => {
      const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#2f79b8'); s.addColorStop(.36, '#8cc3dc'); s.addColorStop(.5, '#ffe2ae'); s.addColorStop(.54, '#d9a263'); s.addColorStop(1, '#7a4c28'); g.fillStyle = s; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 42; i++) { const x = rand() * w, y = 55 + rand() * 60, r = 8 + rand() * 20; for (let k = 0; k < 7; k++) { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, '#fff6e333'); q.addColorStop(1, '#fff6e300'); g.save(); g.translate((x + k * r * .6) % w, y + rand() * 5); g.scale(1.7, .5); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); } }
      const q = g.createRadialGradient(150, 50, 0, 150, 50, 46); q.addColorStop(0, '#ffffff'); q.addColorStop(.25, '#fff3cf'); q.addColorStop(1, '#fff3cf00'); g.fillStyle = q; g.fillRect(90, 0, 120, 110);
    })); t.mapping = THREE.EquirectangularReflectionMapping; scene.background = t;
    const pm = new THREE.PMREMGenerator(ren); scene.environment = pm.fromEquirectangular(t).texture; pm.dispose();
  }
  return { load, things, fighter, arena, sky };
})();
