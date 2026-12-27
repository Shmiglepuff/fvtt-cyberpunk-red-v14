import { DEFAULT_MAP_IMAGE, MAP_ASSET_VERSION } from "../data/constants.js";

// Starting a module worker during scene assembly can defer its first fetch
// until the entire synchronous WebGL setup is over. Boot it with the loader;
// no image data is requested until the engine signals a built-in map.
let spare;
function decoder() {
  const url =
    DEFAULT_MAP_IMAGE.replace("night-city-map.jpg", "map-stream-worker.js") + "?v=" + MAP_ASSET_VERSION;
  return new Worker(url, { type: "module" });
}
export function warmDecoder() {
  if (!globalThis.Worker || !globalThis.createImageBitmap || globalThis.navigator?.connection?.saveData)
    return;
  try {
    const worker = (spare = decoder());
    const discard = () => {
      if (spare === worker) {
        spare = null;
        worker.terminate();
      }
    };
    worker.onerror = (event) => {
      event.preventDefault();
      discard();
    };
    return discard;
  } catch {
    /* Direct JPEG loading is still available. */
  }
}

export function takeDecoder() {
  const worker = spare;
  spare = null;
  return worker ?? decoder();
}
