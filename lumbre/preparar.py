"""Prepara la carpeta python/ que usa la página. Solo hace falta una vez.

Descarga Pyodide (Python compilado para el navegador) del registro de npm y guarda
como texto los módulos de la biblioteca estándar que necesita el motor.
"""
import io
import json
import pathlib
import tarfile
import urllib.request
import zipfile

VERSION = "0.29.5"
MODULOS = """
_colorize _compression _opcode_metadata _pyodide/__init__ _pyodide/_base _pyodide/_core_docs
_pyodide/_future_helper _pyodide/_importhook _pyodide/docs_argspec _pyodide/docstring _pyodide/jsbind
_weakrefset ast asyncio/__init__ asyncio/base_events asyncio/base_futures asyncio/base_subprocess
asyncio/base_tasks asyncio/constants asyncio/coroutines asyncio/events asyncio/exceptions
asyncio/format_helpers asyncio/futures asyncio/locks asyncio/log asyncio/mixins asyncio/protocols
asyncio/queues asyncio/runners asyncio/selector_events asyncio/sslproto asyncio/staggered asyncio/streams
asyncio/subprocess asyncio/taskgroups asyncio/tasks asyncio/threads asyncio/timeouts asyncio/transports
asyncio/trsock asyncio/unix_events bisect bz2 collections/__init__ concurrent/__init__
concurrent/futures/__init__ concurrent/futures/_base contextlib contextvars copy copyreg dis
encodings/__init__ encodings/aliases encodings/ascii encodings/cp1252 encodings/cp437 encodings/latin_1
encodings/utf_16 encodings/utf_16_be encodings/utf_16_le encodings/utf_8 enum fnmatch functools glob hashlib
heapq importlib/__init__ importlib/_abc importlib/_bootstrap importlib/_bootstrap_external importlib/abc
importlib/resources/__init__ importlib/resources/_common importlib/resources/_functional
importlib/resources/abc inspect json/__init__ json/decoder json/encoder json/scanner keyword linecache
logging/__init__ opcode operator pathlib/__init__ pathlib/_abc pathlib/_local pyodide/__init__
pyodide/_package_loader pyodide/_state pyodide/code pyodide/common pyodide/ffi/__init__ pyodide/webloop random
re/__init__ re/_casefix re/_compiler re/_constants re/_parser reprlib selectors shutil signal socket string
struct subprocess tempfile textwrap threading token tokenize traceback types typing warnings weakref
zipfile/__init__ zipfile/_path/__init__ zipfile/_path/glob
""".split()

destino = pathlib.Path(__file__).resolve().parent / "python"
destino.mkdir(exist_ok=True)
url = f"https://registry.npmjs.org/pyodide/-/pyodide-{VERSION}.tgz"
with urllib.request.urlopen(url) as r:
    paquete = tarfile.open(fileobj=io.BytesIO(r.read()))


def leer(nombre):
    return paquete.extractfile(f"package/{nombre}").read()


for nombre in ("pyodide.js", "pyodide.asm.js", "pyodide.asm.wasm", "pyodide-lock.json"):
    (destino / nombre).write_bytes(leer(nombre))
with zipfile.ZipFile(io.BytesIO(leer("python_stdlib.zip"))) as z:
    biblioteca = {f"{m}.py": z.read(f"{m}.py").decode("utf-8") for m in MODULOS}
(destino / "biblioteca.json").write_text(json.dumps(biblioteca, ensure_ascii=False, indent=0), encoding="utf-8")
print(f"Pyodide {VERSION} listo en {destino}")
