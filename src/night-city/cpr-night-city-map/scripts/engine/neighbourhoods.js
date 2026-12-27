import { STREET_MESH } from "../data/street-mesh.js";
import { DISTRICT_MESH } from "../data/district-mesh.js";
import { pixelToWorld } from "./coords.js";
import { createSeededRng } from "./city-textures.js";
import { combineLandmarks } from "./batch.js";

// All dimensions in the local horizontal frame of the landmark, with Y up.
// Registration of each reserved lot happens before the general infill pass.
export function addNeighbourhoods(T, root, dm, exclusions, importMesh) {
  const rng = createSeededRng(207754);
  function at(px, py, r = 0, turn = 0, parent = root) {
    const g = new T.Group(),
      p = pixelToWorld(px, py);
    g.position.set(p.x, 0, p.z);
    g.rotation.y = turn;
    parent.add(g);
    if (r) exclusions.push({ ...p, radius: r });
    return g;
  }
  function ink(color) {
    const mat = new T.MeshBasicMaterial({ color, toneMapped: false });
    mat.userData.detail = true;
    return mat;
  }
  const aqua = ink(0x43ffd4),
    blue = ink(0x3288ff),
    gold = ink(0xffaf35),
    red = ink(0xff3146),
    rust = ink(0x9f4b39),
    leaf = ink(0x227367),
    darkLeaf = ink(0x104536),
    pink = ink(0xff3896),
    white = ink(0xc9f0ff),
    cream = ink(0xc38f66);
  // Keep luminous signage unlit. Paint and vegetation catch a directional
  // key and a cool backlight even without dynamic lights in economy mode.
  for (const mat of [cream, rust, leaf, darkLeaf]) {
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec3 vPaint;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
       #include <begin_vertex>
       vec3 n=normalize(mat3(modelMatrix)*normal);
       float sun=max(0.,dot(n,normalize(vec3(-.69,.75,.56))));
       float sky=max(0.,dot(n,normalize(vec3(.85,.21,-.5))));
       vPaint=vec3(.32,.33,.41)+vec3(.79,.71,.65)*sun+vec3(.13,.25,.38)*sky;
     `,
        );
      shader.fragmentShader =
        "varying vec3 vPaint;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n diffuseColor.rgb*=vPaint;",
        );
    };
  }
  const accent = { aqua, blue, gold, red, rust, leaf };
  function put(g, geo, mat, x = 0, y = 0, z = 0, a = 0) {
    const m = new T.Mesh(geo, mat);
    g.add(m);
    m.position.set(x, y, z);
    m.rotation.y = a;
    return m;
  }
  const box = (g, m, x, y, z, w, h, d, a = 0) => put(g, new T.BoxGeometry(w, h, d), m, x, y, z, a);
  const tube = (g, m, x, y, z, r, h, n = 12, t = r) => put(g, new T.CylinderGeometry(t, r, h, n), m, x, y, z);
  function line(g, m, p, q, w, d = w) {
    const a = new T.Vector3(...p),
      b = new T.Vector3(...q),
      v = b.clone().sub(a);
    const piece = box(g, m, 0, 0, 0, w, v.length(), d);
    piece.position.lerpVectors(a, b, 0.5);
    piece.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
  }
  function ring(g, m, x, y, z, r, w, h, n = 48) {
    const path = new T.Shape();
    path.absarc(0, 0, r, 0, Math.PI * 2, false);
    const hole = new T.Path();
    hole.absarc(0, 0, r - w, 0, Math.PI * 2, true);
    path.holes.push(hole);
    const geom = new T.ExtrudeGeometry(path, { depth: h, bevelEnabled: false, curveSegments: n / 2 });
    geom.rotateX(-Math.PI / 2);
    put(g, geom, m, x, y, z);
  }
  function sign(g, title, color, x, y, z, w, h, angle = 0, vertical = false) {
    const canvas = document.createElement("canvas");
    canvas.width = vertical ? 128 : 768;
    canvas.height = vertical ? 768 : 160;
    const c = canvas.getContext("2d");
    c.fillStyle = "#091322";
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.strokeStyle = color;
    c.lineWidth = 6;
    c.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    c.font = '900 115px "Segoe UI", Arial, sans-serif';
    if (vertical)
      Array.from(title).forEach((t, i) => c.fillText(t, 64, ((i + 0.5) * 768) / title.length, 104));
    else c.fillText(title, 384, 76, 711);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    put(g, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, toneMapped: false }), x, y, z, angle);
  }
  function palm(g, x, y, z, h) {
    const plant = new T.Group();
    plant.position.set(x, y, z);
    plant.rotation.y = Math.sin(x * 13 + z * 7) * Math.PI;
    // The landmark importer uses millimetres. Street props use tenths of a millimetre.
    plant.scale.setScalar(h / 14.2);
    g.add(plant);
    importMesh(T, plant, STREET_MESH.palm, { rust, leaf: darkLeaf, steel: leaf });
  }
  function tree(g, x, y, z, h) {
    const m = put(
      g,
      new T.IcosahedronGeometry(h * 0.289, 1),
      rng() > 0.45 ? darkLeaf : leaf,
      x,
      y + h * 0.68,
      z,
    );
    m.scale.y = 1.11;
    for (let i = 0; i < 5; i++) {
      const a = i * 2.39 + h * 7.71,
        dx = Math.sin(a) * h * 0.179,
        dz = Math.cos(a) * h * 0.179;
      const y1 = y + h * (0.525 + i * 0.078);
      line(g, rust, [x, y + h * 0.315, z], [x + dx, y1, z + dz], h * 0.024);
      const leafage = put(
        g,
        new T.IcosahedronGeometry(h * (0.177 + 0.039 * Math.cos(i * 3)), 0),
        i % 2 ? darkLeaf : leaf,
        x + dx,
        y1,
        z + dz,
        a,
      );
      leafage.scale.set(1.09, 1.27, 0.867);
    }
    m.rotation.y = rng() * 3;
    tube(g, rust, x, y + 0.26 * h, z, h * 0.064, h * 0.51, 5);
  }
  const tau = Math.PI * 2;
  // Watson. The circular bazaar has an open center and independent arcades.
  {
    const m = dm.watson,
      g = at(1464, 453, 3.4);
    tube(g, m.darkMetal, 0, 0.135, 0, 2.88, 0.27, 36);
    for (let tier = 0; tier < 3; tier++) {
      const r = 2.61 - tier * 0.36,
        base = 0.27 + tier * 0.67;
      ring(g, m.steel, 0, base, 0, r + 0.12, 0.96, 0.095);
      for (let k = 0; k < 19; k++) {
        if ((k + 4 * tier) % 10 === 0) continue;
        const a = (tau * k) / 19,
          x = Math.sin(a),
          z = Math.cos(a),
          w = 0.26 * r,
          lit = [gold, pink, aqua, red][(k + tier) % 4];
        box(g, m.obsidian, x * (r - 0.41), base + 0.34, z * (r - 0.41), w, 0.52, 0.62, a);
        box(
          g,
          k % 3 ? rust : m.steel,
          x * (r - 0.29),
          base + 0.592,
          z * (r - 0.29),
          w + 0.021,
          0.094,
          0.92,
          a,
        );
        box(g, lit, x * (r + 0.18), base + 0.51, z * (r + 0.18), w * 0.81, 0.095, 0.044, a);
      }
    }
    tube(g, m.darkMetal, 0, 1.52, 0, 0.31, 3);
    for (let i = 0; i < 4; i++) ring(g, i % 2 ? red : aqua, 0, 2.56 + i * 0.17, 0, 0.65, 0.1, 0.085, 24);
    sign(g, "KABUKI", "#ff5a9a", 0, 1.31, 2.56, 2.27, 0.46);
    // Staggered service cores and stacked dwellings above the market.
    const terraces = at(1459, 353, 3.4, 0.16);
    box(terraces, m.darkMetal, 0, 0.61, 0, 4.35, 1.22, 3.49);
    for (const side of [-1, 1]) {
      const x = side * 1.14,
        levels = side > 0 ? 6 : 9;
      box(terraces, m.steel, x, 1.14 + 0.36 * levels, -0.37, 0.78, 0.74 * levels, 1.97);
      for (let j = 0; j < levels; j++) {
        const a = x + 0.18 * Math.sin(j * 2.35),
          y = 1.23 + j * 0.698;
        box(terraces, m.concrete, a, y + 0.297, 0.22, 1.84, 0.606, 2.38);
        box(terraces, m.obsidian, a, y + 0.272, 1.441, 1.52, 0.371, 0.12);
        box(terraces, m.darkMetal, a, y + 0.637, 0.244, 1.99, 0.127, 2.71);
        if ((j + side) % 3 === 0)
          box(terraces, side > 0 ? pink : aqua, a, y + 0.123, 1.537, 1.42, 0.067, 0.042);
      }
    }
    for (const level of [2.28, 4.32]) box(terraces, m.steel, 0, level, -0.62, 2.31, 0.45, 0.83);
    box(terraces, m.darkMetal, -1.14, 7.83, -0.4, 1.44, 0.47, 1.82);
    tube(terraces, m.steel, -1.22, 8.514, -0.63, 0.042, 1.37, 6);
    tube(terraces, red, -1.22, 9.23, -0.63, 0.069, 0.092, 6);
    // Northside gantry cranes and cargo stacked along the docks.
    for (let i = 0; i < 3; i++) {
      const pier = at(988 + i * 39, 183 - i * 28, 2.77, -0.63);
      box(pier, m.darkMetal, 0, 0.1, 0, 3.95, 0.23, 5.25);
      for (const side of [-1, 1]) {
        for (const z of [-1, 1])
          line(pier, rust, [side * 1.41, 0.2, z * 1.27], [side * 0.89, 3.99, z * 0.59], 0.13);
        box(pier, gold, side * 0.89, 3.96, -1.59, 0.094, 0.137, 6.64);
        line(pier, m.steel, [side * 0.89, 3.98, -4.88], [side * 0.89, 5.28, 0.25], 0.045);
        line(pier, rust, [side * 0.89, 3.96, 0.21], [side * 0.89, 5.3, 0.21], 0.12);
      }
      box(pier, m.steel, 0, 4, 0.02, 2.74, 0.44, 1.27);
      for (let k = 0; k < 8; k++)
        box(
          pier,
          [cream, m.steel, rust, m.darkMetal][(k + i + Math.floor(k / 4)) % 4],
          ((k % 4) - 1.5) * 0.81,
          0.476 + 0.505 * Math.floor(k / 4),
          1.6,
          0.795,
          0.5,
          1.39,
        );
    }
  }
  // The center of Corpo Plaza is a garden and a luminous circular
  // memorial. Corporate HQ is outside the ring to its north.
  {
    const g = at(1344, 776, 4.59),
      m = dm["city-center"];
    tube(g, m.darkMetal, 0, 0.15, 0, 4.48, 0.3, 64);
    ring(g, m.concrete, 0, 0.3, 0, 4.33, 1.27, 0.13);
    ring(g, darkLeaf, 0, 0.429, 0, 4.19, 0.67, 0.086);
    ring(g, aqua, 0, 0.416, 0, 3.16, 0.056, 0.031);
    tube(g, m.obsidian, 0, 0.336, 0, 2.91, 0.198, 56);
    for (let i = 0; i < 3; i++) ring(g, blue, 0, 0.441, 0, 1.15 + i * 0.473, 0.022, 0.021);
    for (let i = 0; i < 36; i++) {
      const a = (tau * i) / 36,
        x = Math.sin(a),
        z = Math.cos(a);
      if (i % 9) tree(g, x * 3.86, 0.51, z * 3.86, 0.42 + rng() * 0.38);
      else box(g, m.steel, x * 3.72, 0.51, z * 3.72, 0.59, 0.16, 1.66, a);
    }
    for (let s of [-1, 1]) {
      const koi = new T.Group();
      koi.position.set(s * 0.22, 1.28 + 0.46 * s, 1.55 * s);
      koi.rotation.y = s > 0 ? -0.3 : Math.PI - 0.3;
      koi.rotation.z = 0.19;
      koi.scale.setScalar(1.34);
      g.add(koi);
      importMesh(
        T,
        koi,
        DISTRICT_MESH.koi,
        s > 0 ? accent : { ...accent, aqua: gold, blue: red, gold: white },
      );
    }
  }
  // Westbrook, blossom garden, gate and overhanging tiled roofs.
  {
    const g = at(1665, 578, 2.1),
      m = dm.westbrook;
    tube(g, m.darkMetal, 0, 0.105, 0, 1.74, 0.21, 12);
    for (let i = 0; i < 3; i++) {
      const r = 1.36 - 0.21 * i,
        y = 0.22 + i * 1.05;
      box(g, m.obsidian, 0, y + 0.38, 0, r * 1.03, 0.82, r * 1.03);
      for (const u of [-1, 1])
        for (const v of [-1, 1]) box(g, rust, u * r * 0.51, y + 0.4, v * r * 0.51, 0.084, 0.817, 0.084);
      tube(g, m.darkMetal, 0, y + 0.89, 0, r, 0.353, 4, 0.44 * r).rotation.y = Math.PI / 4;
      tube(g, red, 0, y + 0.71, 0, r + 0.01, 0.054, 4).rotation.y = Math.PI / 4;
    }
    tube(g, gold, 0, 3.71, 0, 0.084, 0.74, 6, 0.008);
    for (const s of [-1, 1]) box(g, red, s * 0.61, 0.82, 1.41, 0.135, 1.57, 0.14);
    box(g, red, 0, 1.46, 1.41, 1.68, 0.105, 0.15);
    box(g, m.darkMetal, 0, 1.67, 1.41, 2.01, 0.14, 0.26);
    const street = at(1576, 684);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = (i - 1.5) * 1.17;
        box(street, i % 2 ? red : pink, s * 0.967, 2.4, z, 0.061, 2.34, 0.092);
        for (let j = 0; j < 3; j++)
          tube(street, j === 1 ? gold : pink, s * 0.847, 1.95 + j * 0.36, z + 0.26, 0.069, 0.164, 8);
      }
    }
    sign(street, "JIG-JIG ST", "#ff49a9", 0, 2.38, 3.448, 1.94, 0.396);
  }

  // Heywood. A mission, courtyard bars, a landscaped park with water,
  // date palms and residential frontages at the edge of the Glen.
  {
    const m = dm.heywood,
      g = at(1365, 922, 3.55);
    const lawn = tube(g, darkLeaf, 0, 0.076, 0, 3.28, 0.15, 36);
    lawn.scale.z = 0.74;
    const pond = tube(g, m.obsidian, 0.3, 0.16, 0, 1.77, 0.066, 36);
    pond.scale.z = 0.56;
    for (let i = 0; i < 32; i++) {
      const a = (tau * i) / 32;
      if (i % 8)
        tree(
          g,
          Math.cos(a) * (2.2 + rng() * 0.6),
          0.14,
          Math.sin(a) * (1.26 + rng() * 0.62),
          0.65 + rng() * 0.73,
        );
    }
    box(g, m.steel, 0, 0.225, 0, 0.42, 0.092, 4.47, 0.35);
    for (let s of [-1, 1]) box(g, gold, s * 1.63, 0.196, 0, 0.078, 0.073, 0.68);
    const church = at(1222, 1018, 2.4, 0.15);
    box(church, m.concrete, 0, 0.88, 0, 1.82, 1.79, 3.05);
    for (let s of [-1, 1]) {
      const x = s * 0.86;
      box(church, rust, s * 0.475, 1.963, 0, 1.17, 0.145, 3.22).rotation.z = -s * 0.48;
      box(church, cream, x, 1.307, 1.25, 0.586, 2.63, 0.698);
      box(church, rust, x, 2.59, 1.25, 0.696, 0.12, 0.805);
      tube(church, m.darkMetal, x, 2.946, 1.25, 0.409, 0.663, 8, 0.048);
      box(church, m.darkMetal, x, 2.178, 1.612, 0.282, 0.515, 0.05);
      box(church, gold, x, 3.385, 1.25, 0.052, 0.418, 0.051);
      box(church, gold, x, 3.437, 1.25, 0.231, 0.05, 0.05);
      palm(church, x * 1.77, 0, 0.85, 1.94);
    }
    box(church, m.darkMetal, 0, 0.444, 1.53, 0.61, 0.919, 0.132);
    put(church, new T.TorusGeometry(0.245, 0.046, 5, 20), gold, 0, 1.52, 1.55);
    const bar = at(1277, 960, 2.04);
    box(bar, rust, 0, 0.941, 0, 2.95, 1.87, 1.99);
    box(bar, m.darkMetal, 0, 1.905, 0, 3.05, 0.166, 2.15);
    box(bar, m.obsidian, 0, 1.317, 1.01, 2.85, 0.669, 0.05);
    sign(bar, "EL COYOTE COJO", "#ffb438", 0, 0.89, 1.17, 2.81, 0.49);
    for (let k = -2; k <= 2; k++) box(bar, cream, k * 0.615, 0.402, 1.02, 0.101, 0.81, 0.149);
  }
  // Santo Domingo. Exposed process lines, tank farm, cooling towers,
  // refinery stacks and factory sheds on the Arroyo side.
  {
    const m = dm["santo-domingo"],
      g = at(1695, 1135, 4.19);
    box(g, m.darkMetal, 0, 0.127, 0, 6.42, 0.251, 5.09);
    for (let s of [-1, 1]) {
      const tower = new T.Group();
      tower.position.set(s * 1.63, 0.252, -0.69);
      if (s > 0) tower.scale.y = 0.817;
      g.add(tower);
      importMesh(T, tower, DISTRICT_MESH.stack, { ...m, ...accent });
      box(g, m.steel, s * 1.94, 0.691, 1.701, 2.26, 0.9, 1.45);
      for (let j = 0; j < 4; j++)
        box(g, m.darkMetal, s * 1.94 + (j - 1.5) * 0.51, 1.224, 1.73, 0.39, 0.189, 1.3);
      for (let j = 0; j < 3; j++) {
        const z = 1.36 + j * 0.396;
        line(g, j === 1 ? gold : rust, [-2.75, 1.53, z], [2.75, 1.53, z], 0.086);
        line(g, rust, [s * 2.75, 0.52, z], [s * 2.75, 1.55, z], 0.087);
      }
    }
    const factory = at(1788, 1021, 2.84);
    for (let i = -1; i <= 1; i++) {
      const r = 4.96 + 0.57 * i;
      tube(factory, m.steel, i * 1.16, r * 0.5, 0, 0.319, r, 12, 0.215);
      for (let j = 0; j < 4; j++)
        tube(factory, j % 2 ? white : rust, i * 1.16, r - 0.18 - 0.27 * j, 0, 0.248, 0.232);
      tube(factory, red, i * 1.16, r, 0, 0.23, 0.069);
      tube(factory, m.darkMetal, i * 1.16, 0.73, 1.4, 0.54, 1.47);
      tube(factory, gold, i * 1.16, 1.28, 1.4, 0.56, 0.05);
    }
    box(factory, m.concrete, 0, 0.385, -0.4, 4.6, 0.77, 2.26);
  }
  // Pacifica, abandoned coastal resort. A closed two-rail coaster follows
  // one continuous spline with paired legs under each trestle.
  {
    const m = dm.pacifica,
      g = at(1134, 1293, 4.46, -0.24);
    box(g, m.concrete, 0, 0.648, 0, 7.47, 1.29, 3.98);
    box(g, m.darkMetal, 0, 1.337, 0, 7.75, 0.12, 4.15);
    box(g, m.obsidian, 0, 1.783, 0, 5.93, 0.79, 3.37);
    box(g, m.steel, 0, 2.19, 0, 6.29, 0.134, 3.51);
    for (let i = -3; i <= 3; i++) box(g, rust, i * 0.96, 0.74, 2, 0.19, 1.44, 0.34);
    for (let j = -1; j <= 1; j++) box(g, m.darkMetal, j * 1.7, 2.365, 0, 1.39, 0.33, 1.82);
    sign(g, "GRAND IMPERIAL MALL", "#ffd492", 0, 1.698, 2.119, 5.03, 0.684);
    for (let s of [-1, 1]) palm(g, s * 3.026, 0, 2.56, 2.38);
    const hotel = at(1072, 1345, 3.29, -0.6);
    importMesh(T, hotel, DISTRICT_MESH.hotel, { ...m, ...accent });
    const pier = at(995, 1278, 4.5, -0.4);
    box(pier, m.darkMetal, 0, 0.184, 0.01, 4.91, 0.336, 10.15);
    const spline = new T.CatmullRomCurve3(
      [
        [-1, 1, 4.4],
        [-1.95, 1.9, 1.5],
        [-2, 4.62, -2.36],
        [-1.3, 4.32, -4.24],
        [0.25, 2.8, -4.6],
        [1.68, 1.5, -2.72],
        [1.71, 1.33, -0.9],
        [1.61, 2.87, 2.76],
        [0.91, 2.6, 4.05],
        [0.23, 1.66, 4.77],
      ].map((p) => new T.Vector3(...p)),
      true,
    );
    const rails = [[], []];
    for (let i = 0; i < 60; i++) {
      const p = spline.getPointAt(i / 60),
        v = spline.getTangentAt(i / 60);
      const a = new T.Vector3(v.z, 0, -v.x).normalize();
      for (let k = 0; k < 2; k++) {
        const end = p.clone().addScaledVector(a, k ? 0.216 : -0.216);
        rails[k].push(end);
        if (!(i % 3)) {
          const foot = end.clone().addScaledVector(a, k ? 0.23 : -0.23);
          foot.y = 0.31;
          line(pier, m.steel, foot.toArray(), end.toArray(), 0.077);
        }
      }
      line(pier, rust, rails[0][i].toArray(), rails[1][i].toArray(), 0.067);
    }
    for (const rail of rails)
      put(pier, new T.TubeGeometry(new T.CatmullRomCurve3(rail, true), 96, 0.055, 5, true), gold);
    for (let i = 0; i < 7; i++) palm(pier, 2.18, 0.34, 4.44 - i * 1.35, 1.12 + rng() * 0.79);
  }
  // Dogtown's glass pyramid, palm court and fortified street stalls.
  {
    const g = at(1419, 1215, 3.55, -0.11),
      m = dm.dogtown;
    importMesh(T, g, DISTRICT_MESH.hearts, { ...m, ...accent });
    sign(g, "HEAVY HEARTS", "#55ffcc", 0, 1.17, 2.657, 2.046, 0.36);
    for (const s of [-1, 1]) {
      palm(g, s * 1.87, 0, 2.65, 1.59);
      box(g, m.steel, s * 1.38, 0.68, 2.69, 0.2, 1.36, 0.2);
      box(g, aqua, s * 1.38, 1.43, 2.69, 0.21, 0.17, 0.21);
    }
  }
  // NCX, swept departure hall and lighted cross-runways around the pad.
  {
    const g = at(601, 640),
      m = dm["morro-rock"];
    const apron = at(646, 588);
    ring(apron, m.steel, 0, 0.115, 0, 3.8, 1.77, 0.154, 32);
    ring(apron, gold, 0, 0.275, 0, 3.55, 0.059, 0.028);
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12;
      box(apron, blue, 3.18 * Math.cos(a), 0.28, 3.18 * Math.sin(a), 0.23, 0.062, 0.1, -a);
    }
    // The hangars share the new parcel kit and the apron clearance check.
    for (const [a, w, d] of [
      [0.552, 29, 1.95],
      [-0.99, 23, 1.6],
    ]) {
      const lane = new T.Group();
      lane.rotation.y = a;
      lane.position.y = a < 0 ? 0.009 : 0;
      g.add(lane);
      box(lane, m.darkMetal, 0, 0.057, 0, w, 0.11, d);
      for (let s of [-1, 1]) {
        box(lane, white, 0, 0.125, s * d * 0.457, w, 0.021, 0.027);
        for (let i = 0; i < 21; i++)
          box(lane, blue, (i - 10) * w * 0.048, 0.142, s * d * 0.51, 0.17, 0.066, 0.085);
        for (let k = -2; k <= 2; k++)
          box(lane, white, s * (w * 0.5 - 0.85), 0.128, k * 0.22, 0.83, 0.021, 0.068);
      }
      for (let i = -8; i < 9; i++) box(lane, white, (i * w) / 18, 0.13, 0, 0.64, 0.028, 0.041);
    }
    const terminal = at(779, 663, 5, -0.14);
    box(terminal, m.darkMetal, 0, 0.044, 0.044, 10.05, 0.092, 6.324);
    for (let i = -1; i <= 1; i++) {
      box(terminal, m.steel, i * 2.9, 0.86, -4.076, 0.64, 0.642, 3.76);
      box(terminal, m.obsidian, i * 2.9, 0.86, -5.95, 1.313, 0.86, 1.56);
      box(terminal, white, i * 2.9, 1.31, -5.95, 0.672, 0.043, 0.757);
    }
    box(terminal, m.obsidian, 0, 1.12, 0, 7.84, 2.23, 4.89);
    box(terminal, m.steel, 0, 0.36, 0, 8.6, 0.72, 5.16);
    box(terminal, m.darkMetal, 0, 2.247, 0, 8.29, 0.105, 5.52);
    for (let i = -5; i <= 5; i++) {
      const z = Math.abs(i) * 0.27;
      box(terminal, m.steel, i * 0.768, 2.37, 0, 0.723, 0.219, 5.65 + z);
      box(terminal, aqua, i * 0.768, 2.32, 2.85 + z * 0.5, 0.694, 0.065, 0.09);
    }
    sign(terminal, "NCX   ORBITAL AIR", "#94eeff", 0, 1.57, 2.48, 6.27, 1.166);
    tube(terminal, m.darkMetal, 3.11, 3.32, -0.87, 0.346, 6.63, 10, 0.23);
    tube(terminal, m.steel, 3.11, 6.53, -0.87, 0.32, 0.5, 10, 0.92);
    tube(terminal, m.obsidian, 3.11, 6.94, -0.87, 0.92, 0.35, 10, 1.066);
    tube(terminal, white, 3.11, 7.155, -0.87, 1.074, 0.089, 10);
    tube(terminal, red, 3.11, 7.47, -0.87, 0.068, 0.62, 5);
  }

  // Prepared after terrain creation so foothill villas and turbines sit
  // on the sampled terrain.
  return function landscape(heightAt, roadSamples = []) {
    function nearRoad(px, py, margin) {
      const { x, z } = pixelToWorld(px, py);
      return roadSamples.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (p.radius + margin) ** 2);
    }
    const terrainKit = new T.Group();
    function onHill(px, py, angle = 0) {
      const g = at(px, py, 0, angle, terrainKit);
      g.position.y = heightAt(g.position.x, g.position.z);
      return g;
    }
    const w = dm.westbrook,
      m = dm.badlands;
    let villaId = 0;
    for (const [x, y, a] of [
      [1849, 537, 0.47],
      [1892, 488, -0.6],
      [1853, 449, -0.42],
      [1796, 586, 0.9],
    ]) {
      const v = onHill(x, y, a);
      if (villaId % 2 === 1) {
        box(v, w.concrete, -1.45, 0.82, -0.76, 1.09, 1.79, 1.97);
        box(v, w.obsidian, -1.5, 1.84, -0.58, 1.176, 0.58, 1.97);
        box(v, w.steel, -1.5, 2.176, -0.58, 1.367, 0.139, 2.27);
      }
      if (villaId === 3 || villaId === 0) {
        tube(v, w.obsidian, 1.27, 0.85, -0.95, 0.743, 1.794, 12);
        tube(v, w.concrete, 1.27, 1.766, -0.95, 0.818, 0.128, 12);
      }
      villaId++;
      box(v, w.darkMetal, 0, -0.64, 0, 3.8, 1.52, 2.95);
      box(v, w.steel, 0, 0.219, 0.06, 4.11, 0.22, 3.32);
      box(v, w.obsidian, -0.52, 0.796, -0.33, 2.39, 0.94, 1.69);
      box(v, w.concrete, -0.48, 1.28, -0.38, 2.73, 0.19, 2.032);
      box(v, w.obsidian, 0.38, 1.761, -0.75, 2.066, 0.795, 1.06);
      box(v, w.steel, 0.39, 2.17, -0.754, 2.4, 0.136, 1.24);
      // Single water surface. The rim is built in the street-detail pass.
      palm(v, 1.529, 0.317, -0.198, 2);
      palm(v, -1.69, 0.314, 0.99, 1.39);
    }
    // Groups of hillside trees break up the road cut above Charter Hill.
    for (const [x, y] of [
      [1940, 463],
      [1894, 568],
      [1932, 594],
      [1806, 446],
      [1810, 491],
      [1871, 524],
      [1868, 395],
    ]) {
      for (let j = 0; j < 9; j++) {
        const px = x + (rng() - 0.5) * 24,
          py = y + (rng() - 0.5) * 26;
        if (nearRoad(px, py, 0.48)) continue;
        const treeSite = onHill(px, py);
        tree(treeSite, 0, -0.093, 0, 0.77 + rng() * 0.94);
      }
    }
    // Anchor each northern solar array to the canyon slope.
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        const rack = onHill(2222 + i * 18.5, 221.5 + j * 13.5, -0.22);
        box(rack, m.solarSecondary, 0, 0.29, 0, 1.4, 0.102, 0.95).rotation.x = 0.23;
        box(rack, m.steel, 0, -0.045, 0, 0.2, 0.569, 0.23);
      }
    // The wind corridor is separated from the photovoltaic fields.
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 5; i++) {
        const g = onHill(
          2138 + i * 78 + j * 17,
          1009 + j * 60 - i * 8 + (j === 0 && i >= 3 ? 17 : 0),
          -0.25 + rng() * 0.3,
        );
        const h = 4.5 + rng() * 1.38;
        tube(g, m.steel, 0, (h - 0.51) / 2, 0, 0.19, h + 0.51, 8, 0.071);
        box(g, m.steel, 0, h, -0.1, 0.37, 0.354, 0.82);
        for (let k = 0; k < 3; k++) {
          const a = (tau * k) / 3 + i * 0.69 + j * 0.31;
          const blade = new T.Group();
          blade.position.set(0, h, 0.354);
          blade.rotation.z = a;
          g.add(blade);
          box(blade, white, 0, 1.092, 0, 0.141, 2.2, 0.056).rotation.z = 0.055;
          box(blade, rust, -0.067, 2.25, 0, 0.106, 0.23, 0.05);
        }
        put(g, new T.OctahedronGeometry(0.216), gold, 0, h, 0.38);
      }
    for (let i = 0; i < 9; i++) {
      const px = 1680 + (i % 3) * 36,
        py = 126 + Math.floor(i / 3) * 36;
      if (nearRoad(px, py, 1.11)) continue;
      const o = onHill(px, py, 0.32);
      for (let s of [-1, 1]) line(o, m.steel, [s * 0.481, -0.221, 0], [0, 1.485, 0], 0.109);
      box(o, rust, 0, 1.505, 0, 2.21, 0.144, 0.23).rotation.z = 0.24;
      box(o, m.steel, 1.09, 1.58, 0, 0.35, 0.74, 0.36).rotation.z = 0.24;
      box(o, m.steel, 1.07, 0.675, 0, 0.054, 1.467, 0.054);
    }
    const inn = onHill(2308, 919, 1.09);
    box(inn, m.concrete, 0, -0.34, 0, 6.45, 0.99, 3.7);
    box(inn, m.obsidian, 0, 0.91, -0.62, 6.08, 1.52, 1.81);
    box(inn, rust, 0, 1.74, -0.49, 6.34, 0.156, 2.26);
    box(inn, m.steel, -2.61, 1.65, 1.4, 0.17, 3.33, 0.16);
    box(inn, gold, 0, 1.57, 0.356, 6.13, 0.062, 0.074);
    for (let j = -3; j <= 3; j++) box(inn, cream, j * 0.93, 0.885, 0.465, 0.083, 1.495, 0.151);
    sign(inn, "SUNSET MOTEL", "#ffb04a", -2.61, 3.13, 1.59, 3.56, 0.86);
    sign(inn, "SUNSET MOTEL", "#ffb04a", -2.61, 3.13, 1.38, 3.56, 0.86, Math.PI);
    combineLandmarks({ group: terrainKit, animatedParts: [] });
    root.add(terrainKit);
  };
}
