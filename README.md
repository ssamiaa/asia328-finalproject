# ASIA 328 Final Project: Mosque Architecture

A website for our mosque design, inspired by women architects. Built with Vite + Three.js.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Adding the 3D model

1. Export the model as **glTF Binary (`.glb`)**.
   - Blender: File → Export → glTF 2.0 → format "glTF Binary"
   - SketchUp / Rhino: export to `.glb` (or `.fbx`/`.obj`, then convert in Blender)
   - Model in **meters** if possible. The viewer guesses mm/cm, but meters is safest.
   - Keep it under ~30 MB so it loads quickly.
2. Save it as `public/models/mosque.glb`.
3. Reload the page. The placeholder is replaced automatically.

The entrance should face **+Z** (toward the default camera). Walk mode starts in front of it.

## Hotspot labels

Edit `src/hotspots.js`. To find a coordinate, hold **Alt/Option** and click the model.
The position is printed in the browser console (right-click → Inspect → Console).

## Where to edit content

All text is in `index.html`. Look for `TODO` comments.
Images go in `public/images/` and are referenced as `/images/name.jpg`.
