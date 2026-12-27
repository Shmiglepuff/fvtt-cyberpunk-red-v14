import { surfaceGLSL, surfaceUniforms } from "./surfaces.js";
import { shadowGLSL, shadowUniforms } from "./relief.js";
import {
  detectDistrict,
  MAP_PIXEL_HEIGHT,
  MAP_PIXEL_WIDTH,
  pixelToWorld,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "./coords.js";

const OCEAN_VOID_HEX = 0x0f1a24;

function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbmMountain(x, z) {
  let v = 0;
  let amp = 0.54;
  let freq = 0.048;
  for (let i = 0; i < 4; i += 1) {
    v += amp * valueNoise2D(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.46;
  }
  return v;
}

/**
 * Separable box blur on a 2D float grid for silky organic foothill transitions
 * with zero straight-line cliff cutoffs.
 */
function smoothGrid(grid, cols, rows, passes = 4) {
  const tmp = new Float32Array(grid.length);
  for (let p = 0; p < passes; p += 1) {
    // Horizontal pass
    for (let r = 0; r < rows; r += 1) {
      const rowOff = r * cols;
      for (let c = 0; c < cols; c += 1) {
        const c0 = Math.max(0, c - 2);
        const c1 = Math.max(0, c - 1);
        const c2 = Math.min(cols - 1, c + 1);
        const c3 = Math.min(cols - 1, c + 2);
        tmp[rowOff + c] =
          (grid[rowOff + c0] +
            grid[rowOff + c1] * 2 +
            grid[rowOff + c] * 3 +
            grid[rowOff + c2] * 2 +
            grid[rowOff + c3]) /
          9;
      }
    }
    // Vertical pass
    for (let r = 0; r < rows; r += 1) {
      const r0 = Math.max(0, r - 2) * cols;
      const r1 = Math.max(0, r - 1) * cols;
      const rM = r * cols;
      const r2 = Math.min(rows - 1, r + 1) * cols;
      const r3 = Math.min(rows - 1, r + 2) * cols;
      for (let c = 0; c < cols; c += 1) {
        grid[rM + c] = (tmp[r0 + c] + tmp[r1 + c] * 2 + tmp[rM + c] * 3 + tmp[r2 + c] * 2 + tmp[r3 + c]) / 9;
      }
    }
  }
}

const DIORAMA_TERRAIN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vHillMask;

  attribute float aHillMask;

  void main() {
    vUv = uv;
    vHillMask = aHillMask;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const DIORAMA_TERRAIN_FRAGMENT = /* glsl */ `
  ${shadowGLSL}
  ${surfaceGLSL}
  uniform sampler2D uMap;
  uniform float uMode; // 0.0 = CDPR Turquoise/Yellow Diorama, 1.0 = True-color 4K Satellite/Tactical
  uniform float uPresentation;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uBadlandsColor;
  uniform vec3 uCityAccentColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vHillMask;

  void main() {
    vec3 src = texture2D(uMap, vUv).rgb;
    vec3 N = normalize(vNormal);
    float camDist = length(cameraPosition - vWorldPos);
    float lum = dot(src, vec3(0.2126, 0.7152, 0.0722));

    vec3 col=vec3(0.0);

    if (uMode > 0.5) {
      col = src;
    } else if (uPresentation<0.5) {
      // === OFFICIAL CDPR CYBERPUNK 2077 3D DIORAMA PALETTE ===
      float warmth = clamp((src.r - src.b) * 2.6, 0.0, 1.0);
      float sat = max(max(src.r, src.g), src.b) - min(min(src.r, src.g), src.b);

      // Smooth organic transition from urban floor to rolling Badlands mountain hills
      float isHill = smoothstep(0.06, 0.72, vHillMask);
      float isWater = (1.0 - isHill) * (1.0 - smoothstep(0.025, 0.085, lum)) * (1.0 - smoothstep(0.04, 0.14, warmth));
      float isLand = (1.0 - isWater) * (1.0 - isHill);

      // 1. Deep velvety dark slate-blue Del Coronado Bay water with whisper-subtle tactical dots
      vec3 bayCol = vec3(0.013, 0.028, 0.044);
      vec2 dotUv = fract(vWorldPos.xz * 0.85) - 0.5;
      float microDot = 1.0 - smoothstep(0.04, 0.095, length(dotUv));
      bayCol += vec3(0.008, 0.024, 0.038) * microDot * 0.34;

      // 2. Dark obsidian-teal urban ground with crisp luminous district accent footprints
      vec3 urbanBase = vec3(0.008, 0.020, 0.032);
      float blockMask = smoothstep(0.04, 0.24, lum) * (1.0 - smoothstep(0.16, 0.42, warmth));
      vec3 urbanCol = mix(urbanBase, uCityAccentColor * 0.22, blockMask * 0.85);
      float lightGrey = smoothstep(0.16, 0.42, lum) * (1.0 - smoothstep(0.04, 0.14, sat));
      urbanCol += uCityAccentColor * 0.28 * lightGrey * 0.72;

      // 3. Brilliant glowing Cyberpunk Electric Yellow expressways (kept off Morro Rock tarmac)
      float notMorro = smoothstep(-44.0, -34.0, vWorldPos.x);
      float yellowRoad = smoothstep(0.07, 0.28, warmth) * smoothstep(0.05, 0.24, lum) * notMorro;
      float whiteHwy = smoothstep(0.24, 0.48, lum) * (1.0 - smoothstep(0.08, 0.22, sat)) * isLand * notMorro;
      float roadStrength = clamp(yellowRoad * 1.35 + whiteHwy * 0.82, 0.0, 1.0);
      vec3 cyberYellow = vec3(1.18, 0.98, 0.11);
      vec3 cyberGoldHalo = vec3(0.75, 0.58, 0.04);

      // 4. Moody, Atmospheric Dark-Indigo Rolling Badlands Mountains (CDPR Promo Style!)
      vec3 sunDir = normalize(vec3(-0.55, 0.72, 0.42));
      float hillDiff = clamp(dot(N, sunDir) * 0.5 + 0.5, 0.0, 1.0);
      float ridgeLift = smoothstep(0.2, 4.8, vWorldPos.y);
      vec3 hillCol = mix(vec3(0.007, 0.014, 0.028), vec3(0.016, 0.030, 0.062), hillDiff * (0.4 + 0.6 * ridgeLift));

      // Ultra-fine subtle orthogonal topographic micro-mesh glowing gently on ridges (NO coarse blue triangles!)
      vec2 fineUv = vWorldPos.xz * 1.55;
      vec2 fineCell = abs(fract(fineUv - 0.5) - 0.5) / max(fwidth(fineUv), vec2(0.0005));
      float fineGrid = 1.0 - min(min(fineCell.x, fineCell.y), 1.0);

      // Delicate elevation contour veins tracing the organic mountain ridges
      float contourPhase = abs(fract(vWorldPos.y * 1.35) - 0.5) / max(fwidth(vWorldPos.y * 1.35), 0.001);
      float contourLine = 1.0 - clamp(contourPhase, 0.0, 1.0);

      float slopeGlow = smoothstep(0.02, 0.24, 1.0 - N.y);
      float meshFade = smoothstep(0.10, 0.65, vHillMask) * (0.30 + 0.70 * ridgeLift + 0.35 * slopeGlow);
      hillCol += uBadlandsColor * 0.22 * fineGrid * meshFade;
      hillCol += uBadlandsColor * 0.34 * contourLine * meshFade * 0.75;

      // Smooth glowing electric-yellow desert highways draped seamlessly over the rolling hills!
      float desertRoad = smoothstep(0.15, 0.34, lum) * isHill;
      hillCol += cyberGoldHalo * smoothstep(0.08, 0.32, desertRoad) * 0.35;
      hillCol = mix(hillCol, cyberYellow * 0.96, smoothstep(0.28, 0.72, desertRoad));

      // Blend Bay, City & Rolling Mountains smoothly
      col = mix(urbanCol, bayCol, isWater);
      col = mix(col, hillCol, isHill);

      // Paint glowing electric-yellow city highways cleanly on flat urban basin
      col += cyberGoldHalo * smoothstep(0.08, 0.45, roadStrength) * (1.0 - isHill) * 0.45;
      col = mix(col, cyberYellow, smoothstep(0.24, 0.72, roadStrength) * (1.0 - isHill));

      // Subtle mint-turquoise coastal rim line where city seawalls meet Del Coronado Bay
      float shore = smoothstep(0.015, 0.045, lum) * (1.0 - smoothstep(0.055, 0.11, lum)) * (1.0 - isHill);
      col += vec3(0.05, 0.28, 0.30) * shore * 0.42;
    }

    // Seamless outer-edge alpha fade melting invisibly into midnight indigo horizon
    float edgeFade =
      smoothstep(0.0, 0.06, vUv.x) * (1.0-smoothstep(0.94, 1.0, vUv.x)) *
      smoothstep(0.0, 0.06, vUv.y) * (1.0-smoothstep(0.94, 1.0, vUv.y));


   if(uPresentation>0.5 && uMode<0.5){
     float hill=smoothstep(.04,.77,vHillMask);
     float warm=clamp((src.r-src.b)*2.6,0.,1.);
     float road=smoothstep(.095,.67,warm)*smoothstep(.055,.38,lum);
     float str=smoothstep(.06,.35,lum);
     float land=smoothstep(.018,.119,lum);
     vec3 ink=vec3(.004,.012,.022);
     vec3 surface=ink+vec3(.018,.066,.10)*str;
     vec3 lines=vec3(.58,.04,.034);
     vec3 ridges=vec3(.012,.036,.059);
     if(uPresentation>1.5){
       ink=vec3(.005,.007,.023);
       surface=ink+vec3(.026,.052,.09)*str;
       lines=vec3(1.,.32,.052);
       ridges=vec3(.025,.013,.047);
     }
     vec2 griduv=vWorldPos.xz*.2;
     vec2 q=abs(fract(griduv-.5)-.5)/max(fwidth(griduv),vec2(.0001));
     float grid=1.-min(min(q.x,q.y),1.);
     float plus=(1.-min(min(q.x,q.y),1.))*max(0.,1.-max(q.x,q.y)*.28);
     float contour=abs(fract(vWorldPos.y*.78)-.5)/max(.002,fwidth(vWorldPos.y*.78));
     vec3 ocean=ink+vec3(.013,.052,.066)*(grid*.28+plus);
     vec3 high=ink+ridges*(.4+max(0.,N.x*.53+N.z*.5))+ridges*max(0.,1.-contour)*.6;
     col=mix(mix(ocean,surface,land),high,hill);
     float level=mix(road,smoothstep(.16,.42,lum)*.55,hill);
     // Hide source image softness in close-up; let road geometry and the
     // fine pavement joints carry local detail at ground level.
     float nearField=(1.-smoothstep(29.,81.,camDist))*(1.-hill);
     vec2 slabs=vWorldPos.xz*1.82;
     vec2 seam=abs(fract(slabs-.5)-.5)/max(fwidth(slabs),vec2(.0001));
     float joints=1.-min(1.,min(seam.x,seam.y));
     col+=vec3(.014,.019,.027)*land*nearField*(.88-joints*.54);
     float light=sunlight(vWorldPos);
     float alley=smoothstep(.058,.18,lum)*(1.-road);
     col*=mix(.15,1.,light);
     col+=vec3(.016,.043,.071)*alley*(.25+.75*light);
     col+=lines*(level*(.13+.24*light)+.016*warm)*(1.-.81*nearField);
     col+=vec3(.017,.06,.085)*land*(1.-land);
     {
       // The block plan replaces the photographic underlay as the camera
       // approaches street level. Keep the coast and water legible.
       vec3 avg=textureLod(uMap,vUv,3.).rgb;
       float wet=smoothstep(.002,.013,avg.b-avg.r)*(1.-smoothstep(.01,.027,avg.g));
       float coast=smoothstep(.011,.026,lum);
       vec3 paving=vec3(.023,.037,.058)*(.96-.32*joints);
       paving*=.47+.53*light;
       vec3 water=ink+vec3(.002,.017,.024)*grid;
       vec3 closeUp=mix(paving,water,wet*(1.-coast));
       col=mix(col,closeUp,nearField*.967);
     }
     if(uPresentation>1.5){
        float margin=min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y));
        col+=vec3(.019,.011,.053)*smoothstep(27.,124.,camDist)*smoothstep(.0,.27,margin);
        edgeFade*=smoothstep(.0,.12,margin);
     }
     // Dust and dry washes away from the city edge.
     if(uPresentation>1.5){
        float oasis = (1.-smoothstep(50.,73.,vWorldPos.x))*(1.-smoothstep(13.,29.,abs(vWorldPos.z+28.)));
        float detail=1.-smoothstep(40.,105.,camDist);
        float key=max(0.,dot(N,normalize(vec3(-.57,.58,.69))));
        float ridge=smoothstep(.04,4.2,vWorldPos.y);
        float dry=clamp(.17+.62*key+.25*ridge,.0,1.);
        vec3 earth=mix(vec3(.029,.012,.024),vec3(.165,.065,.028),dry);
        earth=mix(earth,vec3(.016,.052,.045)*(.4+key),oasis);
        float dust=textureLod(uMap,vUv,2.).g;
        float strata=abs(fract(vWorldPos.y*1.18)-.5)/max(fwidth(vWorldPos.y*1.18),.004);
        earth*=(.73+.27*smoothstep(.0,.07,dust))*(.86+.14*smoothstep(.02,1.2,strata));
        col=mix(col,earth*(.63+.37*light),hill*(.41+.55*detail));
     }
     col=damp(vWorldPos,col,(uPresentation>1.5?.92:.36)*(1.-smoothstep(25.,103.,camDist))*(1.-hill*.72),0.);
     col=mix(col,ink,1.-edgeFade);
   }

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, edgeFade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Build the CDPR Night City 3D Diorama ground + organically smoothed Badlands
 * rolling mountain terrain (zero straight cutoff walls, zero jagged road cuts).
 */
export function buildNightCityTerrain(THREE, mapTexture, mapImage = null, urbanMask = null) {
  const segX = 224;
  const segZ = 126;
  const cols = segX + 1;
  const rows = segZ + 1;

  const geom = new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_HEIGHT, segX, segZ);
  geom.rotateX(-Math.PI / 2);

  // Sample pixels so mountains organically stay strictly outside Night City's actual urban rim
  let imgData = null;
  const sampleW = 280;
  const sampleH = 158;
  if (mapImage && !urbanMask) {
    const canvas = document.createElement("canvas");
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(mapImage, 0, 0, sampleW, sampleH);
    imgData = ctx.getImageData(0, 0, sampleW, sampleH).data;
  }

  // Step 1: Build an organic curved Badlands mask (NO hard straight X cutoff line!)
  const hillMask = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r += 1) {
    const v = r / segZ;
    const py = v * MAP_PIXEL_HEIGHT;
    const sy = Math.min(sampleH - 1, Math.max(0, Math.floor(v * sampleH)));

    // Organic curved eastern urban rim contour following Watson -> North Oak -> Santo Domingo -> Badlands
    const urbanRimX =
      py < 420
        ? 1580 + (py / 420) * 160
        : py < 860
          ? 1740 + ((py - 420) / 440) * 200
          : 1940 + ((py - 860) / 652) * 180;

    for (let c = 0; c < cols; c += 1) {
      const u = c / segX;
      const px = u * MAP_PIXEL_WIDTH;
      const sx = Math.min(sampleW - 1, Math.max(0, Math.floor(u * sampleW)));
      const idx = r * cols + c;

      if (px <= urbanRimX) {
        hillMask[idx] = 0;
        continue;
      }

      // Skip bright dense urban blocks near the transition rim so city stays 100% flat
      let isUrbanRimBlock = false;
      if (urbanMask && px < urbanRimX + 190) {
        const bit = sy * sampleW + sx;
        isUrbanRimBlock = !!(urbanMask.charCodeAt(bit >> 3) & (1 << (bit & 7)));
      } else if (imgData && px < urbanRimX + 190) {
        const pIdx = (sy * sampleW + sx) * 4;
        const lum = (imgData[pIdx] + imgData[pIdx + 1] + imgData[pIdx + 2]) / 3;
        if (lum > 72) isUrbanRimBlock = true;
      }
      if (isUrbanRimBlock) {
        hillMask[idx] = 0;
        continue;
      }

      const district = detectDistrict(px, py);
      if (district === "bay" || district === "morro-rock" || district === "city-center") {
        hillMask[idx] = 0;
        continue;
      }

      // Keep southeastern Biotechnica solar flat gently low so glowing panels sit clean
      const distSolar = Math.hypot(px - 2165, py - 1185);
      const solarFlat = Math.max(0, Math.min(1, (distSolar - 120) / 140));
      const ramp = Math.max(0, Math.min(1, (px - urbanRimX) / 220));
      const oak = Math.exp(-(((px - 1865) / 108) ** 2 + ((py - 483) / 149) ** 2));
      hillMask[idx] = Math.max(0.83 * oak, ramp * solarFlat);
    }
  }

  // Step 2: Wide multi-pass Gaussian-like smoothing eliminates ALL harsh walls & straight seams!
  smoothGrid(hillMask, cols, rows, 6);

  // Step 3: Compute gentle, silky rolling mountain heights modulated by smooth `hillMask`
  const heights = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r += 1) {
    const v = r / segZ;
    const py = v * MAP_PIXEL_HEIGHT;
    for (let c = 0; c < cols; c += 1) {
      const u = c / segX;
      const px = u * MAP_PIXEL_WIDTH;
      const idx = r * cols + c;
      const m = hillMask[idx];
      if (m <= 0.002) {
        heights[idx] = 0;
        continue;
      }
      const world = pixelToWorld(px, py);
      const borderFade = Math.min(1, (1 - u) / 0.08) * Math.min(1, Math.min(v, 1 - v) / 0.08);
      const ridge = fbmMountain(world.x, world.z);
      const northOak = Math.exp(-(((px - 1878) / 102) ** 2 + ((py - 471) / 135) ** 2));
      const crest = 1 - Math.abs(2 * valueNoise2D(world.x * 0.079, world.z * 0.071) - 1);
      const canyon = Math.min(1, Math.max(0, (px - 2010) / 220));
      heights[idx] =
        (Math.pow(Math.max(0, ridge - 0.12), 1.35) * 8.5 + northOak * 3.32 + crest * crest * canyon * 1.27) *
        m *
        borderFade;
    }
  }

  // Smooth the final heightfield so highways flow effortlessly over rolling hills with zero tearing!
  smoothGrid(heights, cols, rows, 3);

  const posAttr = geom.attributes.position;
  for (let i = 0; i < posAttr.count; i += 1) {
    posAttr.setY(i, heights[i]);
  }
  posAttr.needsUpdate = true;
  geom.setAttribute("aHillMask", new THREE.BufferAttribute(hillMask, 1));
  geom.computeVertexNormals();

  const uniforms = {
    ...shadowUniforms(),
    ...surfaceUniforms(),
    uMap: { value: mapTexture },
    uMode: { value: 0.0 },
    uPresentation: { value: 0 },
    uFogColor: { value: new THREE.Color(OCEAN_VOID_HEX) },
    uFogDensity: { value: 0.0014 },
    uBadlandsColor: { value: new THREE.Color(0x335cc8) },
    uCityAccentColor: { value: new THREE.Color(0x42f8e0) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: DIORAMA_TERRAIN_VERTEX,
    fragmentShader: DIORAMA_TERRAIN_FRAGMENT,
    transparent: true,
    depthWrite: true,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.y = 0;

  const group = new THREE.Group();
  group.name = "NightCityDioramaTerrain";
  group.add(mesh);

  return {
    group,
    // Sample the same height field used by the rendered mountain mesh.
    heightAt(x, z) {
      const fx = THREE.MathUtils.clamp((x / WORLD_WIDTH + 0.5) * segX, 0, segX - 0.00001);
      const fz = THREE.MathUtils.clamp((z / WORLD_HEIGHT + 0.5) * segZ, 0, segZ - 0.00001);
      const ix = Math.floor(fx),
        iz = Math.floor(fz),
        i = iz * cols + ix;
      return THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(heights[i], heights[i + 1], fx - ix),
        THREE.MathUtils.lerp(heights[i + cols], heights[i + cols + 1], fx - ix),
        fz - iz,
      );
    },
    setMapTexture(tex) {
      uniforms.uMap.value = tex;
    },
    setDioramaMode(enabled) {
      uniforms.uMode.value = enabled ? 0.0 : 1.0;
    },
    applyDistrictPalette(palette) {
      if (!palette) return;
      if (palette.badlands) uniforms.uBadlandsColor.value.set(palette.badlands);
      if (palette["city-center"]) uniforms.uCityAccentColor.value.set(palette["city-center"]);
    },
    update() {},
    dispose() {
      geom.dispose();
      mat.dispose();
    },
  };
}
