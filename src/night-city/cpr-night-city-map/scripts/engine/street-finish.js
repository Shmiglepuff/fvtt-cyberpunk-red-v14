import * as T from "../../vendor/three.module.min.js";
import { surfaceGLSL } from "./surfaces.js";
function screenMaterial(atlas, time, scene) {
  return new T.ShaderMaterial({
    uniforms: { atlas: { value: atlas }, clock: time, scene },
    vertexShader: `
    attribute vec4 tile;
    attribute float power;
    varying vec2 vUV;
    varying vec2 point;
    varying float watt,phase,range;
    void main(){
      vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*viewMatrix*p;
      point=uv; vUV=tile.xy+tile.zw*uv;
      watt=power;phase=instanceMatrix[3].x*2.73+instanceMatrix[3].z*3.1;
      range=distance(cameraPosition,p.xyz);
    }`,
    fragmentShader: `
    uniform sampler2D atlas;
    uniform float clock,scene;
    varying vec2 vUV,point;
    varying float watt,phase,range;
    void main(){
      vec3 ink=texture2D(atlas,vUV).rgb;
      float sharp=1.-smoothstep(.004,.023,fwidth(point.y));
      float scan=sin(point.y*574.)*sharp;
      float sweep=1.-smoothstep(0.,.079,abs(fract(clock*.113+phase)*1.21-.107-point.y));
      float mask=min(min(point.x,point.y),min(1.-point.x,1.-point.y));
      ink*=.98+.23*sweep+.078*scan+.055*sin(phase+clock*2.);
      ink+=vec3(.014,.019,.027)*(1.-point.y);
      ink*=mix(.48,1.,smoothstep(.003,.019,mask));
      gl_FragColor=vec4(ink*watt*(scene>1.5?.036:scene>.5?.47:1.)*(1.16-.74*smoothstep(18.,51.,range)),1.);
      #include <colorspace_fragment>
    }`,
  });
}

function coat(accessory, relief, plan, scene, time) {
  return new T.ShaderMaterial({
    uniforms: {
      uPower: { value: 1 },
      uLightPlan: { value: plan },
      uRelief: { value: relief },
      scene,
      uTime: time,
    },
    defines: accessory ? { ASSET: 1 } : {},
    vertexShader: `
     #ifdef ASSET
       attribute vec3 tint;
     #endif
     attribute float energy;
     varying vec2 vUV;
     varying vec3 worldP,worldN;
     varying float isGlass;
     varying vec3 vPaint;
     varying float range;
     void main(){
       vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
       vec3 N=normalize(mat3(instanceMatrix)*normal);
       worldP=p.xyz;worldN=N;
       float sun=max(0.,dot(N,normalize(vec3(-.72,.8,.42))));
       float sky=max(0.,dot(N,normalize(vec3(.4,.13,-.86))));
       vec3 V=normalize(cameraPosition-p.xyz);
       isGlass=energy<=-9.5?energy:(energy<-.5 && normal.z>.5?-energy:0.);
       vUV=uv+step(-9.,energy)*vec2(dot(V,normalize(mat3(instanceMatrix)[0])),V.y)*.093;
       vec3 ink=instanceColor;
       #ifdef ASSET
         ink=tint*mix(ink,vec3(1.),step(.5,energy));
         if(energy<-.5){
          isGlass=0.;
          ink=tint*(energy< -1.5 && energy> -2.5?mix(ink,vec3(1.),.085):vec3(1.));
         }
       #endif

       float rim=pow(max(0.,1.-abs(dot(N,V))),3.);
       vPaint=ink*(vec3(.112,.138,.187)+.58*sun+.17*sky)
             +vec3(.05,.12,.19)*rim+ink*max(energy,0.)*1.45;
       #ifdef ASSET
       if(energy<-.5){
        vec3 R=reflect(-V,N);
        float gloss=energy< -3.5?1.:energy< -1.5?.6:.13;
        float strip=pow(max(0.,1.-abs(R.y-.31)*4.),3.);
        vec3 reflection=mix(vec3(.051,.022,.097),vec3(.27,.58,.82),smoothstep(-.3,.9,R.y));
        vec3 key=normalize(vec3(.54,.82,.39));
        vPaint+=gloss*(reflection*(.08+rim*.43+strip*.34)+vec3(.8,.71,.64)*pow(max(0.,dot(R,key)),42.));
        vPaint+=ink*(.16+.42*max(0.,dot(N,normalize(vec3(.8,.46,-.64)))));
        vPaint*=.61+.39*smoothstep(.002,.054,position.y);
       }
       #endif
       range=distance(cameraPosition,p.xyz);
       gl_Position=projectionMatrix*viewMatrix*p;
     }`,
    fragmentShader: `
     varying vec2 vUV;
     varying vec3 worldP,worldN;
     varying float isGlass;
     varying vec3 vPaint;varying float range;
     uniform float scene,uTime;
     ${surfaceGLSL}
     void main(){
       vec3 base=vPaint;
       if(isGlass>5.5){
        vec2 st=(vUV-.5)*vec2(.92,.93)+.5;
        float blinds=step(.24,fract(st.y*13.))*step(.15,st.y)*step(st.y,.63);
        float glint=smoothstep(.72,.99,cos(st.x*8.+st.y*3.));
        base=base*(.29+blinds*.18+glint*.14)+vec3(.02,.068,.107);
        base+=vec3(.18,.28,.31)*step(.947,st.x);
       }else if(isGlass>4.1){
         vec2 st=vUV;
         float diagonal=smoothstep(.72,1.,cos(st.x*4.+st.y*2.7));
         float blind=step(.16,fract(st.y*19.));
         base*=.26+diagonal*.39+blind*.08;
         base+=vec3(.16,.29,.34)*step(.89,st.y);
         base+=vec3(.041,.096,.138)*step(.42,st.y)*step(st.y,.493);
       }else if(isGlass>2.9){
         float curtain=.81+.17*cos(vUV.x*39.);
         float frame=step(abs(vUV.y-.59),.022)+step(abs(vUV.x-.51),.022);
         base*=curtain*(.97-.47*smoothstep(.54,.91,vUV.y));
         base=mix(base,vec3(.034,.029,.026),min(1.,frame));
       }else if(isGlass>.5){
         vec2 coord=vUV;
         float fade=1.-smoothstep(.025,.17,fwidth(coord.x));
         vec2 uv=coord*vec2(8.,4.);
         float id=fract(sin(dot(floor(uv),vec2(36.13,32.31))+floor(isGlass*10.+.17))*2314.91);
         vec2 cell=fract(uv);
         float vessel=cell.y/(.35+id*.46);
         float shelf=step(.10,cell.y)*step(abs(cell.x-.5),.33-.19*smoothstep(.57,.74,vessel))*step(vessel,1.);
         float label=shelf*step(.22,vessel)*step(vessel,.53);
         float strip=step(.937,fract(uv.y))*step(.12,coord.y);
         float bottles=step(.05,coord.y)*step(coord.y,.698);
         float lintel=smoothstep(.72,.88,coord.y);
         float shine=pow(max(0.,1.-abs(coord.x+coord.y*.39-.65)*4.),3.);
         float back=.85+.34*coord.y+bottles*(strip*1.47-.72*shelf)-.54*lintel;
         base*=mix(1.48,1.28*back,fade);
         base+=vec3(.15,.23,.33)*shine*.54+vec3(.64,.36,.155)*id*shelf*bottles*.45*fade;
         vec3 paper=mix(vec3(.038,.062,.105),vec3(.62,.11,.031),step(.51,id));
         base=mix(base,paper,.64*label*bottles*fade);
         base+=vec3(.39,.84,.83)*label*step(.84,id)*bottles*fade;
         base+=step(.92,vessel)*shelf*fade*vec3(.12,.22,.21);
       }
       vec3 N=normalize(worldN),V=normalize(cameraPosition-worldP);
       float nearMix=1.-smoothstep(8.,25.,range);
       vec3 light=streetLight(worldP.xz).rgb;
       #ifndef ASSET
       vec2 q=abs(N.y)>.6?worldP.xz:vec2(dot(worldP.xz,vec2(N.z,-N.x)),worldP.y);
       vec4 surf=texture2D(uRelief,q*.64);
       vec2 tile=q*vec2(2.4,1.8);
       vec2 aa=fwidth(tile);
       vec2 seam=smoothstep(.471-aa*.31,.50+aa*.65,abs(fract(tile)-.5));
       float join=max(seam.x,seam.y)*(1.-smoothstep(.07,.34,max(aa.x,aa.y)));
       float wear=texture2D(uRelief,q*vec2(.97,.093)).a;
       vec3 n=normalize(N+vec3(surf.r-.5,(surf.b-.5)*.24,surf.g-.5)*.67);
       float ry=pow(1.-abs(dot(n,V)),3.);
       float metal=clamp(.65-(surf.b-.5),0.,1.);
       if(isGlass<.5){
        float patina=(wear-.5)*.57+(surf.a-.5)*.61;
        base*=1.+nearMix*(patina-.44*join*step(-9.,isGlass));
        if(isGlass< -9.5 && N.y>.75){
          vec2 uv0=vUV;
          vec2 fade=fwidth(uv0);
          float bevel=smoothstep(.45,.497,max(abs(uv0.x-.5),abs(uv0.y-.5)));
          base*=1.-bevel*.26;
          if(isGlass< -11.5)base*=.69+.38*step(.41,fract(uv0.x*4.));
          else if(isGlass< -10.5)base=vec3(.009,.014,.026)+.117*step(.67,fract(uv0.x*12.))*step(.083,uv0.y)*step(uv0.y,.917)*(1.-smoothstep(.028,.116,fade.x));
          else base+=vec3(.024,.022,.021)*(surf.a-.47);
        }
        base+=nearMix*metal*(.18*light+.031)*ry;
        if(N.y>.65&&worldP.y<1.38){
          float pool=smoothstep(.43,.64,surf.a)*(.47+surf.b);
          base=damp(worldP,base,nearMix*.57,1.);
          base+=nearMix*pool*ry*(.26*light+vec3(.041,.062,.105));
        }
       }else{
         base+=light*ry*.43+vec3(.018,.054,.064)*metal;
       }
       #endif
       base+=light*(.048+nearMix*.055);
       if(scene>1.5)base*=vec3(.178,.222,.319);
       else if(scene>.5){
         float f=sin(uTime*6.+worldP.z*.34);
         base=base*.71+vec3(.42,.026,.008)*max(f,0.)*exp(-abs(worldP.y))+
           vec3(.014,.11,.62)*max(-f,0.)*exp(-abs(worldP.y));
       }
       gl_FragColor=vec4(mix(base,vec3(.011,.026,.067),smoothstep(20.,59.,range)*.83),1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
  });
}

function actorPrograms(prop) {
  const walking = prop.clone();
  walking.uniforms = prop.uniforms;
  walking.vertexShader = walking.vertexShader
    .replace("void main(){", "attribute vec2 gait; void main(){")
    .replace("vec4(position,1.)", `vec4(stride,1.)`)
    .replace(
      "vec4 p=modelMatrix",
      `vec3 stride=position;
    float phase=gait.x;
    float wave=sin(phase)*sign(position.x)*gait.y;
    float limb=(1.-smoothstep(.032,.118,position.y));
    stride.z+=wave*.031*limb;
    stride.z-=wave*.021*smoothstep(.024,.037,abs(position.x))*smoothstep(.082,.116,position.y)*(1.-smoothstep(.116,.172,position.y));
    stride.y+=max(0.,cos(phase)*sign(position.x))*.011*limb*gait.y+.0025*abs(wave);
    vec4 p=modelMatrix`,
    );

  const mat = prop;
  // Coverage dithering at the open ends of a road preserves the wheelbase.
  const vehicle = mat.clone();
  vehicle.uniforms = mat.uniforms;
  vehicle.vertexShader = mat.vertexShader.replace(
    "void main(){",
    "attribute float coverage; varying float opacityAtEnd;void main(){opacityAtEnd=coverage;",
  );
  vehicle.fragmentShader = mat.fragmentShader.replace(
    "void main(){",
    "varying float opacityAtEnd;void main(){if(opacityAtEnd<.999 && fract(52.982*.99*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>opacityAtEnd)discard;",
  );

  const lightMat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `varying vec2 coord;varying vec3 tint;
   void main(){
     coord=uv*2.-1.;tint=instanceColor;
     gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
    fragmentShader: `varying vec2 coord;varying vec3 tint;
   void main(){
     float d=dot(coord,coord);
     gl_FragColor=vec4(tint,pow(max(0.,1.-d),2.)*.43);
   }`,
  });

  return { walking, vehicle, lightMat };
}

// Only compile program variants that are used by instanced street geometry.
// The material programs can be prepared before downloading any street models.
export function makeFinishes(renderer, camera, world, { plan, relief }) {
  const scene = { value: 0 },
    clock = { value: 0 };
  const panel = coat(false, relief, plan, scene, clock),
    prop = coat(true, relief, plan, scene, clock);
  const { walking, vehicle, lightMat } = actorPrograms(prop);
  const screen = screenMaterial(null, clock, scene),
    plaque = screenMaterial(null, clock, scene),
    numbers = screenMaterial(null, clock, scene);
  const kit = {
    scene,
    clock,
    panel,
    prop,
    walking,
    vehicle,
    lightMat,
    screen,
    plaque,
    numbers,
    dispose() {
      for (const r of [
        kit.atlas,
        kit.board?.tex,
        kit.tags?.tex,
        panel,
        prop,
        walking,
        vehicle,
        lightMat,
        screen,
        plaque,
        numbers,
      ])
        r?.dispose();
    },
  };
  if (renderer.extensions.has("KHR_parallel_shader_compile")) {
    const previews = new T.Group(),
      geo = new T.PlaneGeometry();
    for (const material of [panel, prop, walking, vehicle, lightMat, screen]) {
      const preview = new T.InstancedMesh(geo, material, 1);
      if (material !== screen) preview.setColorAt(0, new T.Color());
      previews.add(preview);
    }
    renderer.compile(previews, camera, world);
    for (const m of previews.children) m.dispose();
    geo.dispose();
  }
  return kit;
}
