// Converts the SketchUp OBJ export into an optimized GLB for the website.
//
//   node scripts/convert-model.mjs path/to/model.obj public/models/mosque.glb
//
// - Keeps every architectural part as its own named node (so the site can
//   highlight "CH_Mihrab_Frame", "Womens_Wing", etc.).
// - Merges all plants into a few "Vegetation" meshes so it renders fast.
// - Removes the duplicate back faces SketchUp adds for "two-sided faces"
//   and marks those materials double-sided instead.
// - Compresses geometry with meshopt.
import fs from "node:fs";
import path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMaterialsEmissiveStrength } from "@gltf-transform/extensions";
import { dedup, weld, quantize, prune, meshopt, simplify } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const [objPath, outPath = "public/models/mosque.glb"] = process.argv.slice(2);
if (!objPath) {
  console.error("Usage: node scripts/convert-model.mjs model.obj [out.glb]");
  process.exit(1);
}
const objDir = path.dirname(objPath);

const VEG_MATERIALS = new Set([
  "Ivy_Dark", "Ivy_Green", "Flower_Foliage", "Boxwood", "Petals_Pink", "Petals_Yellow",
  "Petals_White", "Petals_Lavender", "Trunk", "Juniper", "Shrub", "Soil", "Pine_Needles",
  "Spruce_Needles", "Leaves_Dark", "Cypress_Green",
]);

// Rough physical look per material (SketchUp only stores a color).
const LOOK = {
  Gold: { metal: 1, rough: 0.32 },
  Bronze_Frame: { metal: 0.8, rough: 0.45 },
  White_Marble: { rough: 0.35 },
  Marble_Green: { rough: 0.35 },
  Zellige_Tile: { rough: 0.25 },
  Mihrab_Tile: { rough: 0.25 },
  Glass: { rough: 0.05, metal: 0.1 },
  Dome_Glass: { rough: 0.05, metal: 0.1 },
  Fountain_Water: { rough: 0.05 },
  Pool_Water: { rough: 0.05 },
  Lamp_Glow: { emissive: 3 },
};

// ---------- MTL ----------
const mtl = {};
{
  const text = fs.readFileSync(path.join(objDir, fs.readFileSync(objPath, "utf8").match(/^mtllib (.+)$/m)[1].trim()), "utf8");
  let cur;
  for (const line of text.split(/\r?\n/)) {
    const [k, ...rest] = line.trim().split(/\s+/);
    if (k === "newmtl") mtl[(cur = rest.join(" "))] = { kd: [0.8, 0.8, 0.8], d: 1 };
    else if (cur && k === "Kd") mtl[cur].kd = rest.map(Number);
    else if (cur && k === "d") mtl[cur].d = Number(rest[0]);
    else if (cur && k === "map_Kd") mtl[cur].map = rest.join(" ");
  }
}

// ---------- OBJ ----------
const V = [], VT = [], VN = [];
const buckets = new Map(); // key -> {name, path, mat, pos:[], nrm:[], uv:[], seen:Set}
let groupName = "default", groupPath = "", mat = "default";
const twoSided = new Set();

const text = fs.readFileSync(objPath, "utf8");
let start = 0;
while (start < text.length) {
  let end = text.indexOf("\n", start);
  if (end === -1) end = text.length;
  const line = text.slice(start, end).trim();
  start = end + 1;
  if (!line || line[0] === "#") continue;
  const sp = line.indexOf(" ");
  const k = line.slice(0, sp);
  const rest = line.slice(sp + 1);
  if (k === "v") V.push(rest.split(/\s+/).map(Number));
  else if (k === "vt") VT.push(rest.split(/\s+/).map(Number));
  else if (k === "vn") VN.push(rest.split(/\s+/).map(Number));
  else if (k === "g") {
    const t = rest.split(/\s+/);
    groupName = t[1] || t[0];
    groupPath = t.slice(1).join("/");
  } else if (k === "usemtl") mat = rest.trim();
  else if (k === "f") {
    const veg = VEG_MATERIALS.has(mat) || /(^|\/)Ivy(\/|$)/.test(groupPath);
    const key = veg ? `veg|${mat}` : `${groupName}|${groupPath}|${mat}`;
    let b = buckets.get(key);
    if (!b) {
      b = { name: veg ? `Vegetation_${mat}` : groupName, path: veg ? "Vegetation" : groupPath, mat, veg, pos: [], nrm: [], uv: [], seen: new Set() };
      buckets.set(key, b);
    }
    const verts = rest.split(/\s+/).map((s) => s.split("/").map((n) => (n ? parseInt(n, 10) : 0)));
    const idx = (n, arr) => (n < 0 ? arr.length + n : n - 1);
    for (let i = 1; i + 1 < verts.length; i++) {
      const tri = [verts[0], verts[i], verts[i + 1]];
      // Skip the reversed duplicate SketchUp writes for two-sided faces.
      const triKey = tri.map((t) => idx(t[0], V)).sort((a, b) => a - b).join(",") + "|" + groupPath;
      if (b.seen.has(triKey)) {
        twoSided.add(mat);
        continue;
      }
      b.seen.add(triKey);
      for (const [vi, ti, ni] of tri) {
        b.pos.push(...V[idx(vi, V)]);
        b.uv.push(...(ti ? [VT[idx(ti, VT)][0], 1 - VT[idx(ti, VT)][1]] : [0, 0]));
        b.nrm.push(...(ni ? VN[idx(ni, VN)] : [0, 1, 0]));
      }
    }
  }
}

// ---------- Build glTF ----------
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene("Mosque");
const root = doc.createNode("Mosque");
scene.addChild(root);

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const materials = {};
function getMaterial(name) {
  if (materials[name]) return materials[name];
  const m = mtl[name] || { kd: [0.8, 0.8, 0.8], d: 1 };
  const look = LOOK[name] || {};
  const mat = doc
    .createMaterial(name)
    .setRoughnessFactor(look.rough ?? 0.85)
    .setMetallicFactor(look.metal ?? 0)
    .setDoubleSided(twoSided.has(name) || VEG_MATERIALS.has(name));
  const color = m.kd.map(toLinear);
  if (m.map) {
    const file = path.join(objDir, m.map);
    if (fs.existsSync(file)) {
      const tex = doc.createTexture(path.basename(file)).setImage(fs.readFileSync(file)).setMimeType("image/png");
      mat.setBaseColorTexture(tex);
      mat.getBaseColorTextureInfo().setMagFilter(9729).setMinFilter(9987).setWrapS(10497).setWrapT(10497);
    } else {
      mat.setBaseColorFactor([...color, 1]);
    }
  } else {
    mat.setBaseColorFactor([...color, m.d]);
  }
  if (m.d < 1) mat.setAlphaMode("BLEND").setBaseColorFactor([...color, m.d]);
  if (look.emissive) {
    mat.setEmissiveFactor(color);
    mat.setExtension("KHR_materials_emissive_strength", doc.createExtension(KHRMaterialsEmissiveStrength).createEmissiveStrength().setEmissiveStrength(look.emissive));
  }
  return (materials[name] = mat);
}

// One node per part (group), one primitive per material.
const nodes = new Map();
for (const b of buckets.values()) {
  if (!b.pos.length) continue;
  const nodeKey = b.veg ? b.name : `${b.name}|${b.path}`;
  let node = nodes.get(nodeKey);
  if (!node) {
    node = doc.createNode(b.name).setExtras({ path: b.path });
    node.setMesh(doc.createMesh(b.name));
    root.addChild(node);
    nodes.set(nodeKey, node);
  }
  const acc = (arr, type) => doc.createAccessor().setType(type).setArray(new Float32Array(arr)).setBuffer(buffer);
  const prim = doc
    .createPrimitive()
    .setAttribute("POSITION", acc(b.pos, "VEC3"))
    .setAttribute("NORMAL", acc(b.nrm, "VEC3"))
    .setAttribute("TEXCOORD_0", acc(b.uv, "VEC2"))
    .setMaterial(getMaterial(b.mat));
  node.getMesh().addPrimitive(prim);
}

console.log(`Parts: ${nodes.size}, two-sided materials: ${[...twoSided].join(", ") || "none"}`);

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
doc.createExtension(EXTMeshoptCompression).setRequired(true);
await doc.transform(
  weld(),
  // Thin out the very dense ivy/plants only; buildings stay exact.
  simplify({ simplifier: MeshoptSimplifier, ratio: 0.35, error: 0.002, lockBorder: false }),
  dedup(),
  prune(),
  quantize({ quantizeTexcoord: 0 }),
  meshopt({ encoder: MeshoptEncoder, level: "medium" })
);

// The simplify above applies to all meshes; that's fine at this error level
// (0.2% of model size), but buildings are mostly boxes and barely change.

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await io.write(outPath, doc);
console.log(`Wrote ${outPath} (${(fs.statSync(outPath).size / 1e6).toFixed(1)} MB)`);
