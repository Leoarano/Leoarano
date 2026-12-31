// Control con la mano. El video se analiza en el propio aparato y no se envía a nadie.
// Puño = `fist`.
// El análisis va en un hilo aparte, para que el juego no se frene.

// Decide puño o abierta con una sola lectura. No usa una medida fija: compara con lo más
// cerrada (o abierta) que estuvo la mano, así basta abrirla a medias para soltar.
function makeGrip(fist = false) {
  let edge = fist ? 0.9 : 1.7;
  return o => {
    if (fist) { edge = Math.min(edge, o); if (o > Math.max(1.08, edge + 0.2)) { fist = false; edge = o; } }
    else { edge = Math.max(edge, o); if (o < Math.min(1.3, edge - 0.25)) { fist = true; edge = o; } }
    return fist;
  };
}

// Joystick en el aire: en el centro, quieto; hacia un lado, camina hacia ahí mientras la mano siga ahí.
// El centro no se corre nunca durante la pelea. `reach` es cuánto hay que mover la mano para ir a tope
function makeStick() {
  let bx, by, out = { x: 0, z: 0 }, was = false, from = null, last = null, ox = 0, oy = 0;
  return (x, y, reach, center, freeze, fist = false, busy = false) => {
    // Cerrar el puño corre un poco el centro de la palma. Se aprende cuánto y se descuenta, así agarrar y lanzar no camina
    if (fist !== was) { from = from ? null : last; was = fist; }
    if (from && !freeze) {
      const q = fist ? 1 : -1, sx = (x - from.x) * q / reach, sy = (y - from.y) * q / reach, c = .4 * Math.min(1, .8 / (Math.hypot(sx, sy) || 1));
      ox = ox * .6 + sx * c; oy = oy * .6 + sy * c; from = null;
    }
    last = { x, y }; if (fist) { x -= ox * reach; y -= oy * reach; }
    if (center || bx === undefined) { bx = x; by = y; return out = { x: 0, z: 0 }; }
    if (freeze) return out; // apretar o abrir deforma la palma un instante: se conserva el rumbo
    const dx = x - bx, dy = y - by, l = Math.hypot(dx, dy) || 1e-6, m = Math.min(1, l / reach), f = m < (busy ? .5 : .3) ? 0 : (m - .3) / .7 / l;
    return out = { x: dx * f, z: dy * f };
  };
}

// ¿Son dos manos de verdad? A veces el detector cuenta la misma mano dos veces, casi encimada. No importa si están abiertas o cerradas
function apart(a, b, asp) {
  const D = (p, q) => Math.hypot((p.x - q.x) * asp, p.y - q.y), size = q => D(q[0], q[9]) + D(q[5], q[17]);
  const mid = q => ({ x: (q[0].x + q[5].x + q[9].x + q[17].x) / 4, y: (q[0].y + q[5].y + q[9].y + q[17].y) / 4 }), m = size(a), n = size(b);
  return D(mid(a), mid(b)) > .7 * Math.max(m, n) && Math.min(m, n) > .5 * Math.max(m, n);
}

const Hand = (() => {
  const s = { on: false, seen: false, fist: false, two: false, x: 0, z: 0, px: .5, py: .5 };
  const REACH = .19; // recorrido de la mano para ir a tope, en palmas: unos 3 cm
  let det, video, stream, busy = false, lastT = -1, gone = 0, grip, side = 1, stick = null, size = 0, still = 0, solo = 0, duos = 0, miss = 0;
  const DIR = 'lib/mano/', SIZE = 17590000; // bytes que se bajan, para mostrar el avance

  // Se ejecuta en el hilo aparte. Recibe todo ya descargado, no usa la red
  function work(apart) {
    let lm, duo, n = 0, pair = 0, make;
    onmessage = async ({ data: m }) => {
      try {
        if (m.init) {
          self.exports = {}; self.module = { exports: self.exports }; importScripts(m.lib);
          const V = self.module.exports.HandLandmarker ? self.module.exports : self.exports;
          make = (delegate, numHands) => V.HandLandmarker.createFromOptions({ wasmLoaderPath: m.loader, wasmBinaryPath: m.wasm }, { baseOptions: { modelAssetBuffer: m.model.slice(), delegate }, runningMode: 'VIDEO', numHands, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .4 });
          make.any = async k => { try { return await make('GPU', k); } catch { return make('CPU', k); } }; lm = await make.any(1);
          postMessage({ ready: 1 });
        } else if (m.duo) { duo ||= await make.any(2); postMessage({ ready: 1 }); }
        else {
          // Buscar una segunda mano cuesta más: con una sola a la vista, se busca cada 3 imágenes
          const both = m.two && duo && (pair > 0 || n++ % 3 === 0), go = d => d.detectForVideo(m.img, m.t); let r = go(both ? duo : lm);
          if (both && !r.landmarks.length) r = go(lm); const asp = m.img.width / m.img.height; m.img.close(); // si el de dos manos la perdió, mira el otro
          const two = r.landmarks.length > 1 && apart(r.landmarks[0], r.landmarks[1], asp); if (both) pair = two ? 3 : pair - 1;
          postMessage({ t: m.t, p: r.landmarks, w: r.worldLandmarks, both, two });
        }
      } catch (e) { m.img?.close?.(); postMessage({ err: String(e), t: m.t }); }
    };
  }

  const ask = (w, msg) => new Promise((ok, no) => { w.onerror = e => no(new Error(e.message)); w.onmessage = ({ data }) => data.ready ? ok() : data.err ? no(new Error(data.err)) : 0; w.postMessage(msg); });
  async function load(progress) {
    if (det) return;
    let got = 0;
    const get = async (f, type) => {
      const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status);
      const parts = [], rd = r.body.getReader();
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(.99, got / SIZE)); }
      return new Blob(parts, { type });
    };
    const js = 'text/javascript', url = b => URL.createObjectURL(b);
    const [lib, loader, wasm, model] = await Promise.all([get('vision.js', js), get('vision_wasm_internal.js', js), get('vision_wasm_internal.wasm', 'application/wasm'), get('hand_landmarker.task', '')]);
    const w = new Worker(url(new Blob([`(${work})(${apart})`], { type: js }))), buf = new Uint8Array(await model.arrayBuffer());
    await ask(w, { init: 1, lib: url(lib), loader: url(loader), wasm: url(wasm), model: buf }); det = w;
  }

  // two: jugar con una mano y usar la segunda como escudo. right: la mano que pelea está a la derecha
  async function start(el, progress, two, right) {
    video = el; side = right ? 1 : -1;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('sin cámara'), { name: 'NotFoundError' });
    if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    try { video.srcObject = stream; await video.play(); await load(progress); if (two) await ask(det, { duo: 1 }); det.onmessage = ({ data }) => { busy = false; if (s.on && !data.err) got1(data); }; } catch (e) { stop(); throw e; }
    Object.assign(s, { on: true, duo: !!two, seen: false, fist: false, two: false, x: 0, z: 0 }); stick = null; busy = false;
  }
  function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; if (video) video.srcObject = null; Object.assign(s, { on: false, seen: false, fist: false, two: false, x: 0, z: 0 }); }

  // Cuánto se estiran los dedos: ~0.9 en puño, ~1.8 con la mano abierta
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const openness = w => [[8, 5], [12, 9], [16, 13], [20, 17]].reduce((n, [tip, mcp]) => n + D(w[tip], w[0]) / D(w[mcp], w[0]), 0) / 4;

  const mid = q => { const c = k => (q[0][k] + q[5][k] + q[9][k] + q[17][k]) / 4; return { x: 1 - c('x'), y: c('y') }; }; // centro de la palma, en espejo
  function got1({ p: all, w: worlds, t, both, two }) {
    if (!all.length) { if (++miss > 2 && t - gone > 300) { s.seen = s.two = false; duos = 0; s.x = s.z = 0; stick = null; } return; }
    // La que pelea es la que ya seguíamos; al empezar, la de tu lado
    let k = 0; if (all.length > 1) { const [a, b] = all.map(mid); k = s.seen ? (Math.hypot(a.x - s.tx, a.y - s.ty) <= Math.hypot(b.x - s.tx, b.y - s.ty) ? 0 : 1) : ((a.x - b.x) * side > 0 ? 0 : 1); }
    // El escudo pide verlas dos veces seguidas, para que una lectura equivocada no lo abra
    if (two) { solo = 0; if (++duos >= 2) s.two = true; } else { duos = 0; if (both && ++solo >= 2) s.two = false; }
    const p = all[k], o = s.open = openness(worlds[k]), c = mid(p), was = s.fist; gone = t; miss = 0;
    if (!s.seen) { grip = makeGrip(o < 1.2); stick = null; } s.fist = grip(o); s.tx = c.x; s.ty = c.y;

    // El centro es donde estaba la mano al empezar o al volver de la pausa (`center`)
    const asp = video.videoWidth / video.videoHeight || 1.33, x = c.x * asp, y = c.y, palm = Math.hypot((p[0].x - p[9].x) * asp, p[0].y - p[9].y) + Math.hypot((p[5].x - p[17].x) * asp, p[5].y - p[17].y);
    size = stick ? size + (palm - size) * .06 : palm; stick ||= makeStick();
    if (s.seen && s.fist !== was) still = t + 130;
    s.seen = true; const d = stick(x, y, Math.max(.12, size) * REACH, s.center, t < still, s.fist, t < still + 600); // mientras agarras y lanzas, el centro es más firme
    s.x = d.x; s.z = d.z;
  }

  // Cada cuadro del juego: manda la imagen nueva si el hilo está libre y suaviza el punto
  function poll(now, dt) {
    if (!s.on) return s;
    if (s.tx !== undefined) { const k = 1 - Math.exp(-22 * dt); s.px += (s.tx - s.px) * k; s.py += (s.ty - s.py) * k; }
    if (!busy && video.readyState >= 2 && video.currentTime !== lastT) {
      lastT = video.currentTime; busy = true;
      const h = 256, w = Math.round(h * video.videoWidth / video.videoHeight);
      createImageBitmap(video, { resizeWidth: w, resizeHeight: h }).then(img => det.postMessage({ img, t: now, two: s.duo }, [img])).catch(() => { busy = false; });
    }
    return s;
  }
  return { start, stop, poll, state: s };
})();
if (typeof module !== 'undefined') module.exports = { makeGrip, makeStick, apart };
