# Coliseo de trastos

Pelea 3D horizontal en un coliseo romano: objetos que se atraen y se lanzan, y escudo para cubrirse, contra 8 bots durante 2 minutos. Se juega solo con las manos frente a la cámara, con el celular apoyado. Tres dificultades, modo diestro y zurdo.

- `sim.js`: reglas, sin gráficos (base para el multijugador). Prueba: `node arena/sim.test.js`
- `models.js`, `game.js`: gráficos, controles y pantallas
- `hand.js`: control con la mano (MediaPipe). Antes: `sh arena/lib/descargar-mano.sh`
- Probar en el navegador: `python3 -m http.server -d arena` y abrir `http://localhost:8000`
- APK de Android: `sh android/build.sh`
- `modelos/`: personajes y objetos de KayKit, por Kay Lousberg (CC0), reducidos con `lib/preparar-modelos.mjs`
- `lib/three.min.js`: three 0.158, armado con esbuild desde `lib/three-entrada.js`
