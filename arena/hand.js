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

// Joystick en el aire. Las distancias se miden en `reach` (unos 5 cm). El centro nunca se corre
// mientras caminas; solo se acomoda despacio cuando la mano descansa quieta.
function makeStick() {
  let bx, by, fx, fy, lt = 0, on = false, peak = 0, stopped = -1e9, idle = 0, out = { x: 0, z: 0 };
  const halt = t => { on = false; stopped = t; idle = 0; return out = { x: 0, z: 0 }; };
  return (x, y, reach, t, center, freeze) => {
    const dt = Math.min(.2, Math.max(.01, (t - lt) / 1000)); lt = t;
    if (center || bx === undefined) { bx = fx = x; by = fy = y; return halt(-1e9); }
    if (freeze) return out; // apretar o abrir deforma la palma un instante: se conserva el rumbo
    // Filtro: quita el temblor con la mano quieta y casi no retrasa los movimientos rápidos
    const v = Math.hypot(x - fx, y - fy) / dt / reach, k = 1 - Math.exp(-dt * (9 + 6 * v)); fx += (x - fx) * k; fy += (y - fy) * k;
    const dx = fx - bx, dy = fy - by, m = Math.hypot(dx, dy) / reach;
    if (!on) {
      if (m > (t - stopped < 300 ? .75 : .42)) { on = true; peak = m; idle = 0; }
      else { if (v < 1.2) { const q = 1 - Math.exp(-1.5 * dt); bx += dx * q; by += dy * q; } return out; }
    }
    peak = Math.max(peak, Math.min(1.3, m)); idle = m < .65 && v < 1.2 ? idle + dt : 0;
    // Se detiene al llegar al centro, al volver hacia él, o si la mano descansa cerca
    if (m < .28 || m < peak * .45 || idle > .9) {
      const q = idle > .9 ? 1 : Math.max(0, 1 - .28 / m); bx += dx * q; by += dy * q; return halt(t);
    }
    const p = (.5 + .5 * Math.min(1, Math.max(0, m - .42) / .5)) / (m * reach); return out = { x: dx * p, z: dy * p };
  };
}

const Hand = (() => {
  const s = { on: false, seen: false, fist: false, two: false, x: 0, z: 0, px: .5, py: .5, sens: 3 };
  const REACH = [0, .48, .39, .32, .25, .19]; // recorrido de la mano, en palmas, para cada sensibilidad
  let det, video, stream, busy = false, lastT = -1, gone = 0, grip, side = 1, stick = null, goal = { x: 0, z: 0 }, gap = 33, size = 0, still = 0, solo = 0, miss = 0;
  const DIR = 'lib/mano/', SIZE = 17590000; // bytes que se bajan, para mostrar el avance

  // Se ejecuta en el hilo aparte. Recibe todo ya descargado, no usa la red
  function work() {
    let lm, duo, n = 0, pair = 0, hunt = 0, make, kind = 'CPU', eye, old, at = null;
    // Algo se mueve lejos de la mano que ya seguimos: puede ser la otra. Mirar esto casi no cuesta
    const moved = img => {
      eye ||= new OffscreenCanvas(32, 24).getContext('2d', { willReadFrequently: true }); eye.drawImage(img, 0, 0, 32, 24);
      const d = eye.getImageData(0, 0, 32, 24).data, now = new Uint8Array(768); let c = 0;
      for (let i = 0; i < 768; i++) { now[i] = d[i * 4 + 1]; if (old && at && Math.abs(now[i] - old[i]) > 22 && Math.abs((i % 32 + .5) / 32 - at.x) > .24) c++; }
      old = now; return c > 7;
    };
    onmessage = async ({ data: m }) => {
      try {
        if (m.init) {
          self.exports = {}; self.module = { exports: self.exports }; importScripts(m.lib);
          const V = self.module.exports.HandLandmarker ? self.module.exports : self.exports;
          make = (delegate, numHands) => V.HandLandmarker.createFromOptions({ wasmLoaderPath: m.loader, wasmBinaryPath: m.wasm }, { baseOptions: { modelAssetBuffer: m.model.slice(), delegate }, runningMode: 'VIDEO', numHands, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .4 });
          // El procesador no le quita tiempo a los gráficos; la GPU solo se usa si es mucho más rápida
          const blank = new OffscreenCanvas(256, 192); blank.getContext('2d').fillRect(0, 0, 256, 192); let clock = 1;
          const time = d => { const a = []; for (let i = 0; i < 6; i++) { const t = performance.now(); d.detectForVideo(blank, clock++); a.push(performance.now() - t); } return a.slice(2).sort((x, y) => x - y)[1]; };
          try { lm = await make('CPU', 1); } catch { lm = await make(kind = 'GPU', 1); }
          if (kind === 'CPU') { const c = time(lm); if (c > 38) try { const g = await make('GPU', 1); if (time(g) < c * .5) { lm.close(); lm = g; kind = 'GPU'; } else g.close(); } catch {} }
          postMessage({ ready: 1 });
        } else if (m.duo) { duo ||= await make(kind, 2); postMessage({ ready: 1 }); }
        else {
          // Buscar una segunda mano cuesta más: se busca si algo se mueve al otro lado, o cada 12 imágenes
          if (m.two && pair <= 0 && moved(m.img)) hunt = 8;
          const both = m.two && duo && (pair > 0 || (hunt-- > 0 && hunt % 2 === 1) || ++n % 12 === 0), go = d => d.detectForVideo(m.img, m.t); let r = go(both ? duo : lm);
          if (both && !r.landmarks.length) r = go(lm); m.img.close(); // si el de dos manos la perdió, mira el otro
          if (both) pair = r.landmarks.length > 1 ? 3 : pair - 1;
          at = r.landmarks[0]?.[9] || null;
          postMessage({ t: m.t, p: r.landmarks, w: r.worldLandmarks, both });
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
    const w = new Worker(url(new Blob([`(${work})()`], { type: js }))), buf = new Uint8Array(await model.arrayBuffer());
    await ask(w, { init: 1, lib: url(lib), loader: url(loader), wasm: url(wasm), model: buf }); det = w;
  }

  // two: jugar con una mano y usar la segunda como escudo. right: la mano que pelea está a la derecha
  async function start(el, progress, two, right) {
    video = el; side = right ? 1 : -1;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('sin cámara'), { name: 'NotFoundError' });
    if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    try { video.srcObject = stream; await video.play(); await load(progress); if (two) await ask(det, { duo: 1 }); det.onmessage = ({ data }) => { busy = false; if (s.on && !data.err) got1(data); }; } catch (e) { stop(); throw e; }
    Object.assign(s, { on: true, duo: !!two, seen: false, fist: false, two: false, x: 0, z: 0 }); stick = null; goal = { x: 0, z: 0 }; busy = false;
  }
  function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; if (video) video.srcObject = null; Object.assign(s, { on: false, seen: false, fist: false, two: false, x: 0, z: 0 }); }

  // Cuánto se estiran los dedos: ~0.9 en puño, ~1.8 con la mano abierta
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const openness = w => [[8, 5], [12, 9], [16, 13], [20, 17]].reduce((n, [tip, mcp]) => n + D(w[tip], w[0]) / D(w[mcp], w[0]), 0) / 4;

  const mid = q => { const c = k => (q[0][k] + q[5][k] + q[9][k] + q[17][k]) / 4; return { x: 1 - c('x'), y: c('y') }; }; // centro de la palma, en espejo
  function got1({ p: all, w: worlds, t, both }) {
    if (!all.length) { if (++miss > 2 && t - gone > 300) { s.seen = s.two = false; stick = null; goal = { x: 0, z: 0 }; } return; }
    // La que pelea es la que ya seguíamos; al empezar, la de tu lado
    let k = 0; if (all.length > 1) { const [a, b] = all.map(mid); k = s.seen ? (Math.hypot(a.x - s.tx, a.y - s.ty) <= Math.hypot(b.x - s.tx, b.y - s.ty) ? 0 : 1) : ((a.x - b.x) * side > 0 ? 0 : 1); }
    if (all.length > 1) { s.two = true; solo = 0; } else if (both && ++solo >= 2) s.two = false;
    const p = all[k], o = s.open = openness(worlds[k]), c = mid(p), was = s.fist; gap += (Math.min(200, t - gone) - gap) * .2; gone = t; miss = 0;
    if (!s.seen) { grip = makeGrip(o < 1.2); stick = null; } s.fist = grip(o); s.tx = c.x; s.ty = c.y;

    // El centro es donde estaba la mano al empezar o al volver de la pausa (`center`)
    const asp = video.videoWidth / video.videoHeight || 1.33, x = c.x * asp, y = c.y, palm = Math.hypot((p[0].x - p[9].x) * asp, p[0].y - p[9].y) + Math.hypot((p[5].x - p[17].x) * asp, p[5].y - p[17].y);
    size = stick ? size + (palm - size) * .06 : palm; stick ||= makeStick();
    if (s.seen && s.fist !== was) still = t + 130;
    s.seen = true; goal = stick(x, y, Math.max(.12, size) * REACH[s.sens], t, s.center, t < still);
  }

  // Cada cuadro del juego: manda la imagen nueva si el hilo está libre y suaviza entre lecturas
  function poll(now, dt) {
    if (!s.on) return s;
    if (s.tx !== undefined) { const k = 1 - Math.exp(-22 * dt); s.px += (s.tx - s.px) * k; s.py += (s.ty - s.py) * k; }
    // La cámara da menos lecturas que cuadros tiene el juego: aquí se rellenan. Sin lectura reciente, te detienes
    const g = s.seen && now - gone < Math.max(260, gap * 4) ? goal : { x: 0, z: 0 }, q = 1 - Math.exp(-(g.x || g.z ? 20 : 32) * dt);
    s.x += (g.x - s.x) * q; s.z += (g.z - s.z) * q; if (!g.x && !g.z && Math.hypot(s.x, s.z) < .06) s.x = s.z = 0;
    if (!busy && video.readyState >= 2 && video.currentTime !== lastT) {
      lastT = video.currentTime; busy = true;
      const h = 256, w = Math.round(h * video.videoWidth / video.videoHeight);
      createImageBitmap(video, { resizeWidth: w, resizeHeight: h }).then(img => det.postMessage({ img, t: now, two: s.duo }, [img])).catch(() => { busy = false; });
    }
    return s;
  }
  return { start, stop, poll, state: s };
})();
if (typeof module !== 'undefined') module.exports = { makeGrip, makeStick };
