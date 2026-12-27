import { nextFrame } from "./stream-work.js";

// The module is served as normal ES modules even on hosts without HTTP compression.
// No network or eval at decode time. Mesh coordinates/normals retain their integer precision.
export async function expandData(encoded) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function unpackMesh(encoded) {
  const data = await expandData(encoded);
  const headerSize = new DataView(data.buffer).getUint32(0, true);
  let pos = 4 + headerSize;
  const [stride, palette, models, layout] = JSON.parse(new TextDecoder().decode(data.subarray(4, pos)));
  if (layout === 1) {
    const parts = Object.values(models).flatMap(Object.values);
    let count = 0;
    for (const pair of parts) {
      count += pair[1];
      pair[0] = new Array(pair[0]);
      pair[1] = new Array(pair[1]);
    }
    // The compressed response often finishes just as the first flight
    // starts. Yield between axes rather than unpacking all props in one task.
    let deadline = performance.now() + 1.5;
    for (let axis = 0; axis < 6; axis++) {
      for (const [a] of parts)
        for (let i = axis; i < a.length; i += 6) {
          let v = 0,
            shift = 0,
            b;
          do {
            if (pos >= data.length || shift > 28) throw Error("Invalid street geometry");
            b = data[pos++];
            v |= (b & 127) << shift;
            shift += 7;
          } while (b & 128);
          a[i] = v;
        }
      for (const [a] of parts) for (let i = axis; i < a.length; i += 6) if (data[pos++]) a[i] = -a[i];
      if (performance.now() >= deadline) {
        await nextFrame();
        deadline = performance.now() + 1.5;
      }
    }
    if (pos + 2 * count !== data.length) throw Error("Invalid street triangles");
    for (const [, a] of parts)
      for (let i = 0; i < a.length; i++) {
        const x = data[pos] | (data[pos + count] << 8);
        pos++;
        a[i] = (a[i - 3] ?? 0) + ((x >>> 1) ^ -(x & 1));
      }
    return [palette, models];
  }
  for (const model of Object.values(models))
    for (const pair of Object.values(model)) {
      for (let k = 0; k < 2; k++) {
        const step = k === 0 ? stride : 1;
        const values = new Array(pair[k]);
        for (let axis = 0; axis < step; axis++) {
          let last = 0;
          for (let i = axis; i < values.length; i += step) {
            let x = 0,
              shift = 0,
              b;
            do {
              if (pos >= data.length || shift > 28) throw Error("Invalid map geometry");
              b = data[pos++];
              x |= (b & 127) << shift;
              shift += 7;
            } while (b & 128);
            values[i] = last += (x >>> 1) ^ -(x & 1);
          }
        }
        pair[k] = values;
      }
    }
  if (pos !== data.length) throw Error("Unexpected mesh data");
  return palette ? [palette, models] : models;
}
