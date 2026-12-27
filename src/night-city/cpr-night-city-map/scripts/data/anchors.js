// Logical coordinates in the 2688 × 1512 artwork. The third value is the
// label height above ground in world units. Never snap manually moved pins.
export const ANCHORS = Object.freeze({
  "nc-arasaka-tower": [1344, 670, 19.5],
  "nc-dogtown-stadium": [1420, 1326, 2.4],
  "nc-black-sapphire": [1351, 1302, 14.4],
  "nc-konpeki-plaza": [1089, 249, 6],
  "nc-v-megabuilding-h10": [1295, 425, 10],
  "nc-megabuilding-h8": [1591, 597, 10.5],
  "nc-morro-spaceport": [646, 588, 10.5],
  "nc-morro-bridge": [955, 704, 1.1],
  "nc-afterlife": [1349, 491, 2.98],
  "nc-memorial-park": [1344, 776, 2.1],
  "nc-kabuki-market": [1464, 453, 2.5],
  "nc-japantown-shrine": [1665, 578, 3.8],
  "nc-gim": [1134, 1293, 2.5],
  "nc-batty-hotel": [1072, 1345, 8.52],
  "nc-pacifica-pier": [995, 1278, 3.25],
  "nc-heavy-hearts": [1419, 1215, 4.36],
  "nc-dogtown-gate": [1343, 1146, 3.16],
  "nc-petrochem-plant": [1695, 1135, 5.62],
  "nc-padre-church": [1222, 1018, 3.65],
  "nc-reconciliation-park": [1365, 922, 1.3],
  // Approximate positions within the corrected districts.
  "nc-riot-club": [1265, 514, 1.6],
  "nc-capitan-caliente": [1405, 1206, 1.6],
});
export function heightFor(pin) {
  if (Number.isFinite(pin.elevation)) return pin.elevation + 0.115;
  const a = ANCHORS[pin.id];
  return a && pin.x === a[0] && pin.y === a[1] ? a[2] : 1.1;
}
