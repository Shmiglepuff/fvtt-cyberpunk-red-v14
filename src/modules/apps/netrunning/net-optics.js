import * as T from "../../../assets/three-net.js";

// Derivative-filtered grid on the world XZ plane. Outside the viewable area its
// contrast falls to zero before the plane ends, even looking along the horizon.
const deck = `
 uniform float seconds;
 uniform vec2 node;
 uniform vec3 oldRoom;
 uniform vec2 oldNode;
 uniform vec3 oldColor;
 uniform vec3 signalColor;
 varying vec2 floorPos;
 float grid(vec2 p,float width){
   vec2 lines=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.0001));
   return 1.-smoothstep(.0,width,min(lines.x,lines.y));
 }
 vec3 field(vec2 p,vec2 origin,vec3 tone){
   float d=distance(cameraPosition.xz,floorPos);
   float fade=exp(-.0058*d*d);
   float fine=grid(p*1.6,.83), bold=grid(p*.4,1.08);
   vec2 delta=abs(fract(p*.4-.5)-.5)/max(fwidth(p*.4),vec2(.0001));
   float crosshair=(1.-smoothstep(2.,4.,max(delta.x,delta.y)))*bold;
   float r=distance(p,origin);
   float wave=mod(seconds*3.1,18.);
   float pulse=exp(-36.*abs(r-wave))*0.56+exp(-5.*abs(r-wave))*.16;
   vec3 net=vec3(.017,.046,.065)*(.34*fine+.66*bold+crosshair*2.);
   net+=tone*(pulse*(.25+fine+bold)+.026/(.5+r*r));
   return net*fade;
 }
 void main(){
   vec3 net=field(floorPos,node,signalColor);
   if(dot(oldRoom.xy,oldRoom.xy)>1.){
     vec2 local=floorPos-oldRoom.xy;
     float c=cos(oldRoom.z),s=sin(oldRoom.z);
     vec2 prev=mat2(c,s,-s,c)*local;
     float weight=smoothstep(-1.,1.,length(floorPos)-length(local));
     net=mix(net,field(prev,oldNode,oldColor),weight);
   }
   gl_FragColor=vec4(vec3(.00121,.00182,.00304)+net,1.);
 }`;
const screenVertex = `varying vec2 coord;
 void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`;
// Only emissive fragments write a zero alpha bit in the opaque scene target.
// Threshold the masked samples before convolution to retain fine single pixels.
const blur = `varying vec2 coord;
 uniform sampler2D source;
 uniform vec2 axis;
 uniform bool bright;
 vec3 sampleLight(float offset){
   vec4 c=texture(source,coord+axis*offset);
   if(!bright)return c.rgb;
   float peak=max(max(c.r,c.b),c.g);
   return c.rgb*(1.-c.a)*smoothstep(.64,.89,peak);
 }
 void main(){
   vec3 light=.30*sampleLight(0.);
   light+=.24*(sampleLight(-1.22)+sampleLight(1.22));
   light+=.11*(sampleLight(-2.87)+sampleLight(2.87));
   gl_FragColor=vec4(light,1.);
 }`;
const finish = `varying vec2 coord;
 uniform sampler2D source,halo;
 uniform vec2 pixel;
 uniform float alarm,impact;
 void main(){
   vec2 center=2.*coord-1.;
   float r2=dot(center,center);
   float shock=abs(impact);
   vec2 fringe=pixel*center*r2*(.22+alarm*.79+shock*2.35);
   float band=step(.73,fract(sin(floor(coord.y*49.))*419.3));
   fringe.x+=band*pixel.x*shock*6.;
   vec3 c=vec3(texture(source,coord+fringe).r,texture(source,coord).g,texture(source,coord-fringe).b);
   c+=texture(halo,coord).rgb*.36;
   c*=1.-.16*smoothstep(.35,1.95,r2);
   c+=(impact>0.?vec3(.31,.002,.013):vec3(.004,.18,.17))*shock*smoothstep(.18,1.45,r2);
   c*=.989+.011*sin(2.0943951*gl_FragCoord.y);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }`;
export function optics(renderer, scene) {
  const full = new T.WebGLRenderTarget(1, 1, {
    samples: Math.min(4, renderer.capabilities.maxSamples),
    colorSpace: T.SRGBColorSpace,
  });
  const temp = new T.WebGLRenderTarget(1, 1, { depthBuffer: false }),
    halo = temp.clone();
  const size = new T.Vector2();
  const floor = {
    seconds: { value: 0 },
    node: { value: new T.Vector2() },
    oldRoom: { value: new T.Vector3() },
    oldNode: { value: new T.Vector2() },
    oldColor: { value: new T.Color() },
    signalColor: { value: new T.Color() },
  };
  const surface = new T.Mesh(
    new T.PlaneGeometry(512, 512),
    new T.ShaderMaterial({
      uniforms: floor,
      vertexShader: `varying vec2 floorPos;
  void main(){floorPos=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: deck,
    }),
  );
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = -0.018;
  scene.add(surface);
  const uniforms = {
    source: { value: null },
    axis: { value: new T.Vector2() },
    bright: { value: true },
    halo: { value: halo.texture },
    pixel: { value: new T.Vector2() },
    alarm: { value: 0 },
    impact: { value: 0 },
  };
  const effect = (fragmentShader) =>
    new T.ShaderMaterial({
      uniforms,
      fragmentShader,
      vertexShader: screenVertex,
      depthTest: false,
      depthWrite: false,
    });
  const soften = effect(blur),
    compose = effect(finish);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), soften);
  quad.frustumCulled = false;
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  function pass(input, out, dx, dy) {
    uniforms.source.value = input.texture;
    uniforms.axis.value.set(dx, dy);
    uniforms.bright.value = input === full && !!out;
    quad.material = out ? soften : compose;
    renderer.setRenderTarget(out);
    renderer.render(quad, ortho);
  }
  function draw(camera, level, time, alarm, path, impact = 0) {
    uniforms.impact.value = impact;
    renderer.getDrawingBufferSize(size);
    const x = size.x,
      y = size.y;
    if (x !== full.width || y !== full.height) {
      full.setSize(x, y);
      temp.setSize(x, y);
      halo.setSize(Math.ceil(x / 2), Math.ceil(y / 2));
      uniforms.pixel.value.set(1 / x, 1 / y);
    }
    uniforms.alarm.value = alarm;
    surface.visible = !!level.display;
    if (surface.visible) {
      floor.seconds.value = time;
      if (path) {
        floor.oldRoom.value.set(path.origin.x, path.origin.z, path.rotation);
        floor.oldNode.value.set(path.oldNode.x, path.oldNode.z);
        floor.oldColor.value.setHex(path.oldColor);
      } else floor.oldRoom.value.set(0, 0, 0);
      floor.node.value.set(level.display.position.x, level.display.position.z);
      floor.signalColor.value.setHex(level.color);
    }
    renderer.setRenderTarget(full);
    renderer.render(scene, camera);
    pass(full, temp, 1 / x, 0);
    pass(temp, halo, 0, 1.2 / y);
    pass(full, null, 0, 0);
  }
  function dispose() {
    scene.remove(surface);
    for (const item of [
      surface.geometry,
      surface.material,
      full,
      temp,
      halo,
      quad.geometry,
      soften,
      compose,
    ])
      item.dispose();
  }
  return { draw, dispose };
}
