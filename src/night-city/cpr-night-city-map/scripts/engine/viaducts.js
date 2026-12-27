import { surfaceGLSL, surfaceUniforms } from "./surfaces.js";
import * as T from "../../vendor/three.module.min.js";
import { deckView } from "./deck-view.js";

// Registration coordinates on the 1500px reference sheet (39px top gutter).
// All geometry, the traffic simulator and routing share the same sampled deck.
import { tieApproaches, finishJunctions, slipRoads } from "./junctions.js";
const paths = [
  [
    1.58,
    1.77,
    [
      688, 302, 661, 358, 662, 429, 675, 507, 672, 579, 665, 646, 675, 694, 718, 711, 749, 714, 790, 706, 835,
      752, 866, 745, 900, 698, 935, 653, 993, 618, 1021, 592, 993, 535, 1020, 471, 968, 416, 947, 330, 943,
      241, 920, 216, 852, 213, 777, 216, 717, 225, 690, 249, 688, 302,
    ],
  ],
  [
    1.24,
    1.15,
    [
      852, 157, 876, 193, 886, 249, 929, 308, 947, 353, 952, 407, 936, 440, 899, 492, 858, 548, 811, 610, 778,
      658,
    ],
  ],
  [1.09, 0.58, [558, 844, 614, 848, 703, 782, 730, 753, 748, 688, 753, 620, 730, 564, 696, 532]],
  [0.91, 0.52, [893, 240, 881, 227, 891, 180, 930, 147]],
  [0.89, 0.63, [675, 249, 755, 252, 823, 257, 876, 282, 934, 335]],
  [
    0.91,
    0.52,
    [607, 419, 664, 421, 715, 422, 765, 424, 793, 435, 872, 484, 969, 547, 1024, 577, 1085, 597, 1150, 600],
  ],
  [0.85, 0.39, [639, 475, 667, 435, 705, 457, 723, 461]],
  [0.79, 0.4, [762, 513, 778, 506, 811, 530, 826, 566, 869, 608, 906, 642]],
  [0.81, 0.64, [731, 451, 722, 444, 698, 435, 691, 407, 694, 368, 697, 331]],
  [0.82, 0.61, [812, 518, 810, 493, 821, 455, 850, 405, 864, 347, 871, 302]],
  [0.83, 0.48, [791, 524, 813, 515, 857, 544, 906, 577, 961, 609]],
  [0.8, 0.35, [687, 564, 715, 552, 755, 554, 796, 553, 832, 573]],
  [0.86, 0.42, [571, 815, 560, 798, 564, 773, 600, 742, 655, 731, 697, 710, 712, 670, 721, 613, 724, 591]],
  [0.74, 0.51, [796, 540, 812, 597, 827, 653, 850, 710, 879, 770, 922, 808, 961, 818, 1005, 808, 1064, 784]],
  [0.78, 0.71, [773, 352, 768, 323, 770, 293, 785, 245, 773, 203, 737, 165, 687, 125, 647, 82]],
  [0.74, 0.57, [570, 141, 605, 133, 630, 166, 658, 203, 677, 227, 704, 245]],
  [0.9, 0.65, [981, 678, 1015, 643, 1058, 595, 1076, 566, 1069, 520]],
];

// Branches and grade-separated approaches, in the same survey frame.
// h=0 denotes local streets. Ramp ends meet these below the upper decks.
const branches = [
  [
    1.32,
    0.84,
    [
      392.483, 431.892, 408.618, 434.166, 425.196, 436.502, 441.773, 438.838, 458.35, 441.174, 473.822,
      443.354, 503, 440.2, 535, 431.85, 601.56, 431.85, 620, 456, 636, 470, 657, 474,
    ],
  ],
  [
    1.28,
    1.8,
    [
      693, 598, 699, 574, 708, 562, 727, 530, 767, 534, 803, 516, 834, 482, 853, 442, 865, 384, 873, 347, 891,
      316, 922, 294,
    ],
  ],
  [
    1.02,
    1.44,
    [792, 256, 795, 292, 797, 336, 787, 369, 793, 399, 802, 422, 816, 449, 816, 485, 795, 514, 788, 530],
  ],
  [0.93, 0.98, [639, 553, 621, 551, 610, 496, 609, 444, 638, 419, 673, 427, 692, 441, 702, 452]],
  [0.89, 1.2, [950, 409, 936, 414, 916, 432, 908, 457, 922, 468, 940, 460, 955, 438, 955, 386]],
  [
    0.9,
    1.3,
    [964, 570, 986, 578, 1018, 587, 1039, 581, 1044, 565, 1031, 557, 1016, 565, 1008, 592, 1000, 626],
  ],
  [0.87, 1.06, [677, 332, 703, 344, 743, 351, 808, 349, 851, 348, 882, 355, 928, 389]],
  [
    0.92,
    0.92,
    [570, 141, 575, 190, 586, 213, 641, 230, 660, 244, 696, 241, 728, 223, 741, 190, 733, 154, 714, 118],
  ],
  [0.96, 1.12, [738, 338, 713, 368, 701, 393, 704, 413, 708, 435]],
  [0.86, 0.56, [950, 409, 977, 418, 1005, 448, 1023, 490, 1054, 515, 1078, 563, 1093, 594, 1119, 603]],
  [0.81, 0.38, [662, 654, 683, 666, 742, 673, 783, 670, 822, 646, 852, 613, 905, 546, 945, 495]],
  [
    0.82,
    0.36,
    [
      893, 240, 904, 223, 949, 209, 976, 223, 1006, 243, 987, 270, 1001, 285, 1033, 267, 1069, 286, 1079, 328,
      1056, 361, 1024, 352, 1004, 324, 983, 359, 990, 390, 1019, 427,
    ],
  ],
  [1, 0.28, [1085, 607, 1157, 599, 1226, 590, 1281, 582, 1332, 581, 1438, 588, 1499, 598]],
  [0.76, 0.26, [1181, 589, 1205, 587, 1232, 551, 1276, 533, 1322, 500, 1403, 432, 1461, 395, 1499, 362]],
  [0.78, 0.27, [1298, 582, 1304, 636, 1335, 669, 1413, 706, 1499, 770]],
  [0.78, 0.28, [1181, 589, 1157, 625, 1146, 691, 1107, 773, 1056, 790, 998, 830, 981, 868]],
  [0.8, 0.36, [883, 820, 893, 788, 931, 733, 953, 694, 976, 655, 1031, 608]],
  [0.8, 0.36, [576, 828, 606, 820, 651, 798, 700, 765, 749, 729, 781, 703]],
  [0.75, 0, [677, 332, 710, 340, 735, 338, 785, 332, 800, 308, 826, 298, 851, 284]],
  [0.7, 0, [677, 332, 670, 297, 701, 302, 728, 302, 753, 293, 785, 290, 813, 269]],
  [0.71, 0, [714, 338, 716, 307, 704, 273, 707, 243, 716, 210, 709, 185]],
  [0.68, 0, [738, 338, 734, 312, 743, 272, 742, 237, 737, 211]],
  [0.66, 0, [770, 222, 780, 247, 782, 274, 779, 316, 773, 352]],
  [0.85, 0, [628, 227, 665, 207, 706, 185, 781, 145, 816, 113, 845, 80]],
  [0.75, 0, [647, 82, 675, 86, 706, 125, 737, 151, 762, 186, 784, 193, 827, 175, 879, 134, 892, 102]],
  [0.78, 0, [706, 218, 724, 210, 767, 189, 816, 156, 872, 107, 916, 98, 950, 125]],
  [0.75, 0, [839, 299, 872, 324, 908, 351, 945, 377, 975, 382]],
  [0.78, 0, [833, 503, 843, 464, 869, 483, 907, 514, 949, 540, 970, 556]],
  [0.79, 0, [834, 500, 858, 466, 898, 414, 923, 378, 951, 339]],
  [0.72, 0, [849, 313, 835, 343, 819, 382, 804, 406, 776, 432]],
  [0.71, 0, [638, 473, 638, 501, 640, 540, 639, 608, 640, 651]],
  [0.81, 0, [639, 496, 655, 498, 714, 501, 754, 522, 799, 544]],
  [0.83, 0, [639, 593, 656, 594, 688, 598, 740, 602, 796, 606, 827, 615]],
  [0.72, 0, [640, 651, 659, 651, 693, 659, 733, 662, 789, 663]],
  [0.8, 0, [640, 558, 678, 560, 725, 562, 782, 564, 807, 578]],
  [0.7, 0, [730, 559, 726, 590, 722, 599, 714, 652]],
  [0.75, 0, [795, 546, 789, 587, 782, 626, 785, 665]],
  [0.79, 0, [827, 615, 853, 603, 904, 641, 942, 661, 985, 683, 1030, 717, 1073, 741]],
  [0.68, 0, [886, 626, 866, 660, 915, 696, 985, 744, 1034, 778]],
  [0.73, 0, [877, 735, 933, 779, 974, 801, 1030, 820]],
  [0.77, 0, [955, 814, 994, 757, 1042, 682, 1096, 605]],
  [0.74, 0, [844, 752, 861, 752, 893, 711, 919, 675, 951, 638, 995, 586]],
  [0.76, 0, [997, 807, 1040, 747, 1079, 692, 1114, 652, 1143, 604]],
  [0.66, 0, [558, 844, 571, 814, 597, 789, 615, 768, 643, 740, 657, 724]],
  [0.69, 0, [577, 722, 588, 748, 599, 767, 644, 795, 686, 810, 716, 841, 745, 848, 780, 831]],
  [
    0.73,
    0,
    [778, 700, 810, 691, 829, 717, 845, 767, 846, 802, 823, 829, 780, 831, 737, 808, 705, 784, 682, 760],
  ],
  [0.71, 0, [588, 825, 618, 841, 654, 836, 697, 815, 727, 781, 736, 734]],
  // Local collectors connecting viaduct approaches, port and waterfronts.
  [0.73, 0, [647, 82, 700, 90, 760, 140, 805, 147, 845, 80]],
  [0.69, 0, [570, 141, 605, 133, 639, 171, 629, 211, 628, 227, 675, 249, 670, 297]],
  [
    0.72,
    0,
    [
      737, 211, 770, 222, 782, 229, 792, 256, 818, 272, 851, 284, 839, 299, 846, 313, 871, 302, 922, 294, 951,
      339, 975, 382, 982, 419, 1019, 427,
    ],
  ],
  [0.69, 0, [930, 147, 950, 125, 945, 107, 916, 98]],
  [0.72, 0, [776, 432, 786, 461, 810, 498, 834, 500, 871, 522, 925, 525, 945, 495, 982, 419]],
  [0.7, 0, [607, 419, 614, 453, 638, 473, 657, 474]],
  [0.71, 0, [640, 558, 687, 564, 696, 532, 750, 515, 765, 514]],
  [
    0.68,
    0,
    [
      714, 662, 714, 652, 711, 625, 722, 599, 755, 583, 807, 578, 832, 573, 879, 602, 961, 609, 1000, 626,
      1031, 608,
    ],
  ],
  [0.74, 0, [925, 525, 951, 537, 970, 556, 964, 570, 995, 586, 1020, 595, 1069, 520]],
  [0.7, 0, [1031, 608, 1050, 611, 1096, 605, 1119, 603, 1150, 600]],
  [0.7, 0, [1000, 626, 1028, 666, 1073, 741, 1064, 784, 1034, 778, 1030, 820, 981, 868]],
  [0.75, 0, [955, 814, 921, 825, 883, 820, 846, 802]],
  [0.7, 0, [657, 724, 682, 760, 712, 788, 697, 815]],
  [0.67, 0, [577, 722, 611, 745, 657, 724, 702, 719, 736, 734]],
  [0.64, 0, [558, 844, 576, 828, 588, 825, 599, 768, 611, 745]],
];

// Silhouette clearances in reference-sheet coordinates. Reserve the actual
// authored building footprints before placing road sections and ordinary lots.
export const sites = [
  [750, 472, 4.4],
  [750, 413, 3.98],
  [723, 276, 2.77],
  [817, 292, 2.69],
  [753, 313, 2.65],
  [636, 439, 1.93],
  [689, 465, 1.78],
  [799, 458, 1.96],
  [785, 410, 1.78],
  [720, 393, 1.65],
  [770, 516, 1.83],
  [888, 372, 2.78],
  [879, 421, 2.98],
  [946, 672, 3.8],
  [792, 779, 7.15],
  [754, 766, 1.76],
  [792, 717, 3.44],
  [633, 761, 4.35],
  [598, 790, 2.67],
  [762, 554, 3.22],
  [1032, 339, 2.55],
  [555, 752, 2],
  [608, 178, 4.6],
  [682, 607, 1.93],
  [713, 575, 1.73],
  [814, 236, 2.9],
  [929, 362, 1.54],
  [696, 129, 2.75],
  [997, 609, 2.72],
  [1016, 700, 1.41],
  [1056, 311, 2.37],
  [1034, 290, 2.36],
  [1002, 366, 2.27],
  [1288, 552, 3.78],
  [551, 141, 2.68],
  [573, 125, 2.68],
  [595, 110, 2.68],
  [670, 777, 1.45],
];
function skirtLots(curve, width) {
  const n = Math.ceil(curve.getLength() / 1.32);
  const pts = curve.getSpacedPoints(n);
  if (curve.closed) pts.pop();
  const ends = pts.length;
  const obstacles = sites.map(([x, z, r]) => [
    (x - 750) * 0.1792,
    (z - 460.875) * 0.1792,
    r + width * 0.52 + 0.12,
  ]);
  for (let k = 0; k < 14; k++) {
    const buffer = pts.map((p) => p.clone());
    for (let i = 0; i < ends; i++) {
      const prev = buffer[(i + ends - 1) % ends],
        next = buffer[(i + 1) % ends];
      const p = pts[i];
      if (curve.closed || (i && i < ends - 1))
        p.multiplyScalar(0.52).addScaledVector(prev, 0.24).addScaledVector(next, 0.24);
      for (const [x, z, r] of obstacles) {
        const dx = p.x - x,
          dz = p.z - z,
          squared = dx * dx + dz * dz;
        if (squared >= r * r) continue;
        const L = Math.sqrt(squared);
        const vx = next.z - prev.z,
          vz = prev.x - next.x;
        const offset = Math.sign(dx * vx + dz * vz) || 1;
        const f = 1 / Math.max(0.00001, L);
        // Keep an approach smooth even when a control point is inside a lot.
        if (L < r * 0.42 && k === 0) {
          const m = (offset * r) / Math.max(0.001, Math.hypot(vx, vz));
          p.x = x + vx * m;
          p.z = z + vz * m;
        } else {
          p.x = x + dx * r * f;
          p.z = z + dz * r * f;
        }
      }
    }
  }
  return new T.CatmullRomCurve3(pts, curve.closed);
}

const key = (x, z) => Math.floor(x / 3) + Math.floor(z / 3) * 256;
function nearby(bins, p, fn) {
  const k = key(p.x, p.z);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const bin = bins.get(k + i + 256 * j);
      if (bin)
        for (const q of bin) {
          const d = p.radius + q.radius + 0.15;
          if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 < d * d) fn(q);
        }
    }
}

// Design vertical profiles before sweeping the deck. Work from surface
// streets up. At each overpass reserve clearance and spread the climb.
export function roadPlan(heightAt = () => 0) {
  const point = (x, z) => new T.Vector3((x - 750) * 0.1792, 0, (z - 460.875) * 0.1792);
  const routes = [...paths, ...branches].map(([width, h, coords], id) => {
    const pts = [];
    for (let n = 0; n < coords.length; n += 2) pts.push(point(coords[n], coords[n + 1]));
    if (!id) pts.pop();
    return { id, width, h, curve: skirtLots(new T.CatmullRomCurve3(pts, !id), width) };
  });
  routes.push({
    id: routes.length,
    width: 1.28,
    h: 0,
    curve: new T.CatmullRomCurve3(
      Array.from({ length: 64 }, (_, i) => {
        const a = (i * Math.PI) / 32;
        return new T.Vector3(5.33 * Math.cos(a), 0, 2 + 5.33 * Math.sin(a));
      }),
      true,
    ),
  });
  // Preserve the main ring and Memorial Park IDs for existing street tours.
  for (const [width, h, coords] of slipRoads) {
    const pts = [];
    for (let i = 0; i < coords.length; i += 2) pts.push(point(coords[i], coords[i + 1]));
    routes.push({ id: routes.length, width, h, curve: skirtLots(new T.CatmullRomCurve3(pts), width) });
  }
  tieApproaches(routes, sites);
  const bins = new Map(),
    samples = [];
  for (const r of routes.sort((a, b) => a.h - b.h)) {
    const { curve, width, h, id } = r;
    const length = curve.getLength(),
      n = Math.ceil(length / (h ? 0.59 : 0.77)),
      ds = length / n;
    const deck = (r.deck = []),
      local = !h;
    const span = id === paths.length;
    for (let i = 0; i <= (curve.closed ? n - 1 : n); i++) {
      const t = i / n,
        s = length * t,
        p = curve.getPointAt(t),
        v = curve.getTangentAt(t);
      const land = Math.max(
        ...[-0.55, 0, 0.55].map((k) => heightAt(p.x + v.z * width * k, p.z - v.x * width * k)),
      );
      const edge = Math.min(s, length - s);
      const lift = curve.closed
        ? h
        : span
          ? h * T.MathUtils.smoothstep(s, 12.4, 17.4) * T.MathUtils.smoothstep(length - s, 0, 4)
          : h * T.MathUtils.smoothstep(edge, 0, Math.max(3, 6 * h));
      const a = {
        x: p.x,
        z: p.z,
        nx: v.z,
        nz: -v.x,
        s,
        id,
        land,
        radius: width * 0.51,
        y: land + (local ? 0.045 + 0.001 * (id % 17) : 0.072 + lift),
        clear: true,
      };
      if (!local)
        nearby(bins, a, (q) => {
          a.clear = false;
          if (edge > 3.6 || curve.closed) a.y = Math.max(a.y, q.y + 0.77);
        });
      a.local = local;
      deck.push(a);
    }
    // Propagate grade constraints in both directions, including closed seams.
    const grade = ds * (local ? 0.26 : 0.215);
    for (let pass = 0; pass < (curve.closed ? 2 : 1); pass++) {
      for (let i = 1; i < deck.length; i++) deck[i].y = Math.max(deck[i].y, deck[i - 1].y - grade);
      if (curve.closed) deck[0].y = Math.max(deck[0].y, deck.at(-1).y - grade);
      for (let i = deck.length - 2; i >= 0; i--) deck[i].y = Math.max(deck[i].y, deck[i + 1].y - grade);
      if (curve.closed) deck.at(-1).y = Math.max(deck.at(-1).y, deck[0].y - grade);
    }
    if (!curve.closed && h) {
      // End the non-loop viaducts with sloped abutments at street level.
      for (const a of deck) a.y = Math.min(a.y, a.land + 0.072 + 0.24 * Math.min(a.s, length - a.s));
    }
    // Round the vertical crests, keeping the minimum clearance envelope.
    if (h)
      for (let pass = 0; pass < 4; pass++) {
        const ys = deck.map((a) => a.y),
          N = ys.length;
        for (let i = curve.closed ? 0 : 1; i < (curve.closed ? N : N - 1); i++) {
          const a = deck[i],
            avg = (ys[(i + N - 1) % N] + 2 * ys[i] + ys[(i + 1) % N]) / 4;
          a.y = Math.max(a.land + 0.07, a.clear ? avg : Math.max(avg, ys[i] - 0.009));
        }
      }
    for (const a of deck) {
      const k = key(a.x, a.z);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(a);
      samples.push(a);
    }
    if (curve.closed) deck.push({ ...deck[0], s: length });
  }
  finishJunctions(routes, bins, nearby, key);
  return { routes, samples };
}

export function buildViaducts(heightAt) {
  const { routes, samples } = roadPlan(heightAt);
  const group = new T.Group(),
    xyz = [],
    uv = [],
    indices = [],
    spans = [],
    spec = [],
    parts = [],
    lights = [];
  // Cross section from the left parapet over the carriageway and back
  // along the soffit. w is a fraction of road width, y is in world units.
  const raised = [
    [-0.5, -0.145],
    [-0.5, 0.092],
    [-0.453, 0.092],
    [-0.436, 0],
    [0.436, 0],
    [0.453, 0.092],
    [0.5, 0.092],
    [0.5, -0.145],
    [0.337, -0.166],
    [0.29, -0.25],
    [-0.29, -0.25],
    [-0.337, -0.166],
  ];
  const flat = [
    [-0.5, -0.085],
    [-0.5, 0.019],
    [-0.404, 0.019],
    [-0.4, 0],
    [0.4, 0],
    [0.404, 0.019],
    [0.5, 0.019],
    [0.5, -0.085],
  ];
  for (const { id, h, width, curve, deck } of routes) {
    const prof = h ? raised : flat,
      ring = prof.length,
      start = xyz.length / 3;
    const ends = T.ShapeUtils.triangulateShape(
      prof.map(([x, y]) => new T.Vector2(x, y)),
      [],
    );
    let last = -2;
    for (let i = 0; i < deck.length; i++) {
      const a = deck[i],
        { x, z, y, nx, nz, s } = a;
      if (i % 20 === 0) spans.push({ start: indices.length, outline: [] });
      const approach = id === paths.length && s < 12.35;
      const rise = Math.min(1, Math.max(0.26, (y - a.land) * 1.6));
      for (let k = 0; k < ring; k++) {
        const [u, v] = prof[k];
        // Drop the parapet at a merge. Leave the underside continuous.
        const edge = u < 0 ? a.left : a.right;
        xyz.push(
          x + nx * u * width,
          y + v * rise * (v > 0 ? (approach ? 0.11 : 1) * (1 - 0.97 * edge) : 1),
          z + nz * u * width,
        );
        uv.push(u, s);
        spec.push(v, h ? 1 : 0, edge);
        if (i) {
          const off = start + (i - 1) * ring,
            b = off + k,
            c = off + ((k + 1) % ring);
          indices.push(b, b + ring, c, c, b + ring, c + ring);
          // The distant section keeps the asphalt vertices and outside
          // walls. Omit soffits and join the two bevels on each kerb.
          const to = k === 1 ? 3 : k === 3 ? 4 : k === 4 ? 6 : h && (k === 0 || k === 6) ? k + 1 : 0;
          if (to) {
            const edge = off + to;
            spans.at(-1).outline.push(b, b + ring, edge, edge, b + ring, edge + ring);
          }
        }
      }
      if (!curve.closed && (!i || i === deck.length - 1)) {
        const off = start + i * ring;
        for (const [a, b, c] of ends) {
          const face = [off + a, off + (i ? c : b), off + (i ? b : c)];
          indices.push(...face);
          spans.at(-1).outline.push(...face);
        }
      }
      spans.at(-1).end = indices.length;
      const rot = Math.atan2(-nz, nx);
      if (
        h &&
        a.clear &&
        y - a.land > 0.48 &&
        s - last > 3.32 &&
        (id !== paths.length || x > -26 || x < -53)
      ) {
        last = s;
        const bottom = a.land - 0.16,
          cap = y - 0.24 * rise;
        parts.push(
          [x, (cap + bottom) / 2, z, 0.24 * width, cap - bottom, 0.26, rot],
          [x, cap - 0.033, z, 0.77 * width, 0.128, 0.31, rot],
          [x, a.land + 0.046, z, 0.47 * width, 0.18, 0.45, rot],
        );
      }
      if (!approach && !a.junction && i % (h ? 7 : 5) === 3 && (h || id % 3 !== 0)) {
        const f = (i % 2 ? 1 : -1) * width * 0.479;
        parts.push(
          [x + nx * f, y + 0.231, z + nz * f, 0.024, 0.501, 0.024, rot],
          [x + nx * f * 0.887, y + 0.49, z + nz * f * 0.887, width * 0.188, 0.027, 0.037, rot],
        );
        lights.push([x + nx * f * 0.79, y + 0.481, z + nz * f, width * 0.147, 0.026, 0.053, rot]);
      }
    }
  }
  // Morro Rock span. Anchor every stay on the actual curved edge of the
  // carriageway, including the first pylon where the NCX ramp changes grade.
  const span = routes.find((r) => r.id === paths.length);
  const pierAt = (x) => span.deck.findIndex((p) => p.x >= x);
  const up = new T.Vector3(0, 1, 0);
  for (const x0 of [-46.3, -39.55, -32.8]) {
    const index = pierAt(x0),
      p = span.deck[index],
      yaw = Math.atan2(-p.nz, p.nx);
    const tower = p.y + 3.65;
    parts.push(
      [p.x, tower, p.z, 1.885, 0.203, 0.244, yaw],
      [p.x, p.y - 0.167, p.z, 1.831, 0.183, 0.273, yaw],
    );
    for (const s of [-1, 1]) {
      const x = p.x + p.nx * s * 0.827,
        z = p.z + p.nz * s * 0.827;
      parts.push(
        [x, (tower - 0.102) / 2, z, 0.217, tower + 0.197, 0.312, yaw],
        [x, 0.119, z, 0.426, 0.251, 0.556, yaw],
        [x, tower - 0.207, z, 0.271, 0.181, 0.35, yaw],
      );
      lights.push([x, tower + 0.132, z, 0.126, 0.086, 0.179, yaw]);
      for (const dir of [-1, 1])
        for (let i = 1; i <= 5; i++) {
          const a = span.deck[index + i * dir];
          const from = new T.Vector3(x, tower - 0.377 - (5 - i) * 0.269, z);
          const to = new T.Vector3(a.x + s * a.nx * 0.633, a.y + 0.082, a.z + s * a.nz * 0.633);
          const center = from.clone().lerp(to, 0.5),
            delta = to.clone().sub(from),
            len = delta.length();
          const q = new T.Quaternion().setFromUnitVectors(up, delta.normalize());
          parts.push([center.x, center.y, center.z, 0.035, len + 0.012, 0.035, q]);
          parts.push([to.x, to.y, to.z, 0.115, 0.132, 0.093, Math.atan2(-a.nz, a.nx)]);
        }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute("profile", new T.Float32BufferAttribute(spec, 3));
  geo.setIndex(indices);
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { ...surfaceUniforms(), uPresentation: { value: 1 } },
    vertexShader: `
 attribute vec3 profile;
 varying float vJoin;
 varying vec2 vRoad,vLevel;
 varying vec3 vWorld;
 void main(){
  vRoad=uv;vLevel=profile.xy;vJoin=profile.z;
  vec4 p=modelMatrix*vec4(position,1.);vWorld=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
 }`,
    fragmentShader: `
 ${surfaceGLSL}
 varying float vJoin;
 varying vec2 vRoad,vLevel;
 varying vec3 vWorld;
 uniform float uPresentation;
 float band(float a,float b,float w){return 1.-smoothstep(b-w,b+w,a);}
 // Integrate a stripe against a one-pixel tent. Evaluating a single edge
 // at abs(x) leaves half-intensity sparks when a line is thinner than a pixel.
 float edgeIntegral(float x){
  float t=clamp(x,-1.,1.);
  return .5+t*(1.-.5*abs(t));
 }
 float paint(float x,float halfWidth,float radius){
  return edgeIntegral((x+halfWidth)/radius)-edgeIntegral((x-halfWidth)/radius);
 }
 // Integral of a periodic mark, including partial repeats at both pixel edges.
 float repeatIntegral(float x,float duty){
  return floor(x)*duty+min(fract(x),duty);
 }
 float repeats(float x,float duty,float footprint){
  float w=max(.001,footprint);
  float a=fract(x)-.5*w;
  return clamp((repeatIntegral(a+w,duty)-repeatIntegral(a,duty))/w,0.,1.);
 }
 void main(){
  float u=vRoad.x, a=abs(u), s=vRoad.y, high=vLevel.y;
  float du=length(vec2(dFdx(u),dFdy(u))), ds=fwidth(s);
  float radius=clamp(du*mix(.65,1.15,smoothstep(.008,.08,du)),.0005,.8);
  float fw=clamp(fwidth(u)*.5,.001,.22);
  float dash=paint(a-.213,.008,radius)*repeats(s*1.63+.5,.5,ds*1.63)*(1.-smoothstep(.028,.13,fw));
  bool night=uPresentation>1.5;
  vec3 neon=night?vec3(1.,.34,.048):vec3(1.,.18,.06);
  vec3 base=night?vec3(.037,.045,.069):vec3(.048,.089,.133);
  vec3 col=base*(.67+.33*high);
  float curb=paint(a-mix(.379,.401,high),.012,radius);
  float median=paint(u-.017,.009,radius)+paint(u+.017,.009,radius);
  float barrier=smoothstep(.401+.036*high-fw,.401+.036*high+fw,a);
  vec3 N=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  float light=.49+.46*dot(N,normalize(vec3(-.5,.77,.42)));
  // Preserve the luminous route at overview scale without thickening
  // the mesh or brightening the asphalt and markings at street level.
  float halo=1.+.68*smoothstep(.04,.19,du);
  col+=neon*(median*.59+curb*.7)*halo+vec3(.5,.62,.7)*dash;
  col=mix(col,vec3(.116,.16,.22)*light,barrier);
  float edge=smoothstep(.448-fw,.46+fw,a);
  col+=neon*(edge*high*.52+.058*exp(-abs(a-.436)*15.));
  // A quiet through line survives a merge. Stop the outer stripe and
  // open the handrail without making a pair of black bars on the asphalt.
  float opening=smoothstep(.15,.83,vJoin);
  vec3 junction=base*(.84+.16*high)+neon*median*.38*halo+vec3(.39,.5,.56)*dash*.54;
  col=mix(col,junction,opening);
  float nearWeight=1.-smoothstep(25.,96.,distance(cameraPosition,vWorld));
  vec4 grain=texture2D(uRelief,vWorld.xz*.84);
  float tread=exp(-pow(abs(abs(a-.215)-.092)*28.,2.));
  col*=1.-nearWeight*(.29*tread+.21*grain.a);
  // Drainage grates along the shoulder and transverse expansion joints.
  float seam=mix(1.-smoothstep(.0,.009,abs(fract(s*.32)-.5)),
                 repeats(s*.32+.5045,.009,ds*.32),smoothstep(.005,.03,ds));
  float grate=paint(a-.3955,.0355,radius)*repeats(s*1.65+.19,.19,ds*1.65)*repeats(s*22.+.6,.6,ds*22.);
  col*=1.-(.22*seam+.71*grate)*nearWeight;
  {
    vec2 sampleXZ=vWorld.xz;
    float patchMask=texture2D(uRelief,sampleXZ*.34+vec2(.31,.1)).a;
    float pooled=smoothstep(.48,.69,patchMask+.14*smoothstep(.29,.39,a));
    float seamDust=repeats(s*.221+.063,.126,ds*.221)*smoothstep(.245-fw,.245+fw,a);
    float stripe=smoothstep(.45,.9,grain.b);
    vec3 flooded=damp(vWorld,col,nearWeight*(night?.96:.28),1.);
    col=mix(col,flooded,(.34+.66*pooled)*(1.-.56*tread));
    col*=1.+(.16*(stripe-.5)-.16*seamDust)*nearWeight;
    col*=.36+.64*uPower;
  }

  if(vLevel.x<-.001){
    float side=band(abs(vLevel.x+.077),.018,clamp(fwidth(vLevel.x),.002,.04));
    float bracket=1.-smoothstep(.023,.055+fw*.02,abs(fract(s*1.37)-.5));
    col=vec3(.068,.102,.136)*light+vec3(.05,.46,.58)*side*high;
    col*=1.-bracket*.67;
    col+=vec3(.022,.035,.065)*grain.a;
    col*=.51+.49*smoothstep(-.24,-.11,vLevel.x);
  }
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
  });
  const surface = new T.Mesh(geo, material);
  group.add(surface);
  const update = deckView(surface, spans);
  const beam = new T.BoxGeometry(),
    dummy = new T.Object3D();
  for (const [data, color] of [
    [parts, 0x405365],
    [lights, 0xffdb94],
  ]) {
    const mat =
      data === lights
        ? new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
        : new T.MeshStandardMaterial({ color: 0x788b9f, roughness: 0.7, metalness: 0.18 });
    const mesh = new T.InstancedMesh(beam, mat, data.length);
    data.forEach(([x, y, z, w, h, d, r], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, d);
      if (typeof r === "number") dummy.rotation.set(0, r, 0);
      else dummy.quaternion.copy(r);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (data === lights) mesh.setColorAt(i, new T.Color(x > 14 && z < 14 ? 0xb7ecff : 0xffdda3));
    });
    group.add(mesh);
  }
  return {
    group,
    samples,
    routes,
    parts,
    lights,
    update,
    applyDistrictPalette() {},
    dispose() {
      for (const node of group.children) {
        if (node.isInstancedMesh) node.dispose();
        node.material.dispose();
      }
      geo.dispose();
      beam.dispose();
    },
  };
}
