#!/bin/sh
# Baja MediaPipe Hand Landmarker (Google, Apache 2.0): unos 17 MB que no se guardan en git.
set -e
cd "$(dirname "$0")"; mkdir -p mano; tmp=$(mktemp -d)
curl -sSfL https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.14.tgz | tar xz -C "$tmp"
cp "$tmp/package/vision_bundle.cjs" mano/vision.js
cp "$tmp/package/wasm/vision_wasm_internal.js" "$tmp/package/wasm/vision_wasm_internal.wasm" mano/
curl -sSfL -o mano/hand_landmarker.task https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
rm -r "$tmp"; ls -l mano
