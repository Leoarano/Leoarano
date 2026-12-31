// Control con la mano. El video se analiza en el propio aparato y no se envía a nadie.
// Puño = `fist`; cada golpe rápido con el puño suma uno a `swings`.
// El análisis va en un hilo aparte, para que el juego no se frene.
const Hand = (() => {
  const s = { on: false, seen: false, fist: false, px: .5, py: .5, swings: 0, closedAt: -1e9 };
  let det, video, stream, busy = false, lastT = -1, gone = 0, votes = 0, prev = null, lastSwing = 0;
  const DIR = 'lib/mano/', SIZE = 17590000; // bytes que se bajan, para mostrar el avance

  // Se ejecuta en el hilo aparte. Recibe todo ya descargado, no usa la red
  function work() {
    let lm;
    onmessage = async ({ data: m }) => {
      try {
        if (m.init) {
          self.exports = {}; self.module = { exports: self.exports }; importScripts(m.lib);
          const V = self.module.exports.HandLandmarker ? self.module.exports : self.exports;
          const make = delegate => V.HandLandmarker.createFromOptions({ wasmLoaderPath: m.loader, wasmBinaryPath: m.wasm }, { baseOptions: { modelAssetBuffer: m.model.slice(), delegate }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5 });
          try { lm = await make('GPU'); } catch { lm = await make('CPU'); }
          postMessage({ ready: 1 });
        } else {
          const r = lm.detectForVideo(m.img, m.t); m.img.close();
          postMessage({ t: m.t, p: r.landmarks[0], w: r.worldLandmarks[0] });
        }
      } catch (e) { m.img?.close?.(); postMessage({ err: String(e), t: m.t }); }
    };
  }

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
    await new Promise((ok, no) => { w.onerror = e => no(new Error(e.message)); w.onmessage = ({ data }) => data.ready ? ok() : no(new Error(data.err)); w.postMessage({ init: 1, lib: url(lib), loader: url(loader), wasm: url(wasm), model: buf }); });
    w.onmessage = ({ data }) => { busy = false; if (s.on && !data.err) got1(data); }; det = w;
  }

  async function start(el, progress) {
    video = el;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('sin cámara'), { name: 'NotFoundError' });
    if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    try { video.srcObject = stream; await video.play(); await load(progress); } catch (e) { stop(); throw e; }
    Object.assign(s, { on: true, seen: false, fist: false }); prev = null; votes = 0; busy = false;
  }
  function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; if (video) video.srcObject = null; Object.assign(s, { on: false, seen: false, fist: false }); }

  // Cuánto se estiran los dedos: ~0.9 en puño, ~1.8 con la mano abierta
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const openness = w => [[8, 5], [12, 9], [16, 13], [20, 17]].reduce((n, [tip, mcp]) => n + D(w[tip], w[0]) / D(w[mcp], w[0]), 0) / 4;

  function got1({ p, w, t }) {
    if (!p) { if (t - gone > 300) { s.seen = false; prev = null; } return; }
    gone = t; const o = s.open = openness(w), was = s.fist;
    // Si se ve claro cambia al instante; si es dudoso espera otra lectura
    const want = o < 1.3 ? true : o > 1.5 ? false : s.fist, clear = o < 1.05 || o > 1.62;
    if (!s.seen || clear) { s.fist = want; votes = 0; } else if (want !== s.fist) { if (++votes >= 2) { s.fist = want; votes = 0; } } else votes = 0;
    s.seen = true; if (s.fist && !was) s.closedAt = t;
    // Centro de la palma, en espejo y sin deformar
    const asp = video.videoWidth / video.videoHeight || 1.33, c = k => (p[0][k] + p[5][k] + p[9][k] + p[17][k]) / 4;
    const x = (1 - c('x')) * asp, y = c('y'), palm = Math.hypot((p[0].x - p[9].x) * asp, p[0].y - p[9].y, (p[5].x - p[17].x) * asp, p[5].y - p[17].y);
    s.tx = 1 - c('x'); s.ty = y;
    if (prev && t > prev.t) { // golpe: el puño recorre rápido el ancho de una palma, o crece al acercarse
      const dt = Math.min(.25, (t - prev.t) / 1000), v = s.speed = Math.hypot(x - prev.x, y - prev.y, (palm - prev.palm) * 1.5) / palm / dt;
      if (s.fist && was && v > 2.4 && t - s.closedAt > 120 && t - lastSwing > 330) { s.swings++; lastSwing = t; }
    }
    prev = { x, y, palm, t };
  }

  // Cada cuadro del juego: manda la imagen nueva si el hilo está libre y suaviza el punto
  function poll(now, dt) {
    if (!s.on) return s;
    if (s.tx !== undefined) { const k = 1 - Math.exp(-22 * dt); s.px += (s.tx - s.px) * k; s.py += (s.ty - s.py) * k; }
    if (!busy && video.readyState >= 2 && video.currentTime !== lastT) {
      lastT = video.currentTime; busy = true;
      const h = 288, w = Math.round(h * video.videoWidth / video.videoHeight);
      createImageBitmap(video, { resizeWidth: w, resizeHeight: h }).then(img => det.postMessage({ img, t: now }, [img])).catch(() => { busy = false; });
    }
    return s;
  }
  return { start, stop, poll, state: s };
})();
