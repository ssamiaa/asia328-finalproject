import * as THREE from "three";

/**
 * A simple procedural mosque so the viewer has something to show
 * until the real model (public/models/mosque.glb) is ready.
 * Units are meters. The qibla wall faces -Z, the entrance faces +Z.
 */
export function buildPlaceholderMosque() {
  const g = new THREE.Group();
  g.name = "PlaceholderMosque";

  const stone = new THREE.MeshStandardMaterial({ color: 0xe8dcc6, roughness: 0.85 });
  const brick = new THREE.MeshStandardMaterial({ color: 0xc27a52, roughness: 0.9 });
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0xd9c7a3,
    roughness: 0.55,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a14a, roughness: 0.3, metalness: 0.9 });
  const carpet = new THREE.MeshStandardMaterial({ color: 0x7a2e2a, roughness: 1 });
  const water = new THREE.MeshStandardMaterial({ color: 0x3f7f8c, roughness: 0.1, metalness: 0.3 });

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    g.add(m);
    return m;
  };

  // ---- Prayer hall (30 x 30 x 8) ----
  const S = 30, H = 8, T = 0.6, half = S / 2;
  box(S, 0.3, S, stone, 0, 0, 0); // plinth/floor
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(S - 2, S - 2), carpet);
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.31;
  g.add(rug);

  box(S, H, T, brick, 0, 0, -half); // qibla wall (back)
  box(T, H, S, brick, -half, 0, 0); // left
  box(T, H, S, brick, half, 0, 0); // right
  // front wall with a 5m-wide, 4.5m-tall doorway
  const door = 5, doorH = 4.5, side = (S - door) / 2;
  box(side, H, T, brick, -(door / 2 + side / 2), 0, half);
  box(side, H, T, brick, door / 2 + side / 2, 0, half);
  box(door, H - doorH, T, brick, 0, doorH, half);

  // Mihrab niche on the qibla wall
  const mihrab = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 1.3, 4, 24, 1, true, Math.PI / 2, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x1e4a58, roughness: 0.6, side: THREE.DoubleSide })
  );
  mihrab.position.set(0, 2.3, -half + T / 2 + 0.01);
  g.add(mihrab);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.12, 8, 24, Math.PI), gold);
  arch.position.set(0, 4.3, -half + T / 2 + 0.05);
  g.add(arch);

  // Roof slab with a round opening for the dome
  const R = 8;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-half, -half);
  roofShape.lineTo(half, -half);
  roofShape.lineTo(half, half);
  roofShape.lineTo(-half, half);
  roofShape.lineTo(-half, -half);
  const hole = new THREE.Path();
  hole.absarc(0, 0, R, 0, Math.PI * 2, true);
  roofShape.holes.push(hole);
  const roof = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roofShape, { depth: 0.6, bevelEnabled: false, curveSegments: 48 }),
    stone
  );
  roof.rotation.x = -Math.PI / 2;
  roof.position.y = H;
  g.add(roof);

  // Drum + dome + finial
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2.4, 48, 1, true), domeMat);
  drum.position.y = H + 0.6 + 1.2;
  g.add(drum);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(R, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    domeMat
  );
  dome.position.y = H + 3;
  dome.scale.y = 1.15;
  g.add(dome);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.25, 2.2, 12), gold);
  finial.position.y = H + 3 + R * 1.15 + 1.1;
  g.add(finial);

  // Interior columns
  const colGeo = new THREE.CylinderGeometry(0.35, 0.35, H, 16);
  for (const x of [-9, 9]) {
    for (const z of [-9, 0, 9]) {
      const c = new THREE.Mesh(colGeo, stone);
      c.position.set(x, H / 2, z);
      g.add(c);
    }
  }

  // ---- Courtyard (sahn) in front ----
  const cz0 = half, cz1 = half + 22, cw = 3;
  const paving = new THREE.Mesh(new THREE.PlaneGeometry(S, cz1 - cz0), stone);
  paving.rotation.x = -Math.PI / 2;
  paving.position.set(0, 0.02, (cz0 + cz1) / 2);
  g.add(paving);
  box(T, cw, cz1 - cz0, brick, -half, 0, (cz0 + cz1) / 2);
  box(T, cw, cz1 - cz0, brick, half, 0, (cz0 + cz1) / 2);
  const gate = 6, gs = (S - gate) / 2;
  box(gs, cw, T, brick, -(gate / 2 + gs / 2), 0, cz1);
  box(gs, cw, T, brick, gate / 2 + gs / 2, 0, cz1);

  // Arcade columns along the courtyard
  const arcGeo = new THREE.CylinderGeometry(0.25, 0.25, 3.5, 12);
  for (let z = cz0 + 3; z < cz1 - 1; z += 3.5) {
    for (const x of [-half + 3, half - 3]) {
      const c = new THREE.Mesh(arcGeo, stone);
      c.position.set(x, 1.75, z);
      g.add(c);
    }
  }
  box(2.2, 0.2, cz1 - cz0 - 2, stone, -half + 3, 3.5, (cz0 + cz1) / 2);
  box(2.2, 0.2, cz1 - cz0 - 2, stone, half - 3, 3.5, (cz0 + cz1) / 2);

  // Ablution fountain
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.7, 8), stone);
  basin.position.set(0, 0.35, (cz0 + cz1) / 2);
  g.add(basin);
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.05, 8), water);
  pool.position.set(0, 0.71, (cz0 + cz1) / 2);
  g.add(pool);

  // ---- Minaret ----
  const mx = half, mz = cz1;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 30, 16), stone);
  shaft.position.set(mx, 15, mz);
  g.add(shaft);
  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.4, 0.8, 16), stone);
  balcony.position.set(mx, 25, mz);
  g.add(balcony);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 4, 16), domeMat);
  cap.position.set(mx, 32, mz);
  g.add(cap);
  const cfin = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.4, 8), gold);
  cfin.position.set(mx, 34.7, mz);
  g.add(cfin);

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}
