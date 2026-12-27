import { paintAds } from "./street-art.js";
import { plateAtlas, addresses } from "./activity.js";
import { footwaySteps } from "./footways.js";
import { flowSteps } from "./street-flow.js";

// Street routing does not depend on the imported Blender data. Start it
// while the model packet is in flight, keeping the collision order intact.
export function* streetPlan({ authored, buildingList, reserve }, roads, heightAt) {
  const sidewalks = yield* footwaySteps(authored, roads, reserve, heightAt);
  const flow = yield* flowSteps(authored, roads, buildingList, reserve);
  return { sidewalks, flow };
}

// Rasterize each tiled atlas once on the CPU, then upload it independently.
export function* loadSigns(kit, layout) {
  kit.atlas = yield* paintAds();
  kit.screen.uniforms.atlas.value = kit.atlas;
  yield;
  kit.board = yield* plateAtlas(layout.plates);
  kit.plaque.uniforms.atlas.value = kit.board.tex;
  yield;
  kit.tags = yield* addresses(layout.addresses);
  kit.numbers.uniforms.atlas.value = kit.tags.tex;
  return [kit.atlas, kit.board.tex, kit.tags.tex];
}
