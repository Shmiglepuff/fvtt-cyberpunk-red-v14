import * as T from "../../vendor/three.module.min.js";
import { nextFrame } from "./stream-work.js";

// Upload to a separate texture so the current view remains intact until every
// strip and the complete mip chain are ready. Keep the decoded source on the
// texture for context restoration. No resampling or re-encoding.
export async function uploadArtwork(renderer, texture, current) {
  const image = texture.image;
  if (
    !globalThis.ImageBitmap ||
    (!(image instanceof ImageBitmap) && !texture.isCanvasTexture) ||
    Math.max(image.width, image.height) > renderer.capabilities.maxTextureSize
  ) {
    renderer.initTexture(texture);
    return;
  }
  const pos = new T.Vector2();
  const lines = texture.isCanvasTexture ? 384 : 192;
  try {
    texture.source.dataReady = false;
    renderer.initTexture(texture);
    texture.source.dataReady = true;
    const source = new T.Texture();
    const gl = renderer.getContext();
    const state = renderer.state;
    for (let row = 0; row < image.height; row += lines) {
      // One transfer per displayed frame. A stream of scheduler.yield tasks
      // can otherwise enqueue the entire 35 MiB texture before the next paint.
      await nextFrame();
      if (!current()) return;
      const h = Math.min(lines, image.height - row);
      // CanvasTexture normally flips at unpack time. WebGL ignores that
      // flag for ImageBitmap, so crop from the bottom and orient each strip.
      const y = texture.flipY ? image.height - row - h : row;
      const slice = await createImageBitmap(image, 0, y, image.width, h, {
        imageOrientation: texture.flipY ? "flipY" : "from-image",
        premultiplyAlpha: "none",
        colorSpaceConversion: "none",
      });
      try {
        if (!current()) return;
        const last = row + h === image.height;
        // The bundled WebGL2 renderer owns this private context. Its generic
        // texture copy reads back five UNPACK parameters for each strip.
        // Our bitmaps are already tightly packed, RGBA and oriented. Bind via
        // Three's state cache so subsequent draws see the correct binding.
        const handle = renderer.properties?.get(texture)?.__webglTexture;
        if (
          handle &&
          state?.bindTexture &&
          state?.unbindTexture &&
          texture.format === T.RGBAFormat &&
          texture.type === T.UnsignedByteType
        ) {
          state.bindTexture(gl.TEXTURE_2D, handle);
          try {
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, gl.RGBA, gl.UNSIGNED_BYTE, slice);
            if (last) gl.generateMipmap(gl.TEXTURE_2D);
          } finally {
            state.unbindTexture();
          }
        } else {
          texture.generateMipmaps = last;
          source.image = slice;
          renderer.copyTextureToTexture(source, texture, null, pos.set(0, row));
        }
      } finally {
        slice.close();
      }
    }
  } catch {
    if (current()) {
      texture.source.dataReady = true;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      renderer.initTexture(texture);
    }
  } finally {
    texture.source.dataReady = true;
    texture.generateMipmaps = true;
  }
}
