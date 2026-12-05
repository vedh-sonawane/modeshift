// Measure true glTF POSITION bounds (model units) for each vehicle model, so vehicle
// getScale can be set to exact real-world metres. Reads accessor min/max from the glb JSON chunk.
import { readFileSync } from 'fs';

function bounds(path) {
  const buf = readFileSync(path);
  // glb: 12-byte header, then chunks. first chunk is JSON.
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const m of json.meshes || []) {
    for (const p of m.primitives || []) {
      const ai = p.attributes?.POSITION;
      if (ai == null) continue;
      const acc = json.accessors[ai];
      if (acc.min && acc.max) {
        for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], acc.min[k]); max[k] = Math.max(max[k], acc.max[k]); }
      }
    }
  }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return { size, longest: Math.max(...size) };
}

for (const [name, path] of [['car', 'frontend/public/models/car.glb'], ['bus', 'frontend/public/models/bus.glb'], ['go', 'frontend/public/models/train.glb']]) {
  const b = bounds(path);
  console.log(`${name}: size=[${b.size.map((n) => n.toFixed(2)).join(', ')}] longest=${b.longest.toFixed(2)}`);
}
