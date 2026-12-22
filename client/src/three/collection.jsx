import { useLayoutEffect, useMemo, useRef } from "react";
import { CatmullRomCurve3, DoubleSide, LatheGeometry, Object3D, Path, Shape, SplineCurve, Vector2, Vector3 } from "three";
import { Block, F, Leg, Skin, Stuffed, Turning } from "./furniture.jsx";
import { Bulb, Shade } from "./glow.jsx";

// The second collection, in metres. Every object stands on y = 0.
const K = {
  ...F, rust: "#9d5a42", oat: "#ddd2be", linen: "#e6d9c0", mustard: "#c79a4b", stone: "#d9cbb6", white: "#f1ece1", ink: "#2c2a26", slate: "#566878", ochre: "#b99150", clay: "#a25f45", green: "#3a5345",
  willow: "#a98257", willowDark: "#8f6c43", leaf: "#6f8a63", leafDark: "#54714d", soil: "#4b382b", bark: "#7a6650",
};

const Part = ({ color, material, children, ...props }) => <mesh castShadow receiveShadow {...props}>{children}<Skin color={color} {...material} /></mesh>;
const Post = ({ r, r2 = r, h, y = 0, x = 0, z = 0, sides = 40, ...props }) => <Part position={[x, y + h / 2, z]} {...props}><cylinderGeometry args={[r2, r, h, sides]} /></Part>;
const Hoop = ({ r, tube, y, ...props }) => <Part position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} {...props}><torusGeometry args={[r, tube, 12, 56]} /></Part>;
function Bent({ points, r, color, material }) {
  const curve = useMemo(() => new CatmullRomCurve3(points.map((p) => new Vector3(...p))), [points]);
  return <Part color={color} material={material}><tubeGeometry args={[curve, 48, r, 16]} /></Part>;
}

/** Turned like a pot, then pressed into flutes all the way round. */
function Fluted({ points, flutes, depth, color, material, ...props }) {
  const geometry = useMemo(() => {
    const g = new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), flutes * 8);
    const at = g.attributes.position;
    for (let i = 0; i < at.count; i += 1) {
      const [x, z] = [at.getX(i), at.getZ(i)];
      const k = 1 - depth * (0.5 + 0.5 * Math.cos(Math.atan2(x, z) * flutes)) ** 2;
      at.setX(i, x * k);
      at.setZ(i, z * k);
    }
    g.computeVertexNormals();
    return g;
  }, [points, flutes, depth]);
  return <mesh geometry={geometry} castShadow receiveShadow {...props}><Skin color={color} side={DoubleSide} {...material} /></mesh>;
}

/** The same "random" numbers every time, so a plant always looks like itself. */
function dice(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
/** Rounds a turned outline between its points. Corners stay where a point is given twice. */
const soften = (points) => new SplineCurve(points.map(([r, y]) => new Vector2(r, y))).getPoints(points.length * 6).map((p) => [Math.max(0, p.x), p.y]);
const holder = new Object3D();
/** Many small leaves drawn at once. `places` holds [position, direction, size] for each. */
function Leaves({ places, color, wide = 0.34 }) {
  const mesh = useRef(null);
  useLayoutEffect(() => {
    places.forEach(([at, way, size], i) => {
      holder.position.copy(at).addScaledVector(way, size);
      holder.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way);
      holder.rotateY(i * 1.7);
      holder.scale.set(size * wide, size, size * 0.09);
      holder.updateMatrix();
      mesh.current.setMatrixAt(i, holder.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingBox();
    mesh.current.computeBoundingSphere();
  }, [places, wide]);
  return <instancedMesh ref={mesh} args={[undefined, undefined, places.length]} castShadow receiveShadow><sphereGeometry args={[1, 10, 8]} /><Skin color={color} roughness={0.65} /></instancedMesh>;
}

export const Sofa = () => (
  <>
    {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Post key={`${x}${z}`} r={0.018} r2={0.026} h={0.11} x={x * 0.74} z={z * 0.32} color={K.oakDark} />))}
    <Block size={[1.72, 0.2, 0.86]} radius={0.06} color={K.rust} position={[0, 0.2, 0]} />
    <Block size={[1.72, 0.52, 0.2]} radius={0.095} color={K.rust} position={[0, 0.46, -0.34]} rotation={[-0.07, 0, 0]} />
    {[-1, 1].map((s) => (
      <group key={s}>
        <Block size={[0.19, 0.4, 0.86]} radius={0.092} color={K.rust} position={[s * 0.78, 0.36, 0.005]} />
        <Stuffed size={[0.7, 0.72, 0.2]} power={9} color={K.rust} position={[s * 0.345, 0.375, 0.06]} rotation={[-Math.PI / 2, 0, 0]} />
        <Stuffed size={[0.69, 0.42, 0.2]} power={6} color={K.rust} position={[s * 0.345, 0.62, -0.21]} rotation={[-0.24, 0, 0]} />
      </group>
    ))}
    <Stuffed size={[0.44, 0.44, 0.15]} power={2.6} pinch={0.05} color={K.oat} position={[-0.47, 0.63, -0.03]} rotation={[-0.36, 0.22, 0.08]} />
  </>
);

const STONE_TOP = [[0, 0.33], [0.4, 0.33], [0.412, 0.336], [0.416, 0.348], [0.412, 0.36], [0.4, 0.366], [0, 0.366]];
const AROUND = Array.from({ length: 40 }, (_, i) => (i / 40) * Math.PI * 2);
export const CoffeeTable = () => (
  <>
    <Post r={0.275} h={0.33} color={K.oakDark} sides={64} />
    {AROUND.map((a) => <Post key={a} r={0.0225} h={0.33} x={Math.sin(a) * 0.278} z={Math.cos(a) * 0.278} color={K.oak} sides={16} />)}
    <Turning points={STONE_TOP} color={K.stone} material={{ roughness: 0.4 }} />
  </>
);

/** A curved strip, as seen from above. */
function useBow(r, thick, spread) {
  return useMemo(() => {
    const [a, b] = [-Math.PI / 2 - spread, -Math.PI / 2 + spread];
    const shape = new Shape();
    shape.absarc(0, 0, r, a, b, false);
    shape.absarc(0, 0, r - thick, b, a, true);
    shape.closePath();
    return shape;
  }, [r, thick, spread]);
}
export function DiningChair() {
  const bow = useBow(0.235, 0.022, 1.45);
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Leg foot={[s * 0.2, 0.2]} top={[s * 0.175, 0.165]} height={0.45} r={0.012} r2={0.018} color={K.oak} />
          <Leg foot={[s * 0.2, -0.24]} top={[s * 0.19, -0.115]} height={0.69} r={0.012} r2={0.014} color={K.oak} />
        </group>
      ))}
      <Part color={K.oak} position={[0, 0.425, 0]} scale={[1, 1, 0.96]}><cylinderGeometry args={[0.232, 0.222, 0.03, 72]} /></Part>
      <Part color={K.oat} position={[0, 0.447, 0]} scale={[1, 0.16, 0.96]} material={{ roughness: 0.95 }}><sphereGeometry args={[0.222, 56, 28]} /></Part>
      <Part color={K.oak} position={[0, 0.735, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <extrudeGeometry args={[bow, { depth: 0.1, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 4, curveSegments: 48 }]} />
      </Part>
    </>
  );
}

const Books = ({ list, ...props }) => {
  let x = 0;
  return (
    <group {...props}>
      {list.map(([w, h, color, lean = 0], i) => {
        const at = x + w / 2;
        x += w + 0.002 + Math.abs(lean) * 0.09;
        return <Block key={i} size={[w, h, 0.17]} radius={0.004} color={color} position={[at + Math.abs(lean) * 0.05, h / 2 + 0.002, 0]} rotation={[0, 0, lean]} />;
      })}
    </group>
  );
};
const SHELF = [0.1, 0.45, 0.8, 1.15, 1.5];
export const Bookcase = () => (
  <>
    {[-1, 1].map((s) => <Block key={s} size={[0.03, 1.62, 0.3]} color={K.oak} position={[s * 0.46, 0.81, 0]} />)}
    {SHELF.map((y) => <Block key={y} size={[0.89, 0.026, 0.29]} color={K.oak} position={[0, y, 0]} />)}
    {[0.275, 0.975].map((y) => <Block key={y} size={[0.89, 0.05, 0.012]} color={K.oak} position={[0, y + 0.13, -0.14]} />)}
    <Books position={[-0.42, 0.813, 0]} list={[[0.035, 0.25, K.green], [0.028, 0.22, K.white], [0.045, 0.27, K.clay], [0.03, 0.23, K.slate], [0.026, 0.24, K.ink, -0.16]]} />
    <Books position={[0.12, 0.463, 0]} list={[[0.04, 0.26, K.ochre], [0.03, 0.22, K.ink], [0.034, 0.24, K.white], [0.04, 0.25, K.green], [0.03, 0.21, K.clay], [0.028, 0.24, K.slate]]} />
    <Turning points={[[0, 0], [0.045, 0], [0.075, 0.03], [0.082, 0.08], [0.06, 0.14], [0.028, 0.17], [0.03, 0.2], [0.024, 0.2], [0.02, 0.17], [0, 0.165]]} color={K.white} position={[0.24, 1.163, 0]} />
    <Block size={[0.24, 0.03, 0.18]} radius={0.004} color={K.clay} position={[-0.24, 1.18, 0]} />
    <Block size={[0.21, 0.026, 0.16]} radius={0.004} color={K.white} position={[-0.25, 1.209, 0]} rotation={[0, 0.12, 0]} />
    <Turning points={[[0, 0], [0.05, 0], [0.1, 0.05], [0.115, 0.085], [0.108, 0.085], [0.09, 0.05], [0, 0.015]]} color={K.slate} position={[-0.2, 0.463, 0]} />
  </>
);

const DOME_FOOT = soften([[0, 0], [0.082, 0], [0.09, 0.006], [0.09, 0.016], [0.07, 0.034], [0.046, 0.062], [0.036, 0.1], [0.034, 0.24], [0, 0.24]]);
const DOME = [[0.012, 0.388], [0.05, 0.384], [0.095, 0.366], [0.135, 0.332], [0.158, 0.288], [0.165, 0.244], [0.161, 0.236], [0.155, 0.244], [0.147, 0.286], [0.126, 0.324], [0.09, 0.354], [0.04, 0.37]];
const profile = (points) => points.map(([r, y]) => new Vector2(r, y));
const DOME_SHAPE = profile(soften(DOME));
export const DomeLamp = ({ lit }) => (
  <>
    <Turning points={DOME_FOOT} color={K.white} />
    <Shade lit={lit} color={K.white} glow={0.5}><latheGeometry args={[DOME_SHAPE, 72]} /></Shade>
    <Part color={K.brass} position={[0, 0.392, 0]} material={{ metalness: 0.9, roughness: 0.32 }}><sphereGeometry args={[0.013, 24, 16]} /></Part>
    <Bulb lit={lit} position={[0, 0.27, 0]} power={0.5} r={0.03} />
  </>
);

const REACH = [[0, 0.02, 0], [0, 0.6, 0], [0, 1.15, 0], [0.03, 1.4, 0], [0.14, 1.55, 0], [0.3, 1.55, 0], [0.39, 1.45, 0], [0.4, 1.37, 0]];
const BELL = profile([[0.012, 0.15], [0.035, 0.145], [0.06, 0.12], [0.09, 0.075], [0.13, 0.03], [0.165, 0], [0.16, -0.003], [0.124, 0.024], [0.084, 0.066], [0.05, 0.11], [0.02, 0.13]]);
export const FloorLamp = ({ lit }) => (
  <group position={[-0.14, 0, 0]}>
    <Turning points={[[0, 0], [0.15, 0], [0.155, 0.006], [0.153, 0.018], [0.03, 0.026], [0.016, 0.04], [0, 0.04]]} color={K.ink} />
    <Bent points={REACH} r={0.0085} color={K.ink} />
    <group position={[0.4, 1.23, 0]}>
      <Shade lit={lit} color={K.forest} glow={0}><latheGeometry args={[BELL, 64]} /></Shade>
      <Post r={0.013} h={0.03} y={0.14} color={K.brass} material={{ metalness: 0.9, roughness: 0.32 }} />
      <Bulb lit={lit} position={[0, 0.02, 0]} power={2.4} r={0.034} />
    </group>
  </group>
);

const PAPER = Array.from({ length: 141 }, (_, i) => {
  const a = (i / 140) * Math.PI;
  const r = 0.168 - 0.0036 * Math.abs(Math.cos(a * 15));
  return new Vector2(Math.max(0.028, Math.sin(a) * r), 0.262 - Math.cos(a) * r * 0.94);
});
export const GlobeLamp = ({ lit }) => (
  <>
    {[0.4, 0.4 + (Math.PI * 2) / 3, 0.4 + (Math.PI * 4) / 3].map((a) => <Leg key={a} foot={[Math.cos(a) * 0.105, Math.sin(a) * 0.105]} top={[Math.cos(a) * 0.075, Math.sin(a) * 0.075]} height={0.15} r={0.006} r2={0.008} color={K.oak} />)}
    <Hoop r={0.078} tube={0.007} y={0.115} color={K.oak} />
    <Shade lit={lit} color={K.linen} glow={0.9}><latheGeometry args={[PAPER, 72]} /></Shade>
    <Bulb lit={lit} position={[0, 0.262, 0]} power={0.7} r={0.03} />
  </>
);

const plate = (r) => [[0, 0], [r * 0.62, 0], [r * 0.66, 0.002], [r * 0.95, 0.014], [r, 0.019], [r * 0.985, 0.0215], [r * 0.93, 0.0175], [r * 0.66, 0.007], [0, 0.006]];
const [DINNER, SMALL] = [plate(0.138), plate(0.1)];
export const Plates = () => (
  <>
    {[0, 1, 2, 3].map((i) => <Turning key={i} points={DINNER} color={i % 2 ? K.slate : K.white} position={[0, i * 0.0145, 0]} />)}
    {[0, 1, 2, 3].map((i) => <Turning key={i} points={SMALL} color={i % 2 ? K.white : K.ochre} position={[0.004 * (i - 1), 0.052 + i * 0.0125, 0]} />)}
  </>
);

const GLASS = [[0, 0], [0.029, 0], [0.033, 0.004], [0.041, 0.1], [0.0385, 0.1], [0.031, 0.012], [0, 0.011]];
const Tumbler = ({ color, ...props }) => (
  <group {...props}>
    <Turning points={[[0, 0.012], [0.0305, 0.012], [0.0345, 0.058], [0, 0.058]]} color={color} material={{ transparent: true, opacity: 0.4, roughness: 0.08 }} />
    <Fluted points={GLASS} flutes={18} depth={0.07} color={color} material={{ transparent: true, opacity: 0.55, roughness: 0.08, depthWrite: false }} />
    <Hoop r={0.0398} tube={0.0013} y={0.1} color={color} material={{ roughness: 0.1 }} />
  </group>
);
export const Tumblers = () => <><Tumbler color="#c98b4a" position={[-0.05, 0, -0.014]} /><Tumbler color="#5f8f7d" position={[0.046, 0, 0.026]} /></>;

function paddle(w, h) {
  const [x, r, grip] = [w / 2, 0.035, 0.026];
  const s = new Shape();
  s.moveTo(-x + r, 0);
  s.lineTo(x - r, 0);
  s.quadraticCurveTo(x, 0, x, r);
  s.lineTo(x, h - 0.05);
  s.bezierCurveTo(x, h + 0.01, grip, h, grip, h + 0.05);
  s.lineTo(grip, h + 0.1);
  s.absarc(0, h + 0.1, grip, 0, Math.PI, false);
  s.lineTo(-grip, h + 0.05);
  s.bezierCurveTo(-grip, h, -x, h + 0.01, -x, h - 0.05);
  s.lineTo(-x, r);
  s.quadraticCurveTo(-x, 0, -x + r, 0);
  s.holes.push(new Path().absarc(0, h + 0.1, 0.009, 0, Math.PI * 2, true));
  return s;
}
const [BROAD, NARROW] = [paddle(0.23, 0.3), paddle(0.15, 0.36)];
const PLANK = { depth: 0.016, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 3, curveSegments: 32 };
export const ServingBoards = () => (
  <group position={[0, 0.003, 0]}>
    <Part color={K.oakDark} position={[0.07, 0, -0.045]} rotation={[-0.12, 0, -0.04]}><extrudeGeometry args={[NARROW, PLANK]} /></Part>
    <Part color={K.oak} position={[-0.04, 0, 0.0]} rotation={[-0.16, 0, 0]}><extrudeGeometry args={[BROAD, PLANK]} /></Part>
  </group>
);

const mill = (h) => soften([[0, 0], [0.028, 0], [0.03, 0.004], [0.03, 0.02], [0.024, 0.036], [0.018, h * 0.4], [0.021, h * 0.6], [0.0255, h * 0.7], [0.0255, h * 0.725], [0.019, h * 0.735], [0.019, h * 0.745], [0.026, h * 0.76], [0.0275, h * 0.84], [0.022, h * 0.92], [0.01, h * 0.955], [0, h * 0.958]]);
const [PEPPER, SALT] = [mill(0.22), mill(0.165)];
const Mill = ({ points, h, color, ...props }) => (
  <group {...props}><Turning points={points} color={color} /><Part color={K.brass} position={[0, h * 0.97, 0]} material={{ metalness: 0.9, roughness: 0.32 }}><sphereGeometry args={[0.0075, 20, 14]} /></Part></group>
);
export const Mills = () => <><Mill points={PEPPER} h={0.22} color={K.oakDark} position={[-0.036, 0, -0.01]} /><Mill points={SALT} h={0.165} color="#e2cda6" position={[0.04, 0, 0.022]} /></>;

const Oval = ({ r, h, y, color, lid, turn = 0 }) => (
  <group position={[0, y, 0]} rotation={[0, turn, 0]} scale={[1, 1, 0.72]}>
    <Post r={r} h={h * 0.72} color={color} sides={72} />
    <Post r={r + 0.003} h={h * 0.36} y={h * 0.64} color={lid} sides={72} />
  </group>
);
export const OvalBoxes = () => (
  <>
    <Oval r={0.125} h={0.085} y={0} color="#46604f" lid="#4d6957" />
    <Oval r={0.102} h={0.074} y={0.085} color="#c39a55" lid="#caa15c" turn={0.1} />
    <Oval r={0.08} h={0.062} y={0.159} color="#a86549" lid="#af6c50" turn={-0.06} />
  </>
);

const COILS = Array.from({ length: 23 }, (_, i) => ({ y: 0.013 + i * 0.0212, r: 0.176 + Math.sin((i / 22) * Math.PI * 0.62) * 0.032 }));
export const Hamper = () => (
  <>
    <Post r={0.18} r2={0.2} h={0.48} color={K.willowDark} />
    {COILS.map(({ y, r }, i) => <Hoop key={y} r={r} tube={0.0125} y={y} color={i % 6 === 4 ? K.willowDark : K.willow} />)}
    <Post r={0.215} r2={0.19} h={0.03} y={0.492} color={K.willowDark} />
    {[0.205, 0.182, 0.159, 0.136, 0.113, 0.09, 0.067, 0.044, 0.021].map((r, i) => <Hoop key={r} r={r} tube={0.0125} y={0.51 + i * 0.0032} color={i === 0 ? K.willowDark : K.willow} />)}
    <Part color="#7c4f33" position={[0, 0.54, 0]}><torusGeometry args={[0.032, 0.0065, 12, 32, Math.PI]} /></Part>
    {[-1, 1].map((s) => <Part key={s} color="#7c4f33" position={[s * 0.214, 0.36, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, -1, 1]}><torusGeometry args={[0.04, 0.0065, 12, 32, Math.PI]} /></Part>)}
  </>
);

const TWIGS = [
  [[0, 0.3, 0], [-0.012, 0.38, 0.004], [-0.05, 0.47, 0.01], [-0.066, 0.56, 0.012]],
  [[0, 0.3, 0], [0.012, 0.4, 0], [0.034, 0.5, -0.008], [0.076, 0.6, -0.01]],
  [[0, 0.3, 0], [0.004, 0.4, 0.008], [0.0, 0.51, 0.014], [-0.012, 0.66, 0.016]],
];
/** Dried stems with small round heads along them. */
const Twig = ({ points }) => {
  const heads = useMemo(() => {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    return Array.from({ length: 11 }, (_, i) => curve.getPoint(0.48 + i * 0.052).add(new Vector3(Math.cos(i * 2.4) * 0.011, 0.004, Math.sin(i * 2.4) * 0.011)));
  }, [points]);
  return <><Bent points={points} r={0.0016} color="#8a6a45" />{heads.map((p, i) => <Part key={i} color="#d6ad74" position={p}><sphereGeometry args={[0.0085 - i * 0.0004, 14, 10]} /></Part>)}</>;
};
export const RingVase = () => (
  <>
    <Turning points={[[0, 0], [0.052, 0], [0.055, 0.004], [0.052, 0.016], [0.04, 0.026], [0, 0.03]]} color={K.white} />
    <Part color={K.white} position={[0, 0.15, 0]}><torusGeometry args={[0.093, 0.036, 32, 80]} /></Part>
    <Turning points={[[0.026, 0.262], [0.021, 0.285], [0.021, 0.305], [0.027, 0.317], [0.023, 0.319], [0.016, 0.305], [0.016, 0.28], [0, 0.275]]} color={K.white} />
    {TWIGS.map((points, i) => <Twig key={i} points={points} />)}
  </>
);

const FRINGE = Array.from({ length: 34 }, (_, i) => -0.145 + i * (0.29 / 33));
export const Throw = () => (
  <>
    {[0, 1, 2, 3].map((i) => <Block key={i} size={[0.46 - (i % 2) * 0.012, 0.036, 0.33 - (i % 2) * 0.008]} radius={0.0175} color={K.mustard} position={[(i % 2) * 0.004, 0.018 + i * 0.0335, 0]} />)}
    <Block size={[0.3, 0.014, 0.335]} radius={0.0068} color={K.mustard} position={[0.02, 0.142, 0.004]} />
    <Block size={[0.3, 0.1, 0.014]} radius={0.0068} color={K.mustard} position={[0.02, 0.1, 0.172]} />
    {[0.075, 0.09, 0.115].map((y) => <Block key={y} size={[0.301, y === 0.09 ? 0.009 : 0.004, 0.0148]} radius={0.001} color={K.linen} position={[0.02, y + 0.01, 0.1722]} />)}
    {FRINGE.map((x, i) => <Post key={x} r={0.0016} r2={0.0025} h={0.036} y={0.017} x={x + 0.02} z={0.172 + (i % 3) * 0.0012} sides={8} color={K.mustard} />)}
  </>
);

const HILL = new Shape();
HILL.moveTo(-0.17, 0);
HILL.bezierCurveTo(-0.1, 0.12, -0.02, 0.13, 0.05, 0.07);
HILL.bezierCurveTo(0.1, 0.03, 0.14, 0.05, 0.17, 0.09);
HILL.lineTo(0.17, -0.13);
HILL.lineTo(-0.17, -0.13);
HILL.closePath();
const NEAR_HILL = new Shape();
NEAR_HILL.moveTo(-0.17, -0.03);
NEAR_HILL.bezierCurveTo(-0.08, -0.06, 0.03, -0.02, 0.17, 0.0);
NEAR_HILL.lineTo(0.17, -0.13);
NEAR_HILL.lineTo(-0.17, -0.13);
NEAR_HILL.closePath();
const Ink = ({ color, children, ...props }) => <mesh receiveShadow {...props}>{children}<Skin color={color} roughness={1} /></mesh>;
export const Print = () => (
  <group position={[0, 0.352, 0]} rotation={[-0.08, 0, 0]}>
    <Block size={[0.5, 0.7, 0.022]} radius={0.004} color={K.oak} />
    <Ink color="#ece6da" position={[0, 0, 0.0112]}><planeGeometry args={[0.468, 0.668]} /></Ink>
    <Ink color="#e0b98e" position={[0, 0.03, 0.0115]}><planeGeometry args={[0.34, 0.46]} /></Ink>
    <Ink color="#b4522f" position={[0.03, 0.09, 0.0118]}><circleGeometry args={[0.078, 64]} /></Ink>
    <Ink color="#7e8f73" position={[0, -0.07, 0.0121]}><shapeGeometry args={[HILL, 32]} /></Ink>
    <Ink color="#34493d" position={[0, -0.07, 0.0124]}><shapeGeometry args={[NEAR_HILL, 32]} /></Ink>
  </group>
);

export const Candle = () => (
  <>
    <Turning points={[[0, 0], [0.036, 0], [0.041, 0.004], [0.043, 0.012], [0.043, 0.09], [0.041, 0.093], [0.039, 0.09], [0.039, 0.014], [0, 0.012]]} color={K.clay} />
    <Post r={0.0388} h={0.07} y={0.008} color="#f3e9d6" />
    <Post r={0.0009} h={0.013} y={0.078} color={K.ink} sides={8} />
    <Part color="#ece6da" position={[0, 0.045, 0]} castShadow={false}><cylinderGeometry args={[0.0434, 0.0434, 0.03, 48, 1, true, -0.5, 1]} /></Part>
    <group position={[0.066, 0.0405, 0.012]} rotation={[0, 0, 1.32]}><Post r={0.0425} h={0.009} y={-0.0045} color={K.oak} sides={64} /><Part color={K.brass} position={[0, 0.0085, 0]} material={{ metalness: 0.9, roughness: 0.32 }}><sphereGeometry args={[0.006, 20, 14]} /></Part></group>
  </>
);

const END = new Shape();
END.moveTo(-0.07, 0);
END.lineTo(-0.07, 0.09);
END.absarc(0, 0.09, 0.07, Math.PI, 0, true);
END.lineTo(0.07, 0);
END.lineTo(0.034, 0);
END.lineTo(0.034, 0.088);
END.absarc(0, 0.088, 0.034, 0, Math.PI, false);
END.lineTo(-0.034, 0);
END.closePath();
const THICK = { depth: 0.062, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 3, curveSegments: 40 };
export const BookEnds = () => (
  <>
    {[-0.185, 0.185].map((x) => <Part key={x} color={K.stone} position={[x, 0.003, -0.03]} material={{ roughness: 0.5 }}><extrudeGeometry args={[END, THICK]} /></Part>)}
    <Books position={[-0.111, 0, 0]} list={[[0.034, 0.22, K.green], [0.026, 0.19, K.white], [0.04, 0.235, K.clay], [0.03, 0.2, K.slate], [0.036, 0.225, K.ink], [0.034, 0.195, K.oat]]} />
  </>
);

export const DeskShelf = () => (
  <>
    <Block size={[0.96, 0.024, 0.25]} radius={0.009} color={K.oak} position={[0, 0.142, 0]} />
    {[-0.42, -0.12, 0.42].map((x) => <Block key={x} size={[0.024, 0.13, 0.22]} radius={0.005} color={K.oak} position={[x, 0.065, 0]} />)}
    <Block size={[0.28, 0.014, 0.21]} radius={0.005} color={K.oak} position={[-0.27, 0.03, 0]} />
    <Block size={[0.268, 0.085, 0.21]} radius={0.006} color={K.oak} position={[-0.27, 0.082, 0.004]} />
    <Part color={K.brass} position={[-0.27, 0.082, 0.114]} material={{ metalness: 0.9, roughness: 0.32 }}><sphereGeometry args={[0.009, 20, 14]} /></Part>
    <Block size={[0.23, 0.02, 0.17]} radius={0.004} color={K.clay} position={[0.14, 0.01, 0.01]} />
    <Block size={[0.21, 0.018, 0.155]} radius={0.004} color={K.white} position={[0.135, 0.029, 0.01]} rotation={[0, 0.08, 0]} />
  </>
);

const TRUNK = [[0, 0.24, 0], [0.012, 0.44, 0.006], [-0.012, 0.66, 0], [0.006, 0.86, 0.006]];
/** Branches spread from the top of the trunk, with leaves in pairs along each one. */
function grow({ seed, from, branches, reach, lift, per, leaf }) {
  const roll = dice(seed);
  const wood = [];
  const places = [];
  for (let b = 0; b < branches; b += 1) {
    const a = b * 2.4 + roll() * 0.5;
    const out = reach * (0.6 + roll() * 0.55);
    const base = new Vector3(0, from + (b / branches) * lift * 0.5, 0);
    const end = new Vector3(Math.cos(a) * out, base.y + lift * (0.35 + roll() * 0.75), Math.sin(a) * out);
    const curve = new CatmullRomCurve3([base, base.clone().lerp(end, 0.5).add(new Vector3(0, lift * 0.16, 0)), end]);
    wood.push([base, curve.getPoint(0.5), end].map((p) => p.toArray()));
    for (let i = 0; i < per; i += 1) {
      const t = 0.24 + (i / (per - 1)) * 0.78;
      const along = curve.getTangent(Math.min(1, t));
      const spin = i * 2.4 + roll();
      const side = new Vector3(Math.cos(spin), 0.35 + roll() * 0.5, Math.sin(spin));
      places.push([curve.getPoint(Math.min(1, t)), side.addScaledVector(along, 0.75).normalize(), leaf * (0.75 + roll() * 0.5)]);
    }
  }
  return { wood, places };
}
const OLIVE = grow({ seed: 11, from: 0.72, branches: 17, reach: 0.25, lift: 0.42, per: 20, leaf: 0.031 });
const Foliage = ({ of: { wood, places }, r = 0.0035, wide }) => (
  <>
    {wood.map((points, i) => <Bent key={i} points={points} r={r} color={K.bark} />)}
    <Leaves places={places.filter((_, i) => i % 5 < 3)} color={K.leaf} wide={wide} />
    <Leaves places={places.filter((_, i) => i % 5 >= 3)} color={K.leafDark} wide={wide} />
  </>
);
const TUB = [[0, 0], [0.11, 0], [0.12, 0.008], [0.158, 0.24], [0.162, 0.27], [0.158, 0.276], [0.148, 0.268], [0.142, 0.23], [0, 0.23]];
export const OliveTree = () => (
  <>
    <Turning points={TUB} color={K.white} />
    <Post r={0.143} h={0.012} y={0.236} color={K.soil} />
    <Bent points={TRUNK} r={0.0125} color={K.bark} />
    <Foliage of={OLIVE} wide={0.26} />
  </>
);

const BLADES = [[0, 0.02, 0.46, 0.2], [0.7, 0.09, 0.4, 0.9], [1.5, 0.13, 0.33, 1.9], [2.3, 0.08, 0.43, 2.6], [3.1, 0.12, 0.36, 3.3], [3.9, 0.07, 0.41, 0.5], [4.6, 0.15, 0.29, 1.2], [5.4, 0.11, 0.38, 2.2], [6, 0.17, 0.25, 3]];
const NURSERY = [[0, 0], [0.078, 0], [0.086, 0.006], [0.1, 0.13], [0.103, 0.165], [0.099, 0.168], [0.092, 0.16], [0.09, 0.14], [0, 0.14]];
export const SnakePlant = () => (
  <>
    <Turning points={NURSERY} color={K.clay} />
    <Post r={0.091} h={0.008} y={0.143} color={K.soil} />
    {BLADES.map(([a, lean, h, twist], i) => (
      <group key={a} position={[Math.cos(a) * 0.032, 0.14, Math.sin(a) * 0.032]} rotation={[0, -a, 0]}>
        <group rotation={[0, 0, -lean]}>
          <group rotation={[0, twist, 0]}>
            <Part color="#b9b374" position={[0, h * 0.44, 0]} scale={[0.0275, h * 0.56, 0.0045]}><sphereGeometry args={[1, 24, 24]} /></Part>
            <Part color={i % 2 ? "#4f6b4a" : "#5c7a54"} position={[0, h * 0.44, 0]} scale={[0.0225, h * 0.545, 0.0062]}><sphereGeometry args={[1, 24, 24]} /></Part>
          </group>
        </group>
      </group>
    ))}
  </>
);

const POT = [[0, 0.2], [0.13, 0.2], [0.142, 0.208], [0.15, 0.24], [0.15, 0.42], [0.146, 0.428], [0.136, 0.42], [0.134, 0.4], [0, 0.4]];
const BUSH = grow({ seed: 23, from: 0.42, branches: 26, reach: 0.17, lift: 0.27, per: 9, leaf: 0.04 });
export const Planter = () => (
  <>
    {[0.79, 2.36, 3.93, 5.5].map((a) => <Leg key={a} foot={[Math.cos(a) * 0.17, Math.sin(a) * 0.17]} top={[Math.cos(a) * 0.158, Math.sin(a) * 0.158]} height={0.31} r={0.01} r2={0.012} color={K.oak} />)}
    {[0, Math.PI / 2].map((turn) => <Block key={turn} size={[0.3, 0.02, 0.02]} radius={0.004} color={K.oak} position={[0, 0.185, 0]} rotation={[0, turn + 0.79, 0]} />)}
    <Fluted points={POT} flutes={36} depth={0.045} color={K.white} />
    <Post r={0.134} h={0.01} y={0.4} color={K.soil} />
    <Foliage of={BUSH} r={0.0025} wide={0.5} />
  </>
);
