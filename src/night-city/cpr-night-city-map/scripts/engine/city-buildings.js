import { surfaceGLSL, surfaceUniforms, elevationGLSL } from "./surfaces.js";
import { shadowGLSL, shadowUniforms } from "./relief.js";
import { streetscape } from "./parcel-mesh.js";
export { designLot } from "./parcels.js";

const OCEAN_VOID_HEX = 0x0f1a24;

/* -------------------------------------------------------------------------- */
/*  1. Clean Multi-Finish Architectural Obsidian-Graphite Shader              */
/* -------------------------------------------------------------------------- */

const ARCH_BUILDING_VERTEX = /* glsl */ `
  #ifdef PARCEL
   attribute vec4 stock;
   attribute vec3 ink;
   uniform vec3 uZone;
   varying vec4 vCell;
  #endif
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  #ifdef BATCHED_HEIGHT
    attribute float localHeight;
  #endif
  varying float vLocalY;
  varying vec3 vTint;

  void main() {
    #ifdef BATCHED_HEIGHT
      vLocalY = localHeight;
    #else
      vLocalY = position.y;
    #endif
    #ifdef USE_INSTANCING
      mat4 instMat = modelMatrix * instanceMatrix;
      vNormal = normalize(transpose(inverse(mat3(instMat))) * normal);
      vec4 worldPos = instMat * vec4(position, 1.0);
      #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
      #else
        vTint = vec3(1.0);
      #endif
    #else
      #ifdef PARCEL
        // District batches are already in world XZ. Only Y scales by mode.
        vNormal = normalize(vec3(normal.x,normal.y/max(.001,modelMatrix[1][1]),normal.z));
      #else
        vNormal = normalize(transpose(inverse(mat3(modelMatrix))) * normal);
      #endif
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vTint = vec3(1.0);
    #endif
    #ifdef PARCEL
      vCell=stock;
      vTint=mix(ink,uZone,stock.z<.5?.595:stock.z<2.8?.223:.155);
    #endif
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const ARCH_BUILDING_FRAGMENT = /* glsl */ `
  ${shadowGLSL}
  uniform vec3 uBaseColor;
  uniform vec3 uRoofColor;
  uniform vec3 uRimColor;
  uniform float uPresentation;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  #ifdef PARCEL
   varying vec4 vCell;
   #define uFacadeStyle vCell.z
  #else
   uniform float uFacadeStyle;
  #endif
  uniform float uUseInstanceRim;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vLocalY;
  varying vec3 vTint;
  ${surfaceGLSL}
  ${elevationGLSL}
  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.85);

    // Crisp sculptural studio lighting matching CDPR's 3D Night City promo map!
    vec3 keyDir = normalize(vec3(-0.58, 0.76, 0.42));
    vec3 fillDir = normalize(vec3(0.66, 0.42, -0.44));
    float keyLight = max(dot(N, keyDir), 0.0);
    float fillLight = max(dot(N, fillDir), 0.0);
    bool isRoof = N.y > 0.65;

    // Deep dramatic crevice Ambient Occlusion at street base + bright crown lift
    float baseAO = mix(0.28, 1.0, smoothstep(0.0, 0.28, clamp(vLocalY, 0.0, 1.0)));
    float heightLift = smoothstep(0.0, 1.0, clamp(vLocalY, 0.0, 1.0));

    vec3 baseCol = uBaseColor * vTint;
    vec3 roofCol = uRoofColor * vTint;
    vec3 rimCol = mix(uRimColor, mix(vTint, vec3(1.0), 0.42), uUseInstanceRim);

    vec3 col=vec3(0.0);
    if(uPresentation<=0.5) {
    if (isRoof) {
      // Bright luminous architectural rooftops catching overhead light
      col = roofCol * (0.74 + keyLight * 0.42) * mix(0.84, 1.15, heightLift);
      col += rimCol * fresnel * 0.24;
    } else {
      // Deep sculpted shadow side vs luminous sunlit facade
      float shade = 0.24 + keyLight * 0.88 + fillLight * 0.22;
      col = baseCol * shade * baseAO * mix(0.66, 1.22, heightLift);

      float horiz = abs(N.x) > abs(N.z) ? vWorldPos.z : vWorldPos.x;

      if (uFacadeStyle < 0.5) {
        // Style 0: Corporate Curtain-Wall Glass (crisp vertical mullions + sleek floor bands)
        float fy = abs(fract(vWorldPos.y * 2.3) - 0.5);
        float fx = abs(fract(horiz * 3.4) - 0.5);
        float spandrel = smoothstep(0.0, 0.14, fy);
        float mullion = smoothstep(0.0, 0.12, fx);
        col *= mix(0.76, 1.08, spandrel * 0.65 + mullion * 0.35);
        vec3 H = normalize(keyDir + V);
        float glassSpec = pow(max(dot(N, H), 0.0), 22.0);
        col += rimCol * glassSpec * 0.28 * spandrel;
      } else if (uFacadeStyle < 1.5) {
        // Style 1: Ribbed Brutalist Concrete (deep horizontal cornice bands)
        float fy = fract(vWorldPos.y * 1.5);
        float ledge = smoothstep(0.0, 0.15, fy) * (1.0 - smoothstep(0.80, 0.96, fy));
        float panel = smoothstep(0.0, 0.08, abs(fract(horiz * 1.6) - 0.5));
        col *= mix(0.72, 1.08, ledge) * mix(0.90, 1.03, panel);
      } else if (uFacadeStyle < 2.5) {
        // Style 2: Terraced Urban Residential/Commercial (crisp balcony bays)
        float fy = fract(vWorldPos.y * 2.6);
        float bay = smoothstep(0.08, 0.24, fy) * (1.0 - smoothstep(0.72, 0.88, fy));
        float divider = smoothstep(0.0, 0.10, abs(fract(horiz * 2.2) - 0.5));
        col *= mix(0.74, 1.08, bay) * mix(0.86, 1.04, divider);
      } else {
        // Style 3: Industrial Ribbed Steel & Concrete
        float rib = 0.5 + 0.5 * sin(horiz * 16.0);
        float band = smoothstep(0.0, 0.12, abs(fract(vWorldPos.y * 1.1) - 0.5));
        col *= mix(0.82, 1.08, rib) * mix(0.84, 1.04, band);
      }

      // Subtle warm electric-yellow highway reflection kissing the street-level base
      float yellowBounce = exp(-max(vWorldPos.y, 0.0) * 1.15) * (0.4 + 0.6 * fillLight);
      col += vec3(0.95, 0.86, 0.12) * yellowBounce * 0.09;

      // Crisp luminous Fresnel edge highlight matching the building's district hue!
      col += rimCol * fresnel * (uFacadeStyle < 0.5 ? 0.30 : 0.22) * (0.45 + 0.55 * heightLift);
    }

    }
    float dist = length(cameraPosition - vWorldPos);

   if(uPresentation>0.5){
     bool night=uPresentation>1.5;
     bool glassWall=uFacadeStyle<.5;
     vec3 tone=uUseInstanceRim>.5?vTint:uBaseColor*2.7;
     float height=smoothstep(0.,13.,vWorldPos.y);
     float sun=sunlight(vWorldPos);
     float key=max(0.,dot(N,normalize(vec3(-.72,1.,.44))));
     float back=max(0.,dot(N,normalize(vec3(.48,.16,-.76))));
     float contact=mix(.28,1.,smoothstep(0.,.9,vWorldPos.y));
     vec3 cool=mix(vec3(.21,.55,.88),tone,.64);
     vec3 paint=mix(vec3(.27,.40,.56),tone,.55);
     float rim=pow(1.-clamp(abs(dot(V,N)),0.,1.),3.);
     float keyPower=(night?.51:1.)*(.19+.81*sun);
     float plane=.024+keyPower*(.59*key+.085*max(N.y,0.))+.032*back;
     if(uFacadeStyle>3.5)paint=mix(paint,vec3(.29,.4,.52),.61);
     if(uFacadeStyle>4.5)paint*=.64;
     if(isRoof){
       col=paint*plane*(night?.74:1.04)+vec3(.008,.015,.022);
       col+=vec3(.11,.18,.21)*keyPower*height;
     }else{
       vec3 face=normalize(cross(dFdx(vWorldPos),dFdy(vWorldPos)));
       vec2 along=normalize(vec2(face.z,-face.x)+vec2(.00001));
       float across=dot(vWorldPos.xz,along);
       float level=vWorldPos.y;
       vec2 uv=vec2(across*(glassWall?4.5:3.4),level*(uFacadeStyle>2.5?2.45:3.2));
       #ifdef PARCEL
         if(vCell.x>=0.)uv=vCell.xy;
       #endif
       vec2 fw=max(fwidth(uv),vec2(.001));
       vec2 cell=floor(uv);
       vec2 d=abs(fract(uv)-.5);
       vec2 w=1.-smoothstep(vec2(.38,.19)-fw*.5,vec2(.38,.19)+fw*.5,d);
       float detail=1.-smoothstep(.42,1.08,max(fw.x,fw.y));
       float seed=fract(sin(dot(cell,vec2(12.131,72.331)))*4334.14);
       float run=fract(sin(dot(floor(cell/vec2(4.,1.)),vec2(38.1,25.3)))*1532.7);
       float strip=step(.901,run);
       float lights=step(night?.66:.83,seed);
       // Thin metal dividers and a darker return behind each pane.
       float frame=1.-smoothstep(.013,.066+fw.x*.34,.5-d.x);
       float transom=1.-smoothstep(.022,.082+fw.y*.31,.5-d.y);
       float glazing=glassWall?.86:.33;
       if(uFacadeStyle>=2.8)glazing=.068;
       vec3 sky=vec3(.042,.22,.33)*(.13+.87*sun)*(.35+height);
       vec3 reflection=sky*(.18+.8*rim+.17*sin(across*2.+level*.43));
       col=paint*plane*(glassWall?.44:.85)+reflection*glazing;
       col+=cool*rim*(night?.22:.16)+vec3(.007,.017,.041)*height;
       col*=contact*(1.-detail*.34*(1.-w.x*w.y));
       if(uFacadeStyle<2.8){
         col*=1.-detail*.72*max(frame,transom);
         col+=detail*.044*cool*step(.89,fract(uv.x))*glazing;
       }
       vec3 lamp=mix(vec3(1.,.43,.13),vec3(.32,.84,1.),step(.58,run));
       float on=max(lights*.69,strip)*glazing;
       float divider=1.-smoothstep(.006,.041+fw.x*.14,d.x);
       vec3 windows=mix(lamp,cool*1.35,strip*.61)*on*w.x*w.y*(1.-divider*.68*detail);
       if(uFacadeStyle<2.8)
         col+=mix(cool*(night?.078:.025),windows*(night?1.09:.38),detail)*smoothstep(.12,.39,level);
       if(uFacadeStyle>=2.8){
         float groove=1.-smoothstep(.028,.075+fw.y*.35,abs(fract(level*2.7)-.5));
         col*=1.-.53*groove*detail;
         if(uFacadeStyle==4.)col+=vec3(.012,.036,.061)*keyPower;
       }
       col+=vec3(.06,.012,.003)*exp(-level*2.26);
     }
     if(night){
       if(dist<52.)col=facade(col,V,N,paint,tone,glassWall?1.:0.,height,dist);
       col+=vec3(.006,.002,.013)*(.5+height);
       col*=.75;
       col=mix(col,vec3(.027,.024,.094),.74*smoothstep(32.,134.,dist));
     }else{
       if(dist<52.)col=mix(col,facade(col,V,N,paint,tone,glassWall?1.:0.,height,dist),.55);
       col=mix(col,vec3(.013,.05,.09),smoothstep(100.,238.,dist)*.52);
     }
   }

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    col=mix(vec3(.006,.013,.028)+col*vec3(.064,.112,.22),col,uPower);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Create a luminous CDPR 3D architectural `ShaderMaterial` with configurable
 * facade finish (`0`=glass, `1`=brutalist, `2`=terraced, `3`=industrial).
 */
export function createHoloArchMaterial(
  THREE,
  {
    baseColor = 0x1aa8a6,
    roofColor = 0x5ffce6,
    rimColor = 0x86fff0,
    facadeStyle = 0,
    useInstanceRim = false,
  } = {},
) {
  const uniforms = {
    ...shadowUniforms(),
    ...surfaceUniforms(),
    uBaseColor: { value: new THREE.Color(baseColor) },
    uRoofColor: { value: new THREE.Color(roofColor) },
    uRimColor: { value: new THREE.Color(rimColor) },
    uPresentation: { value: 0 },
    uFogColor: { value: new THREE.Color(OCEAN_VOID_HEX) },
    uFogDensity: { value: 0.0014 },
    uFacadeStyle: { value: facadeStyle },
    uUseInstanceRim: { value: useInstanceRim ? 1.0 : 0.0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: ARCH_BUILDING_VERTEX,
    fragmentShader: ARCH_BUILDING_FRAGMENT,
    transparent: false,
    depthWrite: true,
  });
  return {
    material,
    uniforms,
    setMapTexture() {},
  };
}

export function buildInstancedSkyline(T, buildingList, initialPalette = null) {
  return streetscape(
    buildingList,
    () =>
      createHoloArchMaterial(T, { baseColor: 0x9ab3c1, roofColor: 0xb8c5d3, useInstanceRim: true }).material,
    initialPalette,
  );
}
