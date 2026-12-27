import * as T from "../../vendor/three.module.min.js";
import { createSeededRng } from "./city-textures.js";
import { WORLD_WIDTH, WORLD_HEIGHT } from "./coords.js";

export function surfaceUniforms() {
  return { uPower: { value: 1 }, uRelief: { value: null }, uLightPlan: { value: null } };
}
function raster(buffer, w, h, tile = false) {
  const map = new T.DataTexture(buffer, w, h, T.RGBAFormat);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  if (tile) map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.anisotropy = 2;
  map.needsUpdate = true;
  return map;
}
// Tileable normal XY, roughness and multi-scale grime. Stored in linear data channels.
export function makeRelief() {
  const n = 256,
    area = n * n,
    noise = new Float32Array(area),
    rng = createSeededRng(75119);
  for (let k = 4; k <= n; k *= 2) {
    const grid = Float32Array.from({ length: k * k }, () => rng() - 0.5);
    for (let i = 0; i < area; i++) {
      const u = ((i % n) * k) / n,
        v = ((i >> 8) * k) / n,
        x = u | 0,
        y = v | 0;
      const a = grid[y * k + x],
        b = grid[y * k + ((x + 1) % k)],
        c = grid[((y + 1) % k) * k + x],
        d = grid[((y + 1) % k) * k + ((x + 1) % k)];
      noise[i] +=
        T.MathUtils.lerp(T.MathUtils.lerp(a, b, u - x), T.MathUtils.lerp(c, d, u - x), v - y) *
        Math.pow(4 / k, 0.21);
    }
  }
  const data = new Uint8ClampedArray(area * 4);
  for (let i = 0; i < area; i++) {
    const h = noise[i],
      r = i - (i % n);
    data.set(
      [
        128 + 121 * (h - noise[r + ((i + 1) % n)]),
        128 + 121 * (h - noise[(i + n) % area]),
        112 + 87 * h + 62 * (rng() - 0.5),
        128 + h * 119,
      ],
      i * 4,
    );
  }
  return raster(new Uint8Array(data.buffer), n, n, true);
}
// RGB irradiance and A contact occlusion. Bake in map space once instead of
// installing a PointLight and shadow camera for every fixture.
export function makeLightPlan(lamps, lots) {
  const w = 2048,
    h = 1152,
    k = w / WORLD_WIDTH,
    buffer = new Uint8ClampedArray(w * h * 4);
  function spot(x, z, radius, ink, energy) {
    const u = (x + WORLD_WIDTH * 0.5) * k,
      v = (z + WORLD_HEIGHT * 0.5) * k,
      r = radius * k;
    const xmin = Math.max(0, Math.floor(u - r)),
      xmax = Math.min(w, Math.ceil(u + r));
    const ymin = Math.max(0, Math.floor(v - r)),
      ymax = Math.min(h, Math.ceil(v + r));
    for (let j = ymin; j < ymax; j++)
      for (let i = xmin; i < xmax; i++) {
        const d = ((i + 0.5 - u) ** 2 + (j + 0.5 - v) ** 2) / (r * r);
        if (d >= 1) continue;
        const f = (1 - d) ** 2 * energy * (ink ? 149 : 255),
          offset = 4 * (i + j * w);
        if (!ink) {
          buffer[offset + 3] += f;
          continue;
        }
        buffer[offset] += ink.r * f;
        buffer[offset + 1] += ink.g * f;
        buffer[offset + 2] += ink.b * f;
      }
  }
  for (const b of lots) spot(b.x, b.z, Math.max(b.w, b.d) * 0.91, null, 1.4);
  for (const [x, z, r, c, v] of lamps) spot(x, z, r, new T.Color(c), v);
  return raster(new Uint8Array(buffer.buffer), w, h);
}

export const surfaceGLSL = `
uniform float uPower;
uniform sampler2D uRelief;
uniform sampler2D uLightPlan;
vec4 streetLight(vec2 xz){
 return texture2D(uLightPlan,xz/vec2(268.8,151.2)+.5)*vec4(vec3(uPower),1.);
}
// View-dependent streaks on damp surfaces. Samples are from the actual
// lamps and advertising at this intersection, displaced by the roughness.
vec3 damp(vec3 world,vec3 base,float nearWeight,float asphalt){
 vec2 v=cameraPosition.xz-world.xz;
 vec2 dir=v/max(length(v),.001);
 vec4 texel=texture2D(uRelief,world.xz*.43);
 vec2 p=world.xz+(texel.rg-.5)*.49;
 vec4 light=streetLight(p);
 vec3 glint=streetLight(p-dir*.32).rgb*.44+streetLight(p-dir*.75).rgb*.33+streetLight(p-dir*1.35).rgb*.23;
 float glancing=1.-abs(normalize(cameraPosition-world).y);
 float wet=1.-smoothstep(.29,.64,texel.a);
 wet*=mix(.67,1.,smoothstep(.21,.56,texel.b));
 float grit=(texel.a-.5)*.43+(texel.b-.5)*.53;
 vec3 ground=base*(1.+grit-light.a*.73*(1.-asphalt));
 ground+=light.rgb*(.171+wet*.126);
 ground+=glint*(.052+glancing*glancing*(.23+wet*.6))*(.2+1.62*texel.b);
 return mix(base,ground,nearWeight);
}
`;
export const elevationGLSL = `
// Reflected city blocks are sampled in reflection space rather than drawn
// on the pane. Individual interiors use a ray into a room behind the frame.
vec3 cityGlass(vec3 R,float variation){
 vec2 uv=vec2(atan(R.x,R.z)*5.1+variation,R.y*5.7);
 float id=floor(uv.x);
 float h=fract(sin(id*63.1)*4252.2);
 float skyline=1.-smoothstep(h*2.9-.04,h*2.9+.08,uv.y);
 vec3 sky=mix(vec3(.029,.125,.23),vec3(.006,.011,.036),smoothstep(.2,3.8,uv.y));
 vec2 screen=uv*vec2(3.,6.);
 float led=step(.72,fract(sin(dot(floor(screen),vec2(7.21,29.3)))*5618.3));
 vec2 band=smoothstep(vec2(.07),vec2(.34),abs(fract(screen)-.5));
 float footprint=max(fwidth(screen.x),fwidth(screen.y));
 led*=(1.-max(band.x,band.y))*(1.-smoothstep(.26,.86,footprint));
 vec3 lit=mix(vec3(.18,.42,.59),vec3(.8,.19,.076),step(.74,h));
 return mix(sky,lit*(.027+led*.27),skyline);
}

vec3 facade(vec3 base,vec3 V,vec3 N,vec3 paint,vec3 tone,float glass,float height,float dist){
 vec3 p=vWorldPos;
 vec2 along=normalize(vec2(N.z,-N.x)+vec2(.0001));
 vec2 coord=vec2(dot(p.xz,along),p.y);
 vec2 seed=floor(vec2(dot(p.xz,N.xz)*6.73+.341,tone.b*21.84+.273));
 float id=fract(sin(dot(seed,vec2(43.27,5.17)))*216.31);
 vec4 texel=texture2D(uRelief,coord*.52);
 vec2 relief=texel.xy-.5;
 float nearField=1.-smoothstep(15.,52.,dist);
 vec3 spill=streetLight(p.xz+N.xz*.21).rgb;
 float soil=texture2D(uRelief,coord*vec2(.84,.087)).a;
 float oxidized=(soil-.5)*.74+(texel.a-.5)*.42;
 vec2 grid=coord*vec2(1.63,2.1);
 vec2 edge=abs(fract(grid)-.5);
 vec2 filterSize=clamp(fwidth(grid),.002,.25);
 vec2 groove=smoothstep(.475-filterSize*.55,.505+filterSize*.55,edge);
 float joint=max(groove.x,groove.y);
 float rough=step(2.8,uFacadeStyle);
 vec3 lightTint=mix(vec3(.25,.58,1.),tone,.6);
 vec3 colour=base;
 if(N.y>.63){
    vec2 paving=p.xz*1.61;
    vec2 line=abs(fract(paving)-.5);
    float seam=smoothstep(.464,.50,max(line.x,line.y));
    vec4 grit=texture2D(uRelief,p.xz*.66);
    colour*=.71+grit.a*.53-.54*seam;
    colour+=vec3(.048,.1,.15)*(.18+grit.g*.73)*pow(1.-abs(V.y),2.);
 }else if(N.y<-.63){
    colour*=.48;
 }else if(rough>.5){
   float ribs=abs(fract(coord.x*10.4)-.5);
   float rib=1.-smoothstep(.29,.49,ribs);
   float steel=1.-step(.3,abs(3.-uFacadeStyle));
   float corrugation=mix(1.,.63+rib*.43,steel*(1.-smoothstep(.018,.087,filterSize.x)));
   float bolt=1.-smoothstep(.013,.031,length(edge-vec2(.407)));
   colour=(base+paint*vec3(.035,.044,.058))*(1.+oxidized-.62*joint)*corrugation;
   colour+=lightTint*(bolt*.168+relief.x*.054);
   colour+=vec3(.063,.022,.005)*smoothstep(.68,.87,soil)*rough;
   colour+=vec3(.025,.037,.051)*groove.y*step(.5,fract(grid.y));
   #ifdef PARCEL
   float lower=1.-smoothstep(.049,.982,vCell.y);
   float lift=step(.51,vCell.w)*.33;
   colour+=tone*(.053+.051*steel+lift*.092)*(1.-.56*joint);
   colour*=1.-.32*lower;
   #endif
 }else{
   vec2 uv=coord*vec2(mix(3.12,3.9,glass),mix(2.52,2.89,glass))+vec2(id,0.);
   #ifdef PARCEL
     if(vCell.x>=0.){
       uv=vCell.xy;
       id=vCell.w;
     }
   #endif
   vec2 fw=max(fwidth(uv),vec2(.001));
   vec2 cell=floor(uv);
   vec2 q=fract(uv)-.5;
   vec2 opening=mix(vec2(.345,.273),vec2(.447,.386),glass);
   #ifdef PARCEL
     float narrow=step(.53,fract(id*4.211));
     opening+=vec2(mix(-.087,.031,narrow),mix(.046,-.074,step(.44,id)))*(1.-glass*.73);
   #endif
   vec2 mask=1.-smoothstep(opening-fw*.47,opening+fw*.47,abs(q));
   float pane=mask.x*mask.y;
   float random=fract(sin(dot(cell,vec2(41.45,17.119))+id)*7682.23);
   float bank=fract(sin(dot(floor(cell/vec2(3.,1.)),vec2(11.12,36.11))+id)*3071.21);
   float lit=max(step(.76,random),step(.84,bank)*.92);
   vec2 ray=vec2(dot(V.xz,along),V.y)/max(.29,dot(N,V));
   vec2 inside=q-ray*mix(.18,.31,bank);
   float walls=smoothstep(.36,.44,max(abs(inside.x),abs(inside.y)));
   float blinds=1.-step(.62,random)*.57*step(.47,fract(inside.y*8.))*step(-.21,inside.y);
   float mullion=1.-smoothstep(.012,.029+fw.x*.34,abs(q.x));
   float shade=1.-smoothstep(.42,.53,abs(q.x));
   float ceiling=1.-smoothstep(.016,.054,abs(inside.y-.21));
   float downlight=ceiling*step(.2,bank)*(1.-smoothstep(.13,.25,abs(inside.x)));
   vec3 tint=mix(vec3(1.,.468,.163),vec3(.272,.761,.998),step(.51,bank));
   #ifdef PARCEL
   tint=mix(tint,vec3(1.,.271,.43),.44*step(.75,id)*step(.65,random));
   #endif
   tint=mix(tint,tone,.23)*(.46+.8*id);
   vec3 interior=tint*(.028+lit*(.38+.77*random))*(1.-.78*walls)*blinds;
   interior+=tint*downlight*(.12+lit*1.61);
   vec2 sheet=vec2(sin(coord.x*4.3),cos(coord.y*7.1));
   vec3 n=normalize(N+vec3(along.x*(sheet.x+12.*relief.x),sheet.y+12.*relief.y,along.y*(sheet.x+12.*relief.x))*.006);
   vec3 refl=cityGlass(reflect(-V,n),.047*random);
   float fres=pow(max(0.,1.-abs(dot(N,V))),2.);
   vec3 glazing=(interior+refl*(.24+.68*glass+fres))*(1.-.91*mullion)*shade;
   vec3 cladding=paint*(.051+max(0.,dot(N,normalize(vec3(-.72,.24,.42))))*.11);
   #ifdef PARCEL
   float reveal=smoothstep(.03,.24,abs(q.x-opening.x))*.32+.68;
   float wallSeam=step(.416,abs(q.y))*.42;
   cladding=mix(cladding,tone*(.125+.124*max(0.,dot(N,normalize(vec3(-.72,.24,.42))))),.49);
   cladding+=tone*.035*step(.46,abs(q.x));
   cladding*=reveal*(1.-wallSeam);
   joint*=.324;
   #endif
   cladding*=1.+oxidized*(1.-.73*glass)-.67*joint;
   vec2 rimUV=abs(q)-opening;
   float recess=(1.-smoothstep(.0,.049+fw.x,max(rimUV.x,rimUV.y)));
   cladding*=1.-.64*recess;
   cladding+=lightTint*(.064+.16*texel.b)*recess*step(q.y,0.);
   float trails=smoothstep(.57,.84,soil)*smoothstep(.11,.47,abs(q.x));
   cladding=mix(cladding,cladding*vec3(.62,.44,.36),trails);
   cladding+=vec3(.005,.012,.024)+lightTint*.054*step(opening.y+.001,q.y);
   cladding*=1.-.54*step(.404,q.y);
   float louver=smoothstep(.321,.39,-q.y)*(1.-glass);
   cladding*=1.-louver*.77;
   cladding+=lightTint*louver*.16*step(-.43,q.y);
   float defined=1.-smoothstep(.17,.61,max(fw.x,fw.y));
   colour=mix(base,mix(cladding,glazing,pane),defined);
   colour+=.07*lightTint*fres;
 }
 colour+=spill*(.023+.48*exp(-abs(p.y-.38)*1.24));
 return mix(base,max(colour,vec3(.0003)),nearField);
}
`;
