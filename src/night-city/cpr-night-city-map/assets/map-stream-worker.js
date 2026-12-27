// Lossless transport for this map's fixed 4032 x 2268, 4:2:0 JPEG only.
// No colour conversion, resampling, DCT or quantisation. Reassemble a
// standard baseline scan from the original quantized coefficients. Decoding
// a strip while the next is in flight keeps the work off the render thread.
const columns = 252,
  rows = 142,
  headerSize = 623;
const fail = () => {
  throw new Error("Invalid Night City artwork packet");
};

// Standard Huffman tables stored in the sequential JPEG header.
export function tables(header) {
  const tables = [];
  for (const start of [177, 210, 393, 426]) {
    if (header[start] !== 255 || header[start + 1] !== 196) fail();
    const codes = new Uint32Array(256);
    let code = 0,
      i = start + 21;
    for (let n = 1; n <= 16; n++) {
      for (let j = 0; j < header[start + 4 + n]; j++) codes[header[i++]] = (code++ << 5) | n;
      code *= 2;
    }
    tables.push(codes);
  }
  return tables;
}

// Adaptive binary range coder. Each decision shares statistics with
// coefficients of similar frequency and local detail. Both sides use
// exactly the same traversal; the encoder supplies the original bits.
export function probabilities() {
  return { zero: new Uint16Array(65536).fill(1), total: new Uint16Array(65536).fill(2) };
}
export function rangeCoder(bytes, encode, { zero, total }) {
  let lo = 0,
    hi = 0xffffffff,
    code = 0,
    offset = 0;
  if (!encode) code = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0);
  function step() {
    if (encode) bytes.push(lo >>> 24);
    else code = ((code << 8) | bytes[4 + offset]) >>> 0;
    lo = (lo << 8) >>> 0;
    hi = ((hi << 8) | 255) >>> 0;
    offset++;
  }
  return {
    bit(key, value) {
      const cut = (lo + Math.floor(((hi - lo) * zero[key]) / total[key])) >>> 0;
      const one = encode ? value & 1 : +(code > cut);
      if (one) lo = cut + 1;
      else {
        hi = cut;
        zero[key]++;
      }
      if (++total[key] >= 256) {
        zero[key] = (zero[key] + 1) >> 1;
        total[key] = 129;
      }
      while ((lo ^ hi) >>> 24 === 0) step();
      return one;
    },
    finish() {
      if (encode) for (let i = 0; i < 4; i++) step();
      else if (offset + 4 !== bytes.length) fail();
    },
  };
}

// Spatial neighbours are kept for one MCU row only. Luma has two 8x8
// blocks in each axis, followed by one block for each chroma component.
export function model() {
  const stride = columns * 2 + 1;
  const dc = new Int16Array(4 * stride),
    counts = new Uint8Array(4 * stride);
  const magnitude = new Uint8Array(4 * stride * 64);
  function unsigned(bit, key, x) {
    let bits = 0;
    while (bit(key + bits, +(x >= 1 << bits))) if (++bits > 12) fail();
    if (!bits) return 0;
    let v = 1;
    for (let j = bits - 2; j >= 0; j--) v = v * 2 + bit(57000 + bits * 16 + j, x >> j);
    return v;
  }
  return (bit, block, x, part, encode = false) => {
    const plane = part < 4 ? 0 : part - 3;
    const pos = (plane === 0 ? (part >> 1) * stride + 2 * x + (part & 1) : (plane + 1) * stride + x) + 1;
    const left = pos - 1,
      up = plane === 0 ? pos + (part < 2 ? stride : -stride) : pos;
    const a = dc[left],
      b = dc[up],
      pred = (a + b) >> 1;
    const delta = block[0] - pred;
    const diff = unsigned(
      bit,
      50000 + plane * 512 + 16 * (32 - Math.clz32(Math.abs(a - b))),
      Math.abs(delta),
    );
    dc[pos] = block[0] = pred + (diff && bit(51200 + plane, +(delta < 0)) ? -diff : diff);

    let count = 0;
    if (encode) for (let j = 1; j < 64; j++) if (block[j]) count++;
    const avg = (counts[left] + counts[up]) >> 1;
    const base = plane ? 2048 : 0;
    let remaining = 0;
    const countKey = base + (avg >> 1) * 64;
    while (remaining < 63 && bit(countKey + remaining, +(count > remaining))) remaining++;
    counts[pos] = remaining;
    const offset = pos << 6;
    let prev = 0;
    for (let j = 63; j > 0; j--) {
      const local = magnitude[(left << 6) + j] + magnitude[(up << 6) + j];
      const q = block[j];
      let v = 0;
      if (remaining) {
        const freq = j < 6 ? j : 5 + (j >> 2);
        const context =
          (((plane ? 22 : 0) + freq) * 16 + Math.min(15, Math.floor((remaining * 16) / j))) * 6 +
          Math.min(5, local);
        if (remaining === j || bit(4096 + context * 2 + +(prev !== 0), +(q !== 0))) {
          const strength = Math.min(11, local + prev * 2);
          const key = 14000 + (((plane ? 22 : 0) + freq) * 12 + strength) * 16;
          v = 1 + unsigned(bit, key, Math.abs(q) - 1);
          if (bit(51300 + plane * 64 + j, +(q < 0))) v = -v;
          remaining--;
        }
      }
      block[j] = v;
      prev = magnitude[offset + j] = 32 - Math.clz32(Math.abs(v));
    }
  };
}

function scan(header) {
  const huff = tables(header);
  const data = new Uint8Array(2100000);
  data.set(header);
  let cursor = headerSize,
    bits = 0,
    size = 0;
  function put(n, v) {
    if (n > 16) fail();
    bits = (bits << n) | (v & ((1 << n) - 1));
    size += n;
    while (size >= 8) {
      const b = (bits >>> (size -= 8)) & 255;
      data[cursor++] = b;
      if (b === 255) data[cursor++] = 0;
    }
  }
  const last = [0, 0, 0];
  function symbol(code) {
    if (!code) fail();
    put(code & 31, code >>> 5);
  }
  return {
    write(block, part) {
      const c = part < 4 ? 0 : part - 3,
        idx = c ? 2 : 0;
      const ac = huff[idx + 1],
        diff = block[0] - last[c];
      last[c] = block[0];
      const n = 32 - Math.clz32(Math.abs(diff));
      symbol(huff[idx][n]);
      put(n, diff < 0 ? diff - 1 : diff);
      let zeros = 0;
      for (let j = 1; j < 64; j++) {
        const val = block[j];
        if (!val) {
          zeros++;
          continue;
        }
        while (zeros >= 16) {
          symbol(ac[240]);
          zeros -= 16;
        }
        const len = 32 - Math.clz32(Math.abs(val));
        symbol(ac[zeros * 16 + len]);
        put(len, val < 0 ? val - 1 : val);
        zeros = 0;
      }
      if (zeros) symbol(ac[0]);
    },
    finish() {
      if (size) put(8 - size, 255);
      data[cursor++] = 255;
      data[cursor++] = 217;
      if (cursor !== 2021531) fail();
      return data.slice(0, cursor);
    },
  };
}

export async function reconstruct(stream, pause) {
  const reader = stream.getReader();
  let current = new Uint8Array(),
    i = 0;
  async function take(length) {
    const target = new Uint8Array(length);
    let filled = 0;
    while (filled < length) {
      if (i === current.length) {
        const next = await reader.read();
        if (next.done) fail();
        current = next.value;
        i = 0;
      }
      const n = Math.min(length - filled, current.length - i);
      target.set(current.subarray(i, i + n), filled);
      filled += n;
      i += n;
    }
    return target;
  }
  try {
    const prefix = new DataView((await take(8)).buffer);
    if (prefix.getUint32(0) !== 0x4e434d31) fail();
    const writer = scan(await take(headerSize)),
      block = new Int16Array(64),
      transfer = model(),
      stats = probabilities();
    for (let y = 0; y < rows; y += 4) {
      const n = new DataView((await take(4)).buffer).getUint32(0);
      if (n < 4 || n > 524288) fail();
      const coder = rangeCoder(await take(n), false, stats);
      for (let row = y; row < Math.min(y + 4, rows); row++) {
        // Keep the worker cooperative on small CPUs when delayed network
        // chunks arrive together. Do not throttle the network itself.
        if (pause && row > y) await pause();
        for (let x = 0; x < columns; x++)
          for (let part = 0; part < 6; part++) {
            transfer(coder.bit, block, x, part);
            writer.write(block, part);
          }
      }
      coder.finish();
    }
    const jpg = writer.finish();
    if (checksum(jpg) !== prefix.getUint32(4)) fail();
    return jpg;
  } finally {
    reader.releaseLock();
  }
}

export function checksum(bytes) {
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619);
  return h >>> 0;
}

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data }) => {
    try {
      const response = await fetch(data, { priority: "low", cache: "force-cache" });
      if (!response.ok || !response.body) fail();
      const bytes = await reconstruct(response.body, () => new Promise((resolve) => setTimeout(resolve, 2)));
      self.postMessage(bytes, [bytes.buffer]);
    } catch {
      self.postMessage(null);
    }
  };
}
