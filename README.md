# Al-Muzn: ASIA 328 Final Project

A website for our mosque design, inspired by women architects. Built with Vite + Three.js.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Updating the 3D model

1. In SketchUp: File → Export → 3D Model → **OBJ**. Options: Swap YZ on, units **m**,
   triangulate on, two-sided faces on, **edges off**, texture maps on.
2. Unzip the export somewhere (keep the `.obj`, `.mtl` and texture folder together).
3. Convert it:

   ```bash
   npm run convert-model -- "path/to/model.obj" public/models/mosque.glb
   ```

## Design choices in the 3D tour

Edit `src/features.js`: the title, text, which model parts light up, and the camera view
for each choice. Part names come straight from the SketchUp model (e.g. `CH_Mihrab_Frame`).

## Where to edit content

All other text is in `index.html`.
Images go in `public/images/` and are referenced as `/images/name.jpg`.

## Hosting

The site deploys to GitHub Pages automatically on every push to `main`
(see `.github/workflows/deploy.yml`) and is served at https://masjidalmuzn.com.
