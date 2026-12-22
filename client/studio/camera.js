import {
  Box3, Color, Data3DTexture, DirectionalLight, FloatType, HalfFloatType, HemisphereLight, LinearFilter, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, PMREMGenerator,
  PointLight, RepeatWrapping, RGBAFormat, RGFormat, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderTarget, BackSide,
} from "three";

// Takes a "photograph" by averaging many exposures. Between exposures the lights move around inside their windows
// and the camera moves around inside its lens, which gives soft shadows, shaded corners and a real depth of field.

const halton = (i, b) => {
  let [f, r] = [1, 0];
  for (let n = i; n > 0; n = Math.floor(n / b)) {
    f /= b;
    r += f * (n % b);
  }
  return r;
};

const SURFACES = {
  wood: ["#b58a62", "#96704b", "#b48b60", "#987049", "#c9a678", "#ba9568", "#bfa888", "#a68b6b"],
  cloth: ["#ddd2be", "#9d5a42", "#e6d9c0", "#d9cfbd", "#c79a4b"],
  stone: ["#d9cbb6"],
  wicker: ["#a98257", "#8f6c43", "#c6a075"],
  glaze: ["#566878", "#4a5a69", "#a25f45", "#f1ece1", "#b99150", "#3a5345", "#304739"],
  plaster: ["#e4ddd0", "#ece6da", "#d9d0c0", "#cfd3c6", "#dcc7b4", "#c9b8a4", "#8f9a86", "#e9e4da"],
};
const kindOf = (color) => Object.keys(SURFACES).find((k) => SURFACES[k].includes(`#${color.getHexString()}`)) || (color.getHexString() === "dfe3e0" ? "mirror" : "plain");

const NOISE = `
varying vec3 vLocal;
varying vec3 position0;
uniform vec3 uLong;
uniform float uMid;
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
uniform highp sampler3D uNoise;
float n3(vec3 p){ return texture(uNoise, p/64.).r; }
float fbm(vec3 p){ return texture(uNoise, p/8.).g; }
`;

/** Repeating noise, worked out once: fine grain in red, clouds in green. */
const noise = (() => {
  const n = 64;
  const grain = Float32Array.from({ length: n ** 3 }, () => Math.random());
  const at = (x, y, z) => grain[(x % n) + (y % n) * n + (z % n) * n * n];
  const smooth = (x, y, z, cells) => {
    const [px, py, pz] = [x, y, z].map((v) => (v / n) * cells);
    const [ix, iy, iz] = [px, py, pz].map(Math.floor);
    const [fx, fy, fz] = [px - ix, py - iy, pz - iz].map((f) => f * f * (3 - 2 * f));
    let sum = 0;
    for (let k = 0; k < 8; k += 1) {
      const [a, b, c] = [k & 1, (k >> 1) & 1, k >> 2];
      sum += at((ix + a) % cells, (iy + b) % cells, ((iz + c) % cells) + cells) * (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (c ? fz : 1 - fz);
    }
    return sum;
  };
  const data = new Uint8Array(n ** 3 * 2);
  for (let z = 0, i = 0; z < n; z += 1) for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1, i += 2) {
    data[i] = at(x, y, z) * 255;
    data[i + 1] = (smooth(x, y, z, 8) * 0.5 + smooth(x, y, z, 16) * 0.3 + smooth(x, y, z, 32) * 0.2) * 255;
  }
  const texture = new Data3DTexture(data, n, n, n);
  Object.assign(texture, { format: RGFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return texture;
})();
const TOUCH = {
  wood: `float along = dot(vLocal, uLong); vec3 across = vLocal - along*uLong;
    vec3 q = across*1. + uLong*along*.045;
    float wave = fbm(q*22.+along*.6)*2.2; float ring = .5+.5*sin((across.x+across.y*.8+across.z*.6)*150.+wave*7.);
    float pores = n3(q*620.); T = .80 + .17*ring*.55 + .20*fbm(q*95.) + .09*pores; H = pores*.00006;`,
  cloth: `float a = n3(vLocal*vec3(1500.,210.,1500.)), b = n3(vLocal*vec3(210.,1500.,210.)); T = .84 + .12*a + .12*b + .06*fbm(vLocal*18.); H = (a+b)*.00028;`,
  wicker: `float a = n3(vLocal*vec3(260.,900.,260.)); T = .72 + .38*a + .14*fbm(vLocal*40.); H = a*.0009;`,
  glaze: `vec3 c = floor(vLocal*330.); vec3 o = vec3(h31(c),h31(c+9.),h31(c+21.)); float d = length(fract(vLocal*330.)-(.25+.5*o));
    float dots = step(.955,h31(c+40.))*smoothstep(.34,.12,d); T = .955 + .08*fbm(vLocal*26.) - .34*dots;`,
  plaster: `float f = fbm(vLocal*2.6), g = fbm(vLocal*17.); T = .93 + .09*f + .05*g; H = g*.0016;`,
  stone: `float a = fbm(vLocal*vec3(9.,60.,9.)), b = fbm(vLocal*vec3(70.,160.,70.)); float pits = smoothstep(.66,.74,b); T = .84 + .26*a - .2*pits; H = -pits*.0006;`,
  plain: `T = 1.;`,
  mirror: `T = 1.;`,
};

/** Gives each material the grain, weave or speckle that goes with its colour. */
function finish(scene) {
  scene.traverse((o) => {
    if (!o.isMesh || !o.material.isMeshStandardMaterial || o.material.userData.done) return;
    const m = o.material;
    m.userData.done = true;
    const kind = o.userData.kind || kindOf(m.color);
    const size = new Vector3();
    o.geometry.computeBoundingBox();
    o.geometry.boundingBox.getSize(size);
    const long = size.y >= size.x && size.y >= size.z ? new Vector3(0, 1, 0) : size.x >= size.z ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    if (kind === "glaze") Object.assign(m, { roughness: 0.42 });
    m.envMapIntensity = m.metalness > 0.5 ? 1.15 : kind === "glaze" ? 0.45 : 0.18;
    m.onBeforeCompile = (s) => {
      s.uniforms.uLong = { value: long };
      s.uniforms.uNoise = { value: noise };
      s.uniforms.uMid = { value: ((o.geometry.boundingBox.min.y + o.geometry.boundingBox.max.y) / 2) * o.getWorldScale(new Vector3()).y };
      s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 vLocal;\nvarying vec3 position0;\nvoid main() {\n position0 = position * length(modelMatrix[1].xyz);\n vLocal = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)) + modelMatrix[3].xyz * .37;");
      // A mirror shows the far side of the room: a bright window, softly out of focus.
      if (kind === "mirror") s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `#include <opaque_fragment>
        { vec3 q = vLocal; float sweep = smoothstep(-.35, .55, q.x*.9 + (q.y-q.y*.35)*.5 - .12);
          float pane = smoothstep(.16,.02,abs(q.x+.08-(q.y*.12))) * smoothstep(.2,.45,q.y);
          gl_FragColor.rgb = mix(vec3(.40,.37,.32), vec3(.66,.62,.55), sweep) + pane*vec3(.26,.24,.20); }`);
      s.fragmentShader = s.fragmentShader
        .replace("void main() {", `${NOISE}\nvoid main() {`)
        .replace("#include <color_fragment>", `#include <color_fragment>\n float T = 1., H = 0.; ${TOUCH[kind]} diffuseColor.rgb *= T;`)
        // The light inside a shade is strongest beside the bulb.
        .replace("#include <emissivemap_fragment>", o.material.emissiveIntensity > 0 && kind === "cloth" ? "{ float t = position0.y - uMid + .01; totalEmissiveRadiance *= .34 + 1.5*exp(-t*t/.0075); }" : "")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
            vec3 g = sign(det) * (dFdx(H) * r1 + dFdy(H) * r2); normal = normalize(max(abs(det), 1e-9) * normal - g); }`);
    };
    m.customProgramCacheKey = () => kind + (o.material.emissiveIntensity > 0);
    m.needsUpdate = true;
  });
}

/** What shiny things see: a large window on one side of a warm room. */
function surroundings(gl) {
  const room = new Scene();
  room.add(new Mesh(new SphereGeometry(10, 32, 16), new MeshBasicMaterial({ color: new Color(0.42, 0.39, 0.35), side: BackSide })));
  for (const [x, y, z, w, h, power] of [[-6, 3, 4, 4, 6, 7], [5, 4, 5, 2, 4, 1.6], [0, 8, 1, 8, 5, 1.4]]) {
    const pane = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(power, power * 0.96, power * 0.88), side: 2 }));
    pane.position.set(x, y, z);
    pane.lookAt(0, 0, 0);
    room.add(pane);
  }
  const maker = new PMREMGenerator(gl);
  const { texture } = maker.fromScene(room, 0.02);
  maker.dispose();
  return texture;
}

const FULL = new PlaneGeometry(2, 2);
const quad = (fragmentShader, uniforms) => {
  const scene = new Scene();
  scene.add(new Mesh(FULL, new ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader })));
  return { scene, uniforms };
};
const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

export async function photograph({ gl, scene, camera }, shot) {
  const { w, h, samples = 32, eye, look, fov = 24, lens = 0, focus, sun = {}, sky = 2.6, bounce = 0.55, reach = 2, exposure = 1, lamps = [], seed = 0 } = shot;
  gl.setPixelRatio(1);
  gl.setSize(w, h, false);
  camera.fov = fov;
  camera.aspect = w / h;
  camera.near = 0.02;
  camera.far = 60;
  finish(scene);
  scene.environment ??= surroundings(gl);
  scene.environmentIntensity = shot.shine ?? 0.55;

  const rig = [];
  const add = (light) => { scene.add(light); if (light.target) scene.add(light.target); rig.push(light); return light; };
  const shadowed = (color, map) => {
    const l = add(new DirectionalLight(color, 1));
    l.castShadow = true;
    l.shadow.mapSize.set(map, map);
    Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: 24 });
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = (reach / map) * 2.4;
    return l;
  };
  const target = new Vector3(...(shot.center || look));
  const key = sun.power ? shadowed(sun.color || "#ffe9c9", 2048) : null;
  const dome = [0, 1, 2].map(() => shadowed(shot.skyColor || "#fff8ee", 1024));
  add(new HemisphereLight(shot.skyColor || "#fff6e8", shot.ground || "#d8c7ad", bounce));
  const bulbs = lamps.map((lamp) => {
    const l = add(new PointLight(lamp.color || "#ffb866", lamp.power, 0, 2));
    l.castShadow = true;
    l.shadow.mapSize.set(1024, 1024);
    Object.assign(l.shadow.camera, { near: 0.01, far: 12 });
    l.shadow.bias = -0.002;
    l.shadow.normalBias = 0.004;
    return { l, lamp };
  });

  const frame = new WebGLRenderTarget(w, h, { type: HalfFloatType, format: RGBAFormat });
  let [a, b] = [0, 1].map(() => new WebGLRenderTarget(w, h, { type: FloatType, format: RGBAFormat, depthBuffer: false }));
  const mix = quad("uniform sampler2D A, B; uniform float k; varying vec2 v; void main(){ gl_FragColor = mix(texture2D(A, v), min(texture2D(B, v), vec4(12.)), k); }", { A: { value: null }, B: { value: null }, k: { value: 1 } });

  const eyeAt = new Vector3(...eye);
  const lookAt = new Vector3(...look);
  const forward = lookAt.clone().sub(eyeAt).normalize();
  const right = forward.clone().cross(new Vector3(0, 1, 0)).normalize();
  const up = right.clone().cross(forward);
  const depth = focus ? new Vector3(...focus).sub(eyeAt).dot(forward) : eyeAt.distanceTo(lookAt);
  const sharp = eyeAt.clone().addScaledVector(forward, depth);
  const sunWay = new Vector3(...(sun.from || [-3, 4, 3])).normalize();
  const sunA = new Vector3(0, 1, 0).cross(sunWay).normalize();
  const sunB = sunWay.clone().cross(sunA);

  for (let i = 0; i < samples; i += 1) {
    const n = i + 1 + seed;
    camera.setViewOffset(w, h, halton(n, 2) - 0.5, halton(n, 3) - 0.5, w, h);
    const [r, t] = [lens * Math.sqrt(halton(n, 5)), halton(n, 7) * Math.PI * 2];
    camera.position.copy(eyeAt).addScaledVector(right, r * Math.cos(t)).addScaledVector(up, r * Math.sin(t));
    camera.lookAt(sharp);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    if (key) {
      const [q, u] = [(sun.size ?? 0.06) * Math.sqrt(halton(n, 11)), halton(n, 13) * Math.PI * 2];
      key.position.copy(sunWay).addScaledVector(sunA, q * Math.cos(u)).addScaledVector(sunB, q * Math.sin(u)).normalize().multiplyScalar(10).add(target);
      key.target.position.copy(target);
      key.intensity = sun.power;
    }
    dome.forEach((l, d) => {
      const m = i * 3 + d + 1 + seed;
      const way = new Vector3((halton(m, 2) * 2 - 1) * 1.1, 0.12 + halton(m, 3), halton(m, 5) * 1.25 - 0.12).normalize();
      l.position.copy(way).multiplyScalar(10).add(target);
      l.target.position.copy(target);
      l.intensity = (sky / 3) * (0.55 + 0.9 * Math.max(0, way.dot(sunWay)));
    });
    bulbs.forEach(({ l, lamp }, k) => l.position.set(...lamp.at).add(new Vector3(halton(n, 2 + k) - 0.5, halton(n, 3) - 0.5, halton(n, 5) - 0.5).multiplyScalar(lamp.size ?? 0.05)));
    gl.setRenderTarget(frame);
    gl.clear();
    gl.render(scene, camera);
    Object.assign(mix.uniforms.A, { value: a.texture });
    Object.assign(mix.uniforms.B, { value: frame.texture });
    mix.uniforms.k.value = 1 / (i + 1);
    gl.setRenderTarget(b);
    gl.render(mix.scene, flat);
    [a, b] = [b, a];
    if (i % 4 === 3) await new Promise((done) => setTimeout(done, shot.rest || 0)); // `rest` lets a small computer cool down
  }

  // Developing: exposure, a gentle film curve, a trace of grain.
  const develop = quad(`uniform sampler2D A; uniform float e; varying vec2 v;
    vec3 curve(vec3 x){ return clamp((x*(2.43*x+.05))/(x*(2.26*x+.62)+.10), 0., 1.); }
    float g(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec3 c = texture2D(A, v).rgb * e; float l = dot(c, vec3(.2126,.7152,.0722));
      c = mix(vec3(l), c, .93); c = curve(c*.78); c = mix(c*12.92, 1.055*pow(max(c,1e-5), vec3(1./2.4))-.055, step(.0031308, c));
      c += (g(gl_FragCoord.xy)-.5)*.012; gl_FragColor = vec4(c, 1.); }`, { A: { value: a.texture }, e: { value: exposure } });
  gl.setRenderTarget(null);
  gl.render(develop.scene, flat);
  const picture = gl.domElement.toDataURL("image/webp", shot.quality ?? 0.84);

  camera.clearViewOffset();
  camera.position.copy(eyeAt);
  camera.lookAt(lookAt);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const spots = Object.fromEntries((shot.spots || []).map((name) => {
    const box = new Box3().setFromObject(scene.getObjectByName(name));
    const p = box.getCenter(new Vector3()).project(camera);
    return [name, [Math.round((p.x + 1) * 500) / 10, Math.round((1 - p.y) * 500) / 10]];
  }));
  for (const light of rig) { scene.remove(light); if (light.target) scene.remove(light.target); light.dispose(); }
  for (const target of [frame, a, b]) target.dispose();
  return { picture, spots };
}
export { Box3, Vector3 };
