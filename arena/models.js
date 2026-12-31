// Todo lo que se ve: arena, gladiadores y objetos, hechos con figuras simples.
const Models = (() => {
  const mats = {};
  const mat = c => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c }));
  const mesh = (g, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, typeof m === 'object' ? m : mat(m));
    o.position.set(x, y, z); o.castShadow = true; return o;
  };
  const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const cyl = (a, b, h, m, x, y, z, n = 14) => mesh(new THREE.CylinderGeometry(a, b, h, n), m, x, y, z);
  const ball = (r, m, x, y, z) => mesh(new THREE.SphereGeometry(r, 16, 12), m, x, y, z);
  const lathe = (pts, m, n = 14) => mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n), m);
  const group = (...a) => { const g = new THREE.Group(); g.add(...a); return g; };
  function paint(w, h, fn) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  // Los objetos nacen con la base en y = 0
  const things = {
    botella: () => group(lathe([[0, 0], [.2, 0], [.22, .06], [.22, .5], [.08, .72], [.08, .95], [0, .95]], 0x1f8f5a), cyl(.225, .225, .24, 0xfff1d2, 0, .3, 0), cyl(.1, .1, .1, 0xc4242f, 0, .97, 0)),
    sandia: () => {
      const t = paint(256, 64, (g, w, h) => { g.fillStyle = '#3f9b3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#17572a'; for (let i = 0; i < 8; i++) for (let y = 0; y < h; y += 4) g.fillRect(i * 32 + 8 + Math.sin(y * .5) * 4, y, 13, 4); });
      const b = ball(.46, new THREE.MeshLambertMaterial({ map: t }), 0, .44, 0); b.scale.set(1, .95, 1.2);
      return group(b, cyl(.03, .04, .16, 0x6d4a22, 0, .92, 0));
    },
    silla: () => {
      const w = 0xb5652b, g = group(box(.8, .11, .8, 0xd9853b, 0, .6, 0), box(.8, .16, .09, w, 0, 1.36, -.36), box(.8, .14, .09, w, 0, 1.06, -.36));
      for (const x of [-.34, .34]) g.add(box(.1, .6, .1, w, x, .3, .34), box(.1, 1.45, .1, w, x, .72, -.36));
      return g;
    },
    barril: () => group(lathe([[0, 0], [.42, 0], [.55, .35], [.57, .6], [.55, .85], [.42, 1.2], [0, 1.2]], 0x9a5a2a, 16), cyl(.545, .515, .1, 0x4b4f57, 0, .27, 0, 16), cyl(.515, .545, .1, 0x4b4f57, 0, .93, 0, 16), cyl(.36, .36, .03, 0x6d3c18, 0, 1.2, 0, 16)),
    tele: () => {
      const a = cyl(.02, .02, .6, 0x33363c, -.18, 1.25, 0, 6), b = cyl(.02, .02, .6, 0x33363c, .18, 1.25, 0, 6); a.rotation.z = .5; b.rotation.z = -.5;
      return group(box(1.3, .95, .8, 0x7a3f22, 0, .55, 0), box(.88, .7, .06, 0x1d2430, -.13, .56, .4), box(.78, .6, .06, 0x59c7d6, -.13, .56, .42), cyl(.07, .07, .08, 0xffc83d, .48, .75, .42), box(.18, .3, .04, 0x3d1d0e, .48, .42, .41), a, b, box(1, .1, .6, 0x33363c, 0, .04, 0));
    },
    refri: () => group(box(1.15, 2.1, 1, 0xe9f1f0, 0, 1.08, 0), box(1.17, .05, 1.02, 0x8fa3a6, 0, 1.45, 0), box(.07, .4, .1, 0x66787c, -.42, 1.72, .54), box(.07, .6, .1, 0x66787c, -.42, 1.02, .54), box(.2, .2, .03, 0xffc83d, .25, 1.75, .51), box(.16, .22, .03, 0xc4242f, .1, 1.1, .51), box(1, .1, .85, 0x3a4649, 0, .03, 0)),
  };

  function fighter(color) {
    const skin = 0xd99a6c, gold = 0xe0a52e, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    body.add(cyl(.36, .27, .62, skin, 0, 1.08, 0), cyl(.3, .44, .36, color, 0, .72, 0), cyl(.31, .31, .1, gold, 0, .88, 0));
    const strap = box(.14, .72, .05, 0x5d3017, 0, 1.1, .31); strap.rotation.z = .6; body.add(strap);
    const cape = box(.62, .85, .06, color, 0, 1, -.36); cape.rotation.x = .14; body.add(cape);
    const helm = mesh(new THREE.SphereGeometry(.33, 16, 10, 0, 6.3, 0, 1.75), gold, 0, 1.66, 0);
    const crest = mesh(new THREE.TorusGeometry(.33, .1, 6, 12, 2.7), color, 0, 1.7, 0); crest.rotation.set(0, Math.PI / 2, .2, 'YXZ');
    const eye = x => box(.07, .09, .04, 0x2b1510, x, 1.6, .27);
    body.add(ball(.28, skin, 0, 1.58, .02), helm, crest, eye(-.1), eye(.1), box(.07, .3, .06, gold, 0, 1.62, .31));
    const limb = (x, y, len, r, end) => { const p = new THREE.Group(); p.position.set(x, y, 0); p.add(cyl(r, r * .85, len, skin, 0, -len / 2, 0, 8), end); body.add(p); return p; };
    const arm = x => { const h = ball(.13, skin, 0, -.6, 0); h.add(cyl(.12, .12, .2, 0x5d3017, 0, .2, 0, 8)); return limb(x, 1.3, .55, .11, h); };
    const leg = x => limb(x, .62, .55, .13, box(.22, .13, .34, 0x5d3017, 0, -.55, .05));
    g.userData = { body, arms: [arm(-.44), arm(.44)], legs: [leg(-.17), leg(.17)] };
    return g;
  }

  function arena(scene) {
    const R = Sim.R + .1;
    const sand = paint(1024, 1024, (g, w) => {
      g.fillStyle = '#efc077'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < .5 ? '#d9a35a55' : '#fbdc9f66'; g.fillRect(Math.random() * w, Math.random() * w, 2 + Math.random() * 5, 2); }
      g.strokeStyle = '#c9853f'; g.lineWidth = 9; for (const r of [.47, .16]) { g.beginPath(); g.arc(w / 2, w / 2, r * w, 0, 7); g.stroke(); }
      g.strokeStyle = '#c9853f66'; g.lineWidth = 5; // rastros en la arena
      for (let i = 0; i < 26; i++) { const a = Math.random() * 7, r = 100 + Math.random() * 340; g.beginPath(); g.arc(w / 2, w / 2, r, a, a + .15 + Math.random() * .3); g.stroke(); }
      g.fillStyle = '#c9853f'; g.translate(w / 2, w / 2);
      for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, -140); g.lineTo(22, -34); g.lineTo(-22, -34); g.fill(); }
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 64), new THREE.MeshLambertMaterial({ map: sand }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

    const brick = paint(1024, 128, (g, w, h) => {
      g.fillStyle = '#b9683c'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++) for (let x = -1; x < 16; x++) { g.fillStyle = ['#c97a49', '#c07042', '#d2875a'][(x * 7 + y * 5 + 21) % 3]; g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); }
      g.fillStyle = '#f3dcae'; g.fillRect(0, 0, w, 16);
    });
    brick.wrapS = THREE.RepeatWrapping; brick.repeat.set(4, 1);
    // Solo se ve por dentro, así el lado cercano a la cámara no tapa la pelea
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2.2, 64, 1, true), new THREE.MeshLambertMaterial({ map: brick, side: THREE.BackSide }));
    wall.position.y = 1.1; scene.add(wall);

    const seats = [[R, 2.2], [R + .9, 2.2]]; // gradas
    for (let i = 0; i < 7; i++) seats.push([R + .9 + i * 1.1, 2.7 + i * .8], [R + 2 + i * 1.1, 2.7 + i * .8]);
    const stone = lathe(seats, new THREE.MeshLambertMaterial({ color: 0xc58a5a, side: THREE.DoubleSide, flatShading: true }), 64);
    stone.castShadow = false; scene.add(stone);

    // Arcos de arriba
    const top = R + 9.2, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), n = 40;
    const cols = new THREE.InstancedMesh(new THREE.BoxGeometry(.9, 5, 1), mat(0xd9a368), n);
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832; cols.setMatrixAt(i, m.compose(new THREE.Vector3(Math.cos(a) * top, 9.5, Math.sin(a) * top), q.setFromAxisAngle(up, -a), one)); }
    cols.instanceMatrix.needsUpdate = true; cols.frustumCulled = false; scene.add(cols);
    const ring = lathe([[top - .6, 12], [top + .8, 12], [top + .8, 13.4], [top - .6, 13.4], [top - .6, 12]], new THREE.MeshLambertMaterial({ color: 0xe9c08a, side: THREE.DoubleSide }), 64); ring.castShadow = false; scene.add(ring);

    // Estandartes, puertas y palco
    const face = (o, a, r, y) => { o.position.set(Math.cos(a) * r, y, Math.sin(a) * r); o.rotation.y = -a - Math.PI / 2; scene.add(o); };
    const cloth = paint(64, 128, g => { g.fillStyle = '#b81f2c'; g.fillRect(0, 0, 64, 128); g.strokeStyle = '#ffc83d'; g.lineWidth = 6; g.strokeRect(6, -6, 52, 124); g.beginPath(); g.arc(32, 58, 13, 0, 7); g.stroke(); });
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      if (i % 3) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.75), new THREE.MeshLambertMaterial({ map: cloth })); face(b, a, R - .12, 1.2); }
      else {
        const d = group(box(2, 1.8, .1, 0x2b1510, 0, .9, 0), box(2.4, .25, .24, 0xf3dcae, 0, 1.9, 0));
        for (let k = -3; k <= 3; k++) d.add(box(.08, 1.8, .06, 0x6a5a50, k * .28, .9, .1));
        d.traverse(o => o.castShadow = false); if (i !== 3) face(d, a, R - .15, 0);
      }
    }
    const box1 = group(box(5, 2.2, 2.4, 0xf3dcae, 0, 1.1, 0), box(5.4, .2, 2.8, 0xb81f2c, 0, 4.6, 0), box(5.4, .5, .1, 0xffc83d, 0, 4.4, 1.4), box(1, 1.6, .5, 0xffc83d, 0, 2.9, -.5), ball(.32, 0xd99a6c, 0, 3.75, 0), cyl(.3, .5, 1.1, 0x7a2a8c, 0, 2.9, 0));
    for (const x of [-2.4, 2.4]) box1.add(cyl(.14, .14, 2.4, 0xfff1d2, x, 3.4, 1.1), cyl(.14, .14, 2.4, 0xfff1d2, x, 3.4, -1));
    face(box1, -Math.PI / 2, R + 1.8, 2);

    // Público
    const N = 620, crowd = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, .3, .75, 6), new THREE.MeshLambertMaterial(), N), heads = new THREE.InstancedMesh(new THREE.SphereGeometry(.2, 7, 5), new THREE.MeshLambertMaterial(), N);
    const C = new THREE.Color(), tone = [0xfff1d2, 0xc4242f, 0x2f8f9d, 0xffc83d, 0xf0803c, 0xffffff, 0x8c4a9c], skins = [0xe8b48a, 0xc98a5c, 0x8a5636], who = [];
    for (let i = 0; i < N; i++) {
      const row = 1 + Math.floor(Math.random() * 6), a = Math.random() * 6.2832;
      if (row < 4 && Math.abs(Math.atan2(Math.cos(a), -Math.sin(a))) < .3) { who.push(null); continue; }
      who.push({ x: Math.cos(a) * (R + 1.5 + (row - 1) * 1.1), z: Math.sin(a) * (R + 1.5 + (row - 1) * 1.1), y: 3.05 + (row - 1) * .8, p: Math.random() * 7 });
      crowd.setColorAt(i, C.setHex(tone[i % 7])); heads.setColorAt(i, C.setHex(skins[i % 3]));
    }
    crowd.frustumCulled = heads.frustumCulled = false; scene.add(crowd, heads);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const cheer = (t, joy) => {
      who.forEach((w, i) => {
        if (!w) { crowd.setMatrixAt(i, zero); heads.setMatrixAt(i, zero); return; }
        const y = w.y + Math.abs(Math.sin(t * (3 + joy * 5) + w.p)) * (.07 + joy * .45);
        crowd.setMatrixAt(i, m.makeTranslation(w.x, y, w.z)); heads.setMatrixAt(i, m.makeTranslation(w.x, y + .52, w.z));
      });
      crowd.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    };

    for (const p of Sim.PILLARS) {
      const c = group(cyl(.72, .78, 2.9, 0xf3e3c3, 0, 1.6, 0, 12), box(1.8, .3, 1.8, 0xe0c596, 0, .15, 0), box(1.75, .3, 1.75, 0xe0c596, 0, 3.1, 0), cyl(.5, .3, .35, 0x5d3017, 0, 3.42, 0, 10), mesh(new THREE.ConeGeometry(.36, .8, 7), new THREE.MeshBasicMaterial({ color: 0xff8a1f }), 0, 3.95, 0));
      c.position.set(p.x, 0, p.z); c.traverse(o => o.receiveShadow = true); scene.add(c);
    }
    return { cheer };
  }
  return { things, fighter, arena, mat };
})();
