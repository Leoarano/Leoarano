// Ejecuta motor.py con Pyodide (Python compilado para el navegador) en segundo plano,
// para que la página no se congele. Los archivos nunca salen del dispositivo.
const BLOQUE = 256 * 1024;
const PESO = 11_200_000; // bytes aproximados que carga Python la primera vez
let py, motor, filas = [], cancelar = false;

const original = self.fetch.bind(self);
let recibidos = 0;
async function conAvance(...a) {
  const r = await original(...a);
  if (!r.ok || !r.body) return r;
  const cuenta = new TransformStream({
    transform(trozo, c) {
      recibidos += trozo.byteLength;
      postMessage({ t: 'carga', p: Math.min(0.99, recibidos / PESO) });
      c.enqueue(trozo);
    }
  });
  return new Response(r.body.pipeThrough(cuenta), { status: r.status, headers: r.headers });
}
// Pyodide pide su biblioteca estándar como .zip. Aquí se publica como texto
// (biblioteca.json) y se empaqueta en memoria, sin comprimir.
self.fetch = async (url, op) => {
  if (!String(url?.url || url).endsWith('python_stdlib.zip')) return conAvance(url, op);
  const r = await conAvance('python/biblioteca.json');
  if (!r.ok) throw new Error('No se pudo leer la biblioteca de Python');
  return new Response(empaquetar(await r.json()));
};

const TABLA = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(b) {
  let c = -1;
  for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}
function empaquetar(archivos) {
  const cod = new TextEncoder(), cuerpo = [], indice = [], FECHA = 0x5A210000; // 2025-01-01
  let pos = 0, tamIndice = 0;
  for (const [ruta, texto] of Object.entries(archivos)) {
    const nombre = cod.encode(ruta), datos = cod.encode(texto), crc = crc32(datos);
    const comun = v => { // campos que comparten la cabecera local y la del índice
      v.setUint16(0, 20, true); v.setUint32(6, FECHA, true); v.setUint32(10, crc, true);
      v.setUint32(14, datos.length, true); v.setUint32(18, datos.length, true); v.setUint16(22, nombre.length, true);
    };
    const local = new Uint8Array(30), central = new Uint8Array(46);
    new DataView(local.buffer).setUint32(0, 0x04034b50, true);
    comun(new DataView(local.buffer, 4));
    const vc = new DataView(central.buffer);
    vc.setUint32(0, 0x02014b50, true); vc.setUint16(4, 20, true); vc.setUint32(42, pos, true);
    comun(new DataView(central.buffer, 6));
    cuerpo.push(local, nombre, datos); indice.push(central, nombre);
    pos += 30 + nombre.length + datos.length; tamIndice += 46 + nombre.length;
  }
  const fin = new DataView(new ArrayBuffer(22)), n = indice.length / 2;
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, n, true); fin.setUint16(10, n, true);
  fin.setUint32(12, tamIndice, true); fin.setUint32(16, pos, true);
  return new Blob([...cuerpo, ...indice, fin]);
}

const listo = (async () => {
  importScripts('python/pyodide.js');
  py = await loadPyodide({ indexURL: new URL('python/', location.href).href });
  // Publicado en Claude, el motor se llama motor.txt: allí no se sirven archivos .py
  let r = await original('motor.py').catch(() => null);
  if (!r?.ok) r = await original('motor.txt');
  if (!r.ok) throw new Error('No se pudo leer motor.py');
  py.FS.writeFile('motor.py', await r.text());
  motor = py.pyimport('motor');
  postMessage({ t: 'listo' });
})();
listo.catch(e => postMessage({ t: 'fallo', m: String(e?.message || e) }));

const aPython = lista => py.toPy(lista);
const aJS = p => { const v = p.toJs({ dict_converter: Object.fromEntries }); p.destroy(); return v; };

function sinRepetir() {
  const p = aPython(filas), q = motor.quitar_duplicados(p);
  p.destroy();
  return aJS(q);
}

async function generar({ archivos, cantidad, unicas }) {
  cancelar = false;
  const total = archivos.reduce((s, a) => s + a.size, 0) || 1, inicio = performance.now();
  let hechos = 0, aviso = 0;
  const g = motor.Generador(cantidad, unicas);
  try {
    for (const a of archivos) {
      g.abrir(a.name);
      for (let i = 0; i < a.size; i += BLOQUE) {
        const datos = py.toPy(new Uint8Array(await a.slice(i, i + BLOQUE).arrayBuffer()));
        g.alimentar(datos);
        datos.destroy();
        hechos += Math.min(BLOQUE, a.size - i);
        if (performance.now() - aviso > 120) {
          aviso = performance.now();
          postMessage({ t: 'avance', p: hechos / total, encontradas: g.encontradas });
          await new Promise(r => setTimeout(r)); // deja entrar «cancelar»
        }
        if (cancelar) return postMessage({ t: 'cancelado' });
      }
      const fin = py.toPy(new Uint8Array(0));
      g.alimentar(fin, true);
      fin.destroy();
    }
    const r = aJS(g.resultado());
    filas = r.filas;
    postMessage({ t: 'hecho', ...r, repetidas: unicas ? 0 : filas.length - sinRepetir().length,
      segundos: (performance.now() - inicio) / 1000 });
  } finally { g.destroy(); }
}

onmessage = async ({ data: d }) => {
  if (d.t === 'cancelar') { cancelar = true; return; }
  try {
    await listo;
  } catch { return; } // ya se avisó
  try {
    if (d.t === 'generar') await generar(d);
    if (d.t === 'limpiar') { filas = sinRepetir(); postMessage({ t: 'limpio', filas }); }
    if (d.t === 'exportar') {
      const p = aPython(d.tipo ? filas.filter(f => f.tipo === d.tipo) : filas);
      const texto = d.formato === 'jsonl' ? motor.a_jsonl(p) : motor.a_txt(p);
      p.destroy();
      postMessage({ t: 'texto', id: d.id, texto });
    }
  } catch (e) {
    postMessage({ t: 'error', id: d.id, m: String(e?.message || e).trim().split('\n').pop() });
  }
};
