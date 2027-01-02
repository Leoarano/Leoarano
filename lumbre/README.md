# Lumbre Data Generator

Página que convierte archivos TXT en español en preguntas y respuestas con reglas lingüísticas y plantillas en Python. No usa inteligencia artificial ni APIs, y los textos se procesan en el propio navegador.

- `motor.py`: análisis y plantillas (solo biblioteca estándar). Los tipos de pregunta están en `TIPOS`.
- `trabajador.js`: ejecuta `motor.py` con Pyodide en segundo plano.
- `index.html`: interfaz.
- `preparar.py`: descarga Pyodide en `python/` (unos 12 MB, fuera de git).

## Usarlo en local

```sh
python3 preparar.py            # una sola vez
python3 -m http.server 8000    # abrir http://localhost:8000
```

O sin interfaz:

```sh
python3 motor.py libro.txt -n 500 -o preguntas.jsonl
```

## Publicarlo en Claude

Se publican `index.html`, `trabajador.js`, `ejemplo.txt`, la carpeta `python/` y `motor.py` con el nombre `motor.txt`, con la capacidad `downloads` activada.

## Formato JSONL

Una pregunta por línea: `pregunta`, `respuesta`, `tipo`, `contexto` (la oración de origen) y `archivo`.
