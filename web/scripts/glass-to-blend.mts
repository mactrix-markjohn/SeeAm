/**
 * Turns "transmission" glass into see-through blended glass. The 3D viewer's transmission
 * needs an opaque scene behind the glass; on a page background it renders solid white.
 * Usage: npx tsx scripts/glass-to-blend.mts in.glb out.glb <material-name>
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const [input, output, name] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
for (const m of doc.getRoot().listMaterials()) {
  if (m.getName() !== name) continue;
  for (const ext of ["KHR_materials_transmission", "KHR_materials_volume"]) m.setExtension(ext, null);
  m.setAlphaMode("BLEND");
  m.setDoubleSided(true);
  m.setBaseColorFactor([0.86, 0.93, 0.95, 0.18]);
  m.setRoughnessFactor(0.05);
  m.setMetallicFactor(0);
  console.log("converted", name);
}
for (const ext of doc.getRoot().listExtensionsUsed()) {
  if (["KHR_materials_transmission", "KHR_materials_volume"].includes(ext.extensionName)) ext.dispose();
}
await io.write(output, doc);
