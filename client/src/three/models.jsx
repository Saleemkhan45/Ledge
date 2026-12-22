import { RoundedBox } from "@react-three/drei";
import { useMemo, useRef } from "react";
import { CatmullRomCurve3, DoubleSide, Quaternion, SplineCurve, Vector2, Vector3 } from "three";
import { CandleHolders, LinenCushion, LoungeChair, Mirror, SideTable, Sideboard, Stool } from "./furniture.jsx";
import { Bookcase, BookEnds, Candle, CoffeeTable, DeskShelf, DiningChair, DomeLamp, FloorLamp, GlobeLamp, Hamper, Mills, OliveTree, OvalBoxes, Planter, Plates, Print, RingVase, ServingBoards, SnakePlant, Sofa, Throw, Tumblers } from "./collection.jsx";
import { Bulb, useGlide } from "./glow.jsx";

// The sample products as solid objects. One unit is about 30 cm, and every object stands on y = 0.
const C = {
  ink: "#2c2a26", coffee: "#3a2417", slate: "#566878", slateDark: "#4a5a69", terracotta: "#a25f45", white: "#f1ece1", ochre: "#b99150",
  brass: "#b8924f", linen: "#e6d9c0", forest: "#3a5345", forestDark: "#304739", glass: "#5f8f7d", leaf: "#4f7550", leafDark: "#3e6243",
  wood: "#b48b60", woodDark: "#987049", pine: "#c9a678", pineDark: "#ba9568", willow: "#a98257", willowDark: "#8f6c43", cork: "#c6a075",
};
const UP = new Vector3(0, 1, 0);

const Mat = ({ color, ...props }) => <meshStandardMaterial color={color} roughness={0.55} {...props} />;

const Solid = ({ color, children, material, ...props }) => (
  <mesh castShadow receiveShadow {...props}>
    {children}
    <Mat color={color} {...material} />
  </mesh>
);

/** Something turned on a wheel or lathe. `points` are [radius, height] pairs from the foot upwards. */
function Turned({ points, color, material, smooth = false, ...props }) {
  const profile = useMemo(() => {
    const corners = points.map(([r, y]) => new Vector2(r, y));
    return smooth ? new SplineCurve(corners).getPoints(points.length * 7).map((p) => p.set(Math.max(0, p.x), Math.max(0, p.y))) : corners;
  }, [points, smooth]);
  return (
    <Solid color={color} material={{ side: DoubleSide, ...material }} {...props}>
      <latheGeometry args={[profile, 56]} />
    </Solid>
  );
}

const Drum = ({ top, bottom = top, height, y = 0, color, sides = 48, open = false, material, ...props }) => (
  <Solid color={color} material={{ side: open ? DoubleSide : undefined, ...material }} position={[0, y + height / 2, 0]} {...props}>
    <cylinderGeometry args={[top, bottom, height, sides, 1, open]} />
  </Solid>
);

const Box = ({ size, color, ...props }) => <Solid color={color} {...props}><boxGeometry args={size} /></Solid>;
const Ball = ({ r, color, ...props }) => <Solid color={color} {...props}><sphereGeometry args={[r, 32, 24]} /></Solid>;
const Ring = ({ r, tube, arc = Math.PI * 2, color, ...props }) => <Solid color={color} {...props}><torusGeometry args={[r, tube, 14, 44, arc]} /></Solid>;

function Rod({ from, to, r = 0.03, r2 = r, color }) {
  const { middle, turn, length } = useMemo(() => {
    const [a, b] = [new Vector3(...from), new Vector3(...to)];
    const way = b.clone().sub(a);
    return { middle: a.clone().add(b).multiplyScalar(0.5), length: way.length(), turn: new Quaternion().setFromUnitVectors(UP, way.normalize()) };
  }, [from, to]);
  return (
    <Solid color={color} position={middle} quaternion={turn}>
      <cylinderGeometry args={[r2, r, length, 20]} />
    </Solid>
  );
}

function Tube({ points, r = 0.04, color }) {
  const curve = useMemo(() => new CatmullRomCurve3(points.map((p) => new Vector3(...p))), [points]);
  return <Solid color={color}><tubeGeometry args={[curve, 40, r, 14]} /></Solid>;
}

const MUG = [[0, 0], [0.27, 0], [0.33, 0.012], [0.38, 0.045], [0.41, 0.095], [0.42, 0.16], [0.42, 0.72]];
const MUG_RIM = [[0.42, 0.72], [0.42, 0.9], [0.4, 0.92], [0.37, 0.9], [0.37, 0.16], [0, 0.12]];
const Mug = () => (
  <group position={[-0.08, 0, 0]}>
    <Turned smooth points={MUG} color={C.slate} />
    <Turned points={MUG_RIM} color={C.white} />
    <Drum top={0.37} height={0.01} y={0.74} color={C.coffee} castShadow={false} material={{ roughness: 0.15 }} />
    <Ring r={0.2} tube={0.055} arc={Math.PI * 1.15} color={C.slateDark} position={[0.41, 0.45, 0]} rotation={[0, 0, -Math.PI * 0.575]} />
  </group>
);

const bowl = (r, h) => [[0, 0], [r * 0.46, 0], [r * 0.52, h * 0.06], [r * 0.84, h * 0.38], [r, h], [r * 0.95, h], [r * 0.78, h * 0.42], [r * 0.4, h * 0.14], [0, h * 0.12]];
const BOWLS = [[bowl(0.64, 0.46), C.terracotta, 0], [bowl(0.56, 0.43), C.white, 0.24], [bowl(0.48, 0.4), C.ochre, 0.47]];
const Bowls = () => BOWLS.map(([points, color, y]) => <Turned key={y} points={points} color={color} position={[0, y, 0]} />);

const SPOUT = [[0.42, 0.36, 0], [0.62, 0.46, 0], [0.7, 0.66, 0], [0.83, 0.78, 0]];
const Teapot = () => (
  <group scale={0.95} position={[-0.04, 0, 0]}>
    <Ball r={0.54} color={C.forest} position={[0, 0.47, 0]} scale={[1, 0.86, 1]} />
    <Drum top={0.3} bottom={0.34} height={0.05} color={C.forestDark} />
    <Solid color={C.forestDark} position={[0, 0.83, 0]} scale={[1, 0.42, 1]}><sphereGeometry args={[0.3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /></Solid>
    <Ball r={0.075} color={C.wood} position={[0, 1.01, 0]} />
    <Tube points={SPOUT} r={0.075} color={C.forestDark} />
    <Ring r={0.23} tube={0.05} arc={Math.PI * 1.1} color={C.forestDark} position={[-0.47, 0.5, 0]} rotation={[0, 0, Math.PI * 0.45]} />
  </group>
);

const FLASK = [[0, 0], [0.38, 0], [0.45, 0.02], [0.48, 0.08], [0.485, 0.3], [0.47, 0.5], [0.4, 0.72], [0.28, 0.9], [0.2, 1.03], [0.172, 1.16], [0.17, 1.42]];
const WATER = [[0, 0.04], [0.38, 0.04], [0.445, 0.1], [0.445, 0.42], [0.41, 0.6], [0, 0.6]];
const Carafe = () => (
  <>
    <Turned points={WATER} color={C.glass} material={{ transparent: true, opacity: 0.6, roughness: 0.1 }} />
    <Turned smooth points={FLASK} color="#8fb8a6" castShadow material={{ transparent: true, opacity: 0.42, roughness: 0.1, depthWrite: false }} />
    <Drum top={0.2} bottom={0.16} height={0.2} y={1.36} color={C.cork} material={{ roughness: 0.9 }} />
  </>
);

function TableLamp({ lit }) {
  const shade = useRef(null);
  useGlide(lit, (v) => { shade.current.emissiveIntensity = 0.75 * v; });
  return (
    <>
      <Turned smooth points={LAMP_FOOT} color={C.ink} />
      <Drum top={0.035} height={0.75} y={0.12} color={C.brass} material={{ metalness: 0.9, roughness: 0.35 }} />
      <mesh castShadow={!lit} position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.32, 0.6, 0.86, 56, 1, true]} />
        <meshStandardMaterial ref={shade} color={C.linen} emissive="#ffb566" emissiveIntensity={0} roughness={0.8} side={DoubleSide} />
      </mesh>
      <Ring r={0.6} tube={0.012} color={C.linen} position={[0, 0.82, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <Ring r={0.32} tube={0.011} color={C.linen} position={[0, 1.68, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <Bulb lit={lit} position={[0, 1.2, 0]} power={5} />
    </>
  );
}
const LAMP_FOOT = [[0, 0], [0.34, 0], [0.375, 0.015], [0.38, 0.045], [0.35, 0.075], [0.24, 0.1], [0.1, 0.125], [0.04, 0.15], [0, 0.155]];

const ELBOW = [-0.36, 0.86, 0];
const NECK = [0.22, 1.42, 0];
const HEAD = [[0, 0.3], [0.08, 0.3], [0.12, 0.22], [0.3, -0.08], [0.32, -0.16], [0.29, -0.16], [0.27, -0.08], [0.1, 0.16], [0, 0.18]];
const DeskLamp = ({ lit }) => (
  <group position={[-0.05, 0, 0]}>
    <Drum top={0.4} bottom={0.42} height={0.1} color={C.ink} />
    <Rod from={FOOT} to={ELBOW} r={0.032} color={C.ink} />
    <Rod from={ELBOW} to={NECK} r={0.032} color={C.ink} />
    <Ball r={0.065} color={C.brass} position={[0, 0.13, 0]} />
    <Ball r={0.06} color={C.brass} position={ELBOW} />
    <group position={NECK} rotation={[0.25, 0, 0.42]}>
      <Turned points={HEAD} color={C.terracotta} position={[0, -0.1, 0]} />
      <Bulb lit={lit} position={[0, -0.18, 0]} power={4} r={0.1} />
    </group>
  </group>
);
const FOOT = [0, 0.1, 0];

const Lantern = ({ lit }) => (
  <>
    <Box size={[0.84, 0.14, 0.84]} color={C.ink} position={[0, 0.07, 0]} />
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <Box key={`${x}${z}`} size={[0.06, 0.86, 0.06]} color={C.ink} position={[x * 0.35, 0.57, z * 0.35]} />)}
    <mesh position={[0, 0.57, 0]}>
      <boxGeometry args={[0.7, 0.84, 0.7]} />
      <meshStandardMaterial color="#a9cdf0" transparent opacity={0.2} roughness={0.05} depthWrite={false} />
    </mesh>
    <Drum top={0.13} height={0.38} y={0.14} color={C.white} />
    <Bulb lit={lit} position={[0, 0.62, 0]} power={4} r={0.075} />
    <Solid color={C.ink} position={[0, 1.12, 0]} rotation={[0, Math.PI / 4, 0]}><cylinderGeometry args={[0.24, 0.64, 0.24, 4]} /></Solid>
    <Ring r={0.2} tube={0.028} arc={Math.PI} color={C.ink} position={[0, 1.22, 0]} />
  </>
);

const WEAVE = Array.from({ length: 9 }, (_, i) => ({ y: 0.05 + i * 0.078, r: 0.45 + i * 0.019 }));
const Basket = () => (
  <>
    <Drum top={0.58} bottom={0.42} height={0.72} color={C.willow} open material={{ roughness: 0.95 }} />
    <Drum top={0.42} height={0.03} color={C.willowDark} />
    {WEAVE.map(({ y, r }, i) => <Ring key={y} r={r} tube={0.04} color={i % 2 ? C.willowDark : C.willow} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={{ roughness: 0.95 }} />)}
    <Ring r={0.61} tube={0.05} color={C.willowDark} position={[0, 0.76, 0]} rotation={[Math.PI / 2, 0, 0]} />
    <Ring r={0.55} tube={0.036} arc={Math.PI} color={C.willowDark} position={[0, 0.78, 0]} scale={[1, 1.15, 1]} />
  </>
);

const Jar = ({ r, h, color, label, ...props }) => (
  <group {...props}>
    <Drum top={r} height={h} color={color} />
    <Drum top={r + 0.025} height={0.13} y={h} color={C.wood} material={{ roughness: 0.9 }} />
    {label && <Solid color={label} position={[0, h * 0.52, 0]} castShadow={false}><cylinderGeometry args={[r + 0.006, r + 0.006, h * 0.22, 32, 1, true, -0.65, 1.3]} /></Solid>}
  </group>
);
const Canisters = () => (
  <>
    <Jar r={0.29} h={1.16} color={C.white} label={C.ink} position={[0.04, 0, -0.12]} />
    <Jar r={0.27} h={0.78} color={C.forest} label={C.white} position={[-0.47, 0, 0.1]} />
    <Jar r={0.17} h={0.48} color={C.terracotta} position={[0.46, 0, 0.18]} />
  </>
);

const SLATS = [0.12, 0.38, 0.64];
const Crate = () => (
  <>
    <Box size={[1.2, 0.04, 0.7]} color={C.pine} position={[0, 0.03, 0]} />
    {SLATS.flatMap((y) => [0.35, -0.35].map((z) => <Box key={`${y}${z}`} size={[1.26, 0.2, 0.04]} color={C.pine} position={[0, y, z]} />))}
    {SLATS.flatMap((y) => [0.61, -0.61].map((x) => <Box key={`${y}${x}`} size={[0.04, 0.2, 0.68]} color={C.pineDark} position={[x, y, 0]} />))}
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <Box key={`${x}${z}`} size={[0.1, 0.76, 0.05]} color={C.pineDark} position={[x * 0.55, 0.38, z * 0.31]} />)}
    <Box size={[0.24, 0.98, 0.5]} color={C.slate} position={[-0.26, 0.54, 0]} />
    <Box size={[0.18, 1.1, 0.5]} color={C.terracotta} position={[-0.04, 0.6, 0]} />
    <Box size={[0.26, 0.92, 0.5]} color={C.white} position={[0.2, 0.51, 0]} rotation={[0, 0, -0.06]} />
  </>
);

const Clock = () => (
  <group>
    {[-1, 1].map((x) => <Rod key={x} from={[x * 0.42, 0.01, 0]} to={[x * 0.26, 0.32, 0]} r={0.055} color={C.ink} />)}
    <group position={[0, 0.72, 0]} rotation={[-0.06, 0, 0]}>
      <Solid color={C.forest} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.64, 0.6, 0.34, 64]} /></Solid>
      <Solid color={C.white} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.172]} castShadow={false}><cylinderGeometry args={[0.51, 0.51, 0.01, 64]} /></Solid>
      {Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).map((a, i) => (
        <Box key={a} size={[i % 3 ? 0.018 : 0.035, i % 3 ? 0.05 : 0.09, 0.012]} color={C.ink} castShadow={false} position={[Math.sin(a) * 0.43, Math.cos(a) * 0.43, 0.182]} rotation={[0, 0, -a]} />
      ))}
      <Box size={[0.045, 0.29, 0.015]} color={C.ink} castShadow={false} position={[0, 0.135, 0.19]} />
      <Box size={[0.045, 0.25, 0.015]} color={C.ink} castShadow={false} position={[0.1, -0.055, 0.19]} rotation={[0, 0, -Math.PI * 0.67]} />
      <Ball r={0.045} color={C.brass} position={[0, 0, 0.19]} scale={[1, 1, 0.5]} />
    </group>
  </group>
);

const Notebook = ({ color, ...props }) => (
  <group {...props}>
    <RoundedBox args={[1.22, 0.2, 0.86]} radius={0.04} castShadow receiveShadow><Mat color={color} /></RoundedBox>
    <Box size={[1.18, 0.13, 0.86]} color={C.white} position={[0.035, 0, 0.008]} />
  </group>
);
const Notebooks = () => (
  <>
    <Notebook color={C.slate} position={[0, 0.1, 0]} />
    <Notebook color={C.terracotta} position={[0.05, 0.3, 0]} rotation={[0, 0.13, 0]} />
    <Notebook color={C.linen} position={[-0.03, 0.5, 0]} rotation={[0, -0.1, 0]} />
    <Box size={[0.07, 0.205, 0.89]} color={C.ink} position={[0.36, 0.5, -0.03]} rotation={[0, -0.1, 0]} />
    <group position={[-0.08, 0.64, 0.1]} rotation={[0, 0.35, Math.PI / 2]}>
      <Solid color={C.forest}><cylinderGeometry args={[0.036, 0.036, 0.8, 6]} /></Solid>
      <Solid color={C.wood} position={[0, -0.46, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.036, 0.12, 6]} /></Solid>
    </group>
  </>
);

const CUP = [[0, 0], [0.32, 0], [0.39, 0.05], [0.41, 0.14], [0.41, 0.8], [0.37, 0.8], [0.37, 0.08], [0, 0.06]];
const PENCILS = [{ x: -0.17, z: 0.05, lean: 0.1, h: 1.3, color: C.ochre, tip: C.wood }, { x: 0.04, z: -0.1, lean: -0.03, h: 1.42, color: C.ink, tip: C.wood }, { x: 0.18, z: 0.08, lean: -0.2, h: 1.16, color: C.terracotta, tip: C.wood }];
const PenCup = () => (
  <>
    <Turned points={CUP} color={C.white} />
    <Drum top={0.415} height={0.16} y={0.34} color={C.forest} open />
    {PENCILS.map((p) => (
      <group key={p.color} position={[p.x, 0.08, p.z]} rotation={[0, 0, p.lean]}>
        <Drum top={0.055} height={p.h} color={p.color} sides={6} />
        <Solid color={p.tip} position={[0, p.h + 0.08, 0]}><coneGeometry args={[0.055, 0.16, 6]} /></Solid>
      </group>
    ))}
  </>
);

const POT = [[0, 0], [0.29, 0], [0.33, 0.03], [0.42, 0.56], [0.36, 0.56], [0.32, 0.42], [0, 0.42]];
const LEAVES = [[0, 0.05, 1.08], [0.9, 0.42, 0.92], [2.2, 0.5, 0.86], [3.4, 0.38, 0.98], [4.5, 0.55, 0.8], [5.5, 0.3, 1.02]];
const Plant = () => (
  <>
    <Turned points={POT} color={C.terracotta} />
    <Drum top={0.46} height={0.14} y={0.52} color={C.terracotta} open />
    <Ring r={0.445} tube={0.018} color={C.terracotta} position={[0, 0.66, 0]} rotation={[Math.PI / 2, 0, 0]} />
    <Drum top={0.42} height={0.02} y={0.56} color="#5b4433" />
    {LEAVES.map(([turn, lean, h], i) => (
      <group key={turn} position={[0, 0.56, 0]} rotation={[0, turn, 0]}>
        <group rotation={[0, 0, -lean]}>
          <Solid color={i % 2 ? C.leafDark : C.leaf} position={[0, h * 0.56, 0]} scale={[0.17, h * 0.5, 0.035]} rotation={[0, 0.5, 0]}><sphereGeometry args={[1, 24, 20]} /></Solid>
        </group>
      </group>
    ))}
  </>
);

const VASE = [[0, 0], [0.26, 0], [0.33, 0.02], [0.42, 0.11], [0.5, 0.28], [0.515, 0.44], [0.46, 0.62], [0.33, 0.78], [0.2, 0.89], [0.16, 0.98], [0.18, 1.06], [0.17, 1.085], [0.13, 1.07], [0.1, 0.98], [0, 0.96]];
const STEM_A = [[0, 0.95, 0], [-0.05, 1.22, 0.02], [-0.24, 1.42, 0.05], [-0.3, 1.6, 0.06]];
const STEM_B = [[0, 0.95, 0], [0.05, 1.25, 0], [0.18, 1.46, -0.02], [0.27, 1.68, -0.02]];
const Vase = () => (
  <>
    <Turned smooth points={VASE} color={C.ink} material={{ roughness: 0.35 }} />
    <Tube points={STEM_A} r={0.018} color={C.leafDark} />
    <Tube points={STEM_B} r={0.018} color={C.leafDark} />
    <Ball r={0.1} color={C.ochre} position={[-0.3, 1.64, 0.06]} material={{ roughness: 1 }} />
    <Ball r={0.115} color={C.ochre} position={[0.27, 1.74, -0.02]} material={{ roughness: 1 }} />
  </>
);

const CAN_SPOUT = [[-0.4, 0.2, 0], [-0.62, 0.52, 0], [-0.82, 0.92, 0]];
const CAN_HANDLE = [[0.42, 0.18, 0], [0.7, 0.5, 0], [0.56, 0.98, 0], [0.12, 1.18, 0], [-0.26, 0.86, 0]];
const WateringCan = () => (
  <group position={[0.1, 0, 0]} scale={0.94}>
    <Drum top={0.42} bottom={0.48} height={0.84} color={C.forest} />
    <Tube points={CAN_SPOUT} r={0.06} color={C.forestDark} />
    <Solid color={C.brass} position={[-0.86, 0.99, 0]} rotation={[0, 0, 0.5]}><cylinderGeometry args={[0.17, 0.07, 0.12, 32]} /></Solid>
    <Tube points={CAN_HANDLE} r={0.045} color={C.forestDark} />
  </group>
);

const MODELS = {
  mug: Mug, bowls: Bowls, teapot: Teapot, carafe: Carafe, tablelamp: TableLamp, desklamp: DeskLamp, lantern: Lantern, basket: Basket,
  canisters: Canisters, crate: Crate, clock: Clock, notebooks: Notebooks, pencup: PenCup, plant: Plant, vase: Vase, wateringcan: WateringCan,
  loungechair: LoungeChair, stool: Stool, sidetable: SideTable, sideboard: Sideboard, mirror: Mirror, cushion: LinenCushion, candleholders: CandleHolders,
  sofa: Sofa, coffeetable: CoffeeTable, diningchair: DiningChair, bookcase: Bookcase, domelamp: DomeLamp, floorlamp: FloorLamp, globelamp: GlobeLamp, plates: Plates,
  tumblers: Tumblers, boards: ServingBoards, mills: Mills, ovalboxes: OvalBoxes, hamper: Hamper, ringvase: RingVase, throw: Throw, print: Print, candle: Candle,
  bookends: BookEnds, deskshelf: DeskShelf, olivetree: OliveTree, snakeplant: SnakePlant, planter: Planter,
};

export function Model({ name, lit = false }) {
  const Shape = MODELS[name];
  return Shape ? <Shape lit={lit} /> : null;
}
