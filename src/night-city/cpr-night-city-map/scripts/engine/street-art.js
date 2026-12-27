import * as T from "../../vendor/three.module.min.js";

// Each slot is 512 x 256. The lower quarter holds 16 upright blade signs.
// The graphics are authored here in vector paths, independent of OS assets.
const ads = [
  // Name, line, phosphor, ink, motif
  ["CHROME", "A NEW PAIR OF EYES", "#60faff", "#083453", 0],
  ["NOCTURNE", "THE CITY IS YOURS", "#ffc659", "#1d1438", 1],
  ["VECTOR", "STAY IN MOTION", "#ff474c", "#3a0c19", 2],
  ["ORBITAL", "FIRST CLASS   /   LUNA", "#8ed8ff", "#09225c", 3],
  ["KABUKI", "NIGHT MARKET", "#fb4465", "#381141", 4],
  ["HOT RAMEN", "24 H   /   NOODLE BAR", "#ff7839", "#451424", 5],
  ["RIPPER", "WALK IN   •   CLINIC", "#50ffdd", "#042827", 6],
  ["BYTE", "TASTE THE STATIC", "#faff25", "#2c1147", 7],
  ["KITSUNE", "TONIGHT   /   LIVE", "#ff3798", "#410547", 4],
  ["SYNAPSE", "BRAINDANCE   +   AUDIO", "#b087ff", "#26076a", 0],
  ["AFTERGLOW", "RIDE THE WAVE", "#00f5ff", "#39236e", 1],
  ["POP!", "PEACH  /  ULTRA", "#ff628d", "#4d0b32", 7],
  ["DEL SOL", "CERVEZA   •   HELADA", "#ffc63b", "#4b1116", 7],
  ["SANTA LUZ", "HECHO EN HEYWOOD", "#ff562d", "#441536", 1],
  ["COYOTE", "BAR   /   ABIERTO", "#ffb046", "#3b1320", 4],
  ["LA NOCHE", "MÚSICA   EN   VIVO", "#fd4679", "#25133a", 2],
  ["TURBINE", "POWER   /   GRID  06", "#ff9f31", "#322024", 2],
  ["DANGER", "HIGH VOLTAGE", "#f4cd42", "#2b2427", 6],
  ["TORQUE", "MOTORS  •  SERVICE", "#f04535", "#252441", 2],
  ["SURF CITY", "THE PACIFICA RESORT", "#54fcf1", "#3b285f", 1],
  ["PACIFICA", "CHECK IN   /   STAY LATE", "#ff9182", "#35213a", 3],
  ["BLACKOUT", "NO RULES   /   FULL POWER", "#ff4924", "#370c0c", 7],
  ["SAPPHIRE", "ABOVE IT ALL", "#4dc2ff", "#11165f", 3],
  ["SUNSET", "FUEL   /   FOOD   /   BEDS", "#ffa747", "#432125", 1],
];
const blades = [
  ["H O T E L", "#ffb02f"],
  ["C L U B", "#ff4097"],
  ["A U D I O", "#6cffff"],
  ["B A R", "#ff5e43"],
  ["S U S H I", "#ffac42"],
  ["B R A I N", "#a788ff"],
  ["S H O P", "#52ffb2"],
  ["L I V E", "#ff3d8d"],
  ["R A M E N", "#ff5955"],
  ["T A C O S", "#ffd355"],
  ["M E D", "#53fbff"],
  ["A U T O", "#ff922e"],
  ["E X I T", "#e4422f"],
  ["O P E N", "#65fcdf"],
  ["2 4 H", "#ff8835"],
  ["N C X", "#7fdffe"],
];
export const phosphor = (i) => (i < 24 ? ads[i][2] : blades[i - 24][1]);
export function slot(i) {
  // top-origin drawing surface, bottom-origin texture. Inset the UVs for filtering.
  const [x, y, w, h] =
    i < 24 ? [(i % 4) * 512, Math.floor(i / 4) * 256, 512, 256] : [(i - 24) * 128, 1536, 128, 512];
  return [(x + 4) / 2048, 1 - (y + h - 4) / 2048, (w - 8) / 2048, (h - 8) / 2048];
}

export function* paintAds() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  function rect(color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function poly(color, ...points) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fill();
  }
  function ring(color, x, y, r, t = 0) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (t) {
      c.lineWidth = t;
      c.strokeStyle = color;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function txt(str, x, y, size, color, w, font = "900") {
    c.fillStyle = color;
    c.font = font + " " + size + 'px "Arial Black","Segoe UI",sans-serif';
    c.fillText(str, x, y, w);
  }
  for (let [i, [word, line, col, bg, icon]] of ads.entries()) {
    yield;
    c.save();
    c.translate((i % 4) * 512, Math.floor(i / 4) * 256);
    c.beginPath();
    c.rect(0, 0, 512, 256);
    c.clip();
    const grad = c.createLinearGradient(0, 0, 480, 260);
    grad.addColorStop(0, "#060918");
    grad.addColorStop(0.58, bg);
    grad.addColorStop(1, col);
    rect(grad, 0, 0, 512, 256);
    for (let n = 0; n < 34; n++)
      poly(col + "24", n * 22, 0, n * 22 + 5, 0, n * 22 - 155, 256, n * 22 - 160, 256);
    const ink = "#0b1021";
    c.save();
    c.translate(397, 126);
    c.shadowColor = col;
    c.shadowBlur = 15;
    ring(ink, 0, 0, 102);
    ring(col, 0, 0, 97, 3);
    c.shadowBlur = 0;
    if (icon === 0) {
      poly(col, -92, 0, -36, -46, 36, -46, 92, 0, 36, 46, -36, 46);
      ring(ink, 0, 0, 47);
      ring(col, 0, 0, 36, 9);
      ring("#fff", -10, -9, 11);
      for (let j = 0; j < 20; j++) {
        c.rotate(Math.PI / 10);
        rect("#fff", -1, 74, 2, j % 5 === 0 ? 17 : 6);
      }
    } else if (icon === 1) {
      ring(col, 0, 0, 73);
      for (let j = 0; j < 9; j++) rect(ink, -79, -13 + j * 10, 158, 2 + j * 0.64);
      poly("#f7edff", -93, 51, -50, 21, -24, 36, 18, -2, 93, 51);
      poly(ink, -95, 63, -51, 28, -24, 40, 18, 8, 90, 59, 68, 70, -64, 70);
    } else if (icon === 2) {
      c.transform(1, 0, -0.17, 1, 0, 0);
      for (let j = -1; j < 2; j++) {
        const x = j * 45;
        poly(j === 0 ? "#fff" : col, x - 32, -56, x - 1, -56, x + 36, 0, x - 1, 56, x - 32, 56, x + 5, 0);
      }
    } else if (icon === 3) {
      ring(col, 0, 0, 61);
      c.rotate(-0.43);
      poly(ink, -108, 0, 108, -20, 108, 6, -108, 13);
      poly("#fff", -111, 9, 119, -26, 83, -4, 102, -2, -90, 12);
      ring("#fff", 67, -38, 9);
    } else if (icon === 4) {
      poly(col, -79, -85, -27, -51, 23, -51, 79, -85, 63, 14, 0, 78, -63, 14);
      for (const s of [-1, 1]) {
        poly(ink, s * 62, -20, s * 22, -4, s * 9, 14, s * 49, 4);
        poly("#fff", s * 70, -66, s * 44, -48, s * 61, -37);
        poly("#fff", s * 11, 16, s * 46, 13, s * 12, 32);
      }
      poly(ink, -14, 40, 14, 40, 0, 55);
    } else if (icon === 5) {
      ring(col, 0, 0, 68);
      rect(ink, -72, -71, 144, 74);
      for (let k = -2; k <= 2; k++) {
        c.beginPath();
        c.moveTo(k * 19 + 5, -52);
        c.bezierCurveTo(k * 19 - 17, -30, k * 19 + 16, -30, k * 19, -9);
        c.strokeStyle = "#fff";
        c.lineWidth = 7;
        c.stroke();
      }
      rect("#fff", -77, 1, 154, 9);
      rect(col, -27, 64, 54, 10);
    } else if (icon === 6) {
      if (i === 17) poly(col, 4, -78, -53, 8, -11, 8, -21, 77, 52, -14, 12, -14, 33, -78);
      else {
        rect(col, -64, -21, 128, 42);
        rect(col, -21, -64, 42, 128);
      }
    } else {
      c.rotate(0.31);
      rect("white", -37, -83, 74, 166);
      rect(col, -41, -77, 82, 154);
      rect("#ffffff93", -35, -76, 7, 152);
      rect("#16092170", 21, -76, 16, 152);
      poly(ink, -41, -31, 41, -52, 41, 17, -41, 39);
      c.rotate(-0.26);
      txt(word[0], -21, 17, 68, "#fff", 52, "italic 900");
    }
    c.restore();
    rect(col, 16, 19, 54, 8);
    rect("#fff", 76, 19, 12, 8);
    txt("NC   /   " + String(i + 1).padStart(2, "0"), 99, 31, 20, col, 180);
    c.shadowColor = col;
    c.shadowBlur = 13;
    txt(word, 12, 143, word.length < 6 ? 94 : 83, "#fff", 280, "italic 900");
    c.shadowBlur = 0;
    txt(line, 18, 183, 25, col, 264);
    for (let j = 0; j < 28; j++) rect(col, 18 + j * 6, 211, 1 + ((i + j * 17) % 4), j % 3 ? 16 : 21);
    rect(col, 0, 246, 512, 4);
    c.restore();
  }
  for (const [i, [word, col]] of blades.entries()) {
    yield;
    c.save();
    c.translate(i * 128, 1536);
    rect("#0c0d23", 0, 0, 128, 512);
    c.lineWidth = 5;
    c.strokeStyle = col;
    c.shadowColor = col;
    c.shadowBlur = 13;
    c.strokeRect(10, 11, 108, 490);
    c.textAlign = "center";
    c.textBaseline = "middle";
    const letters = word.split(" "),
      dy = 441 / letters.length;
    for (const [j, l] of letters.entries()) txt(l, 64, 38 + dy * (j + 0.5), Math.min(96, dy * 0.98), col, 92);
    c.restore();
  }
  const atlas = new T.CanvasTexture(canvas);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 4;
  return atlas;
}
