// Control con la mano. El video se analiza en el propio aparato y no se envía a nadie.
// La mano es un joystick en el aire: `x`,`z` dicen hacia dónde y `fist` si está cerrada.
const Hand = (() => {
  const s = { on: false, seen: false, fist: false, x: 0, z: 0, px: .5, py: .5 };
  let lm, video, stream, next = 0, lastT = -1, gone = 0, base = null, votes = 0;
  const DIR = 'lib/mano/', SIZE = 17243091; // bytes de wasm + modelo, para mostrar el avance

  async function load(progress) {
    if (lm) return;
    let got = 0;
    const bytes = async f => {
      const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status);
      const parts = [], rd = r.body.getReader();
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(.99, got / SIZE)); }
      return new Blob(parts, { type: f.endsWith('wasm') ? 'application/wasm' : '' });
    };
    const [lib, wasm, model] = await Promise.all([import('./' + DIR + 'vision.js'), bytes('vision_wasm_internal.wasm'), bytes('hand_landmarker.task')]);
    const url = URL.createObjectURL(wasm), buf = new Uint8Array(await model.arrayBuffer());
    const make = delegate => lib.HandLandmarker.createFromOptions(
      { wasmLoaderPath: new URL(DIR + 'vision_wasm_internal.js', document.baseURI).href, wasmBinaryPath: url },
      { baseOptions: { modelAssetBuffer: buf.slice(), delegate }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .5, minTrackingConfidence: .5 });
    try { lm = await make('GPU'); } catch { lm = await make('CPU'); }
  }

  async function start(el, progress) {
    video = el;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('sin cámara'), { name: 'NotFoundError' });
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } } });
    try { video.srcObject = stream; await video.play(); await load(progress); } catch (e) { stop(); throw e; }
    Object.assign(s, { on: true, seen: false, fist: false, x: 0, z: 0 }); base = null; votes = 0;
  }
  function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; if (video) video.srcObject = null; Object.assign(s, { on: false, seen: false, fist: false, x: 0, z: 0 }); }

  // Cuánto se estiran los dedos: ~1 en puño, ~1.8 con la mano abierta
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const openness = w => [[8, 5], [12, 9], [16, 13], [20, 17]].reduce((n, [tip, mcp]) => n + D(w[tip], w[0]) / D(w[mcp], w[0]), 0) / 4;

  function poll(now) {
    if (!s.on || now < next || video.readyState < 2 || video.currentTime === lastT) return s;
    lastT = video.currentTime;
    const t0 = performance.now(), r = lm.detectForVideo(video, now), cost = performance.now() - t0;
    next = now + Math.max(40, cost * 2.5); // deja tiempo para dibujar el juego
    const p = r.landmarks[0];
    if (!p) { if (now - gone > 350) { s.seen = false; s.x = s.z = 0; base = null; } return s; }
    gone = now;
    const o = openness(r.worldLandmarks[0]); s.open = o;
    // Hacen falta dos lecturas seguidas para cambiar, así no parpadea
    const want = o < 1.3 ? true : o > 1.5 ? false : s.fist;
    if (!s.seen) { s.fist = want; votes = 0; } else if (want !== s.fist) { if (++votes >= 2) { s.fist = want; votes = 0; } } else votes = 0;
    s.seen = true;
    // Centro de la palma, en espejo. Los nudillos casi no se mueven al cerrar el puño
    const asp = video.videoWidth / video.videoHeight, c = k => (p[0][k] + p[5][k] + p[9][k] + p[17][k]) / 4;
    const x = (1 - c('x')) * asp, y = c('y');
    s.px = 1 - c('x'); s.py = y;
    const palm = Math.hypot((p[0].x - p[9].x) * asp, p[0].y - p[9].y, (p[5].x - p[17].x) * asp, p[5].y - p[17].y);
    const reach = Math.max(.1, Math.min(.2, palm * .6));
    if (!base) base = { x: Math.max(.3 * asp, Math.min(.7 * asp, x)), y: Math.max(.3, Math.min(.7, y)) };
    let dx = x - base.x, dy = y - base.y; const l = Math.hypot(dx, dy) || 1e-6;
    if (l > reach) { base.x += dx * (1 - reach / l); base.y += dy * (1 - reach / l); dx *= reach / l; dy *= reach / l; } // el centro te sigue
    const m = Math.min(1, l / reach), k = m < .28 ? 0 : (m - .28) / .72 / (Math.min(l, reach) || 1);
    s.x = dx * k; s.z = dy * k;
    return s;
  }
  return { start, stop, poll, state: s };
})();
