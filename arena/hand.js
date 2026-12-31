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

const Hand = (() => {
  const s = { on: false, seen: false, fist: false, px: .5, py: .5 };
  let det, video, stream, busy = false, lastT = -1, gone = 0, grip;
  const DIR = 'lib/mano/', SIZE = 17590000; // bytes que se bajan, para mostrar el avance

  // Se ejecuta en el hilo aparte. Recibe todo ya descargado, no usa la red
  function work() {
    let lm;
    onmessage = async ({ data: m }) => {
      try {
        if (m.init) {
          self.exports = {}; self.module = { exports: self.exports }; importScripts(m.lib);
          const V = self.module.exports.HandLandmarker ? self.module.exports : self.exports;
          const make = delegate => V.HandLandmarker.createFromOptions({ wasmLoaderPath: m.loader, wasmBinaryPath: m.wasm }, { baseOptions: { modelAssetBuffer: m.model.slice(), delegate }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .4 });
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
    Object.assign(s, { on: true, seen: false, fist: false }); busy = false;
  }
  function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; if (video) video.srcObject = null; Object.assign(s, { on: false, seen: false, fist: false }); }

  // Cuánto se estiran los dedos: ~0.9 en puño, ~1.8 con la mano abierta
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const openness = w => [[8, 5], [12, 9], [16, 13], [20, 17]].reduce((n, [tip, mcp]) => n + D(w[tip], w[0]) / D(w[mcp], w[0]), 0) / 4;

  function got1({ p, w, t }) {
    if (!p) { if (t - gone > 300) s.seen = false; return; }
    gone = t; const o = s.open = openness(w);
    if (!s.seen) grip = makeGrip(o < 1.2); s.fist = grip(o);
    s.seen = true;
    // Centro de la palma, en espejo
    const c = k => (p[0][k] + p[5][k] + p[9][k] + p[17][k]) / 4; s.tx = 1 - c('x'); s.ty = c('y');
  }

  // Cada cuadro del juego: manda la imagen nueva si el hilo está libre y suaviza el punto
  function poll(now, dt) {
    if (!s.on) return s;
    if (s.tx !== undefined) { const k = 1 - Math.exp(-22 * dt); s.px += (s.tx - s.px) * k; s.py += (s.ty - s.py) * k; }
    if (!busy && video.readyState >= 2 && video.currentTime !== lastT) {
      lastT = video.currentTime; busy = true;
      const h = 256, w = Math.round(h * video.videoWidth / video.videoHeight);
      createImageBitmap(video, { resizeWidth: w, resizeHeight: h }).then(img => det.postMessage({ img, t: now }, [img])).catch(() => { busy = false; });
    }
    return s;
  }
  return { start, stop, poll, state: s };
})();
if (typeof module !== 'undefined') module.exports = makeGrip;
