# Coliseo de trastos

Pelea 3D en vertical: agarra objetos y lánzaselos a 3 bots durante 2 minutos.

- `sim.js`: reglas, sin gráficos (base para el multijugador). Prueba: `node arena/sim.test.js`
- `models.js`, `game.js`: gráficos, controles y pantallas
- `hand.js`: control con la mano (MediaPipe). Antes: `sh arena/lib/descargar-mano.sh`
- Probar en el navegador: `python3 -m http.server -d arena` y abrir `http://localhost:8000`
- APK de Android: `sh android/build.sh`
