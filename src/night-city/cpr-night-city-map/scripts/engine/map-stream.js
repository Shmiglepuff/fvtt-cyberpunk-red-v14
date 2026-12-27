import { takeDecoder } from "./map-packet.js";
import * as T from "../../vendor/three.module.min.js";

// A single compressed, immutable copy of the bundled underlay per open map.
// Layer switches and a quick reopen can join the same request. Never retain
// decoded pixels here: each texture owns its own bitmap and closes it on disposal.
export function artworkStream(url, request = globalThis.fetch) {
  const controller = new AbortController();
  let download;
  function preload() {
    if (!download) {
      const options = { signal: controller.signal, priority: "low", cache: "force-cache" };
      const original = async () => {
        if (options.signal.aborted) return null;
        const response = await request(url, options);
        if (!response.ok) throw Error("Map image " + response.status);
        return response.blob();
      };
      // Standalone blob URLs and clients without worker support load the
      // regular image. Never substitute the packet for custom artwork.
      download = (
        globalThis.Worker && /^systems\/cyberpunk-red-core\/night-city\/cpr-night-city-map\/assets\/night-city-map\.jpg\?v=/.test(url)
          ? unpack(url, options).catch(original)
          : original()
      ).catch(() => null);
    }
    return download;
  }
  return {
    preload,
    async texture(current) {
      const blob = await preload();
      if (!current() || !blob) return null;
      let bitmap;
      try {
        bitmap = await createImageBitmap(blob, {
          imageOrientation: "flipY",
          premultiplyAlpha: "none",
          colorSpaceConversion: "none",
        });
      } catch {
        // TextureLoader can still handle browsers without bitmap decoding.
        return null;
      }
      if (!current()) {
        bitmap.close();
        return null;
      }
      const texture = new T.Texture(bitmap);
      texture.flipY = false;
      texture.needsUpdate = true;
      texture.addEventListener("dispose", () => bitmap.close());
      return texture;
    },
    dispose() {
      controller.abort();
      download = null;
    },
  };
}

// The preview is a known-size transfer that just used the same route as the
// street packet. On slow links finish the packet first, even on a server that
// ignores fetchPriority. No probing or assumptions about the VPN adapter.
export function allowOverlap(url) {
  const name = new URL(url, document.baseURI).href;
  const entry = performance.getEntriesByName?.(name, "resource")?.at(-1);
  return !!entry && entry.duration < 3200;
}

// The worker fetches and decodes each small strip on its own thread.
async function unpack(url, options) {
  const asset = (name) => new URL(url.replace("night-city-map.jpg", name), document.baseURI).href;
  const worker = takeDecoder();
  const { signal } = options;
  let abort;
  try {
    return await new Promise((resolve, reject) => {
      abort = () => reject(Error("Artwork cancelled"));
      signal.addEventListener("abort", abort, { once: true });
      worker.onmessage = ({ data }) =>
        data ? resolve(new Blob([data], { type: "image/jpeg" })) : reject(Error("Artwork packet"));
      worker.onerror = (event) => {
        event.preventDefault();
        reject(Error("Artwork worker"));
      };
      worker.onmessageerror = abort;
      worker.postMessage(asset("night-city-map.bin"));
    });
  } finally {
    signal.removeEventListener("abort", abort);
    worker.terminate();
  }
}
