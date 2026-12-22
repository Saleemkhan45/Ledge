import { Model } from "../src/three/models.jsx";

// Metres per model unit, so that everything has its real size when it stands in one room.
export const METRES = {
  mug: 0.108, bowls: 0.203, teapot: 0.155, carafe: 0.173, tablelamp: 0.286, desklamp: 0.275, lantern: 0.24, basket: 0.328, canisters: 0.17, crate: 0.333,
  clock: 0.115, notebooks: 0.172, pencup: 0.1375, plant: 0.3, vase: 0.222, wateringcan: 0.205,
};
export const Thing = ({ is, at = [0, 0, 0], turn = 0, lit, size = 1 }) => (
  <group name={is} position={at} rotation={[0, turn, 0]} scale={(METRES[is] || 1) * size}><Model name={is} lit={lit} /></group>
);

const Slab = ({ size, at, color, kind, casts = true, turn = 0 }) => (
  <mesh position={at} rotation={[0, turn, 0]} castShadow={casts} receiveShadow userData={{ kind }}><boxGeometry args={size} /><meshStandardMaterial color={color} roughness={0.9} /></mesh>
);
const Wall = ({ color = "#e4ddd0", z = 0 }) => <Slab size={[14, 8, 0.1]} at={[0, 3, z - 0.05]} color={color} kind="plaster" casts={false} />;
const Floor = ({ color = "#bfa888", boards = true }) => (
  boards
    ? Array.from({ length: 34 }, (_, i) => <Slab key={i} size={[12, 0.04, 0.156]} at={[(i % 3) * 0.7, -0.02, -0.4 + i * 0.158]} color={color} kind="wood" casts={false} />)
    : <Slab size={[14, 0.04, 8]} at={[0, -0.02, 3]} color={color} kind="plaster" casts={false} />
);
const Skirting = () => <Slab size={[14, 0.09, 0.016]} at={[0, 0.045, 0.008]} color="#ece6da" kind="plaster" />;
const Rug = ({ at, size = [2, 1.4], turn = 0, color = "#d9cfbd" }) => <Slab size={[size[0], 0.012, size[1]]} at={[at[0], 0.006, at[1]]} turn={turn} color={color} kind="cloth" />;

/** A window with panes, out of the picture, between the sun and the room. */
function Window({ at, turn = 0, size = [1.5, 2.1], bars = [2, 3] }) {
  const [w, h] = size;
  const board = (key, s, p) => <mesh key={key} position={p} castShadow><boxGeometry args={s} /><meshBasicMaterial colorWrite={false} depthWrite={false} /></mesh>;
  return (
    <group position={at} rotation={[0, turn, 0]}>
      {[-1, 1].map((s) => board(`x${s}`, [6, 9, 0.04], [s * (w / 2 + 3), 0, 0]))}
      {[-1, 1].map((s) => board(`y${s}`, [w, 6, 0.04], [0, s * (h / 2 + 3), 0]))}
      {Array.from({ length: bars[0] - 1 }, (_, i) => board(`v${i}`, [0.05, h, 0.04], [((i + 1) / bars[0] - 0.5) * w, 0, 0]))}
      {Array.from({ length: bars[1] - 1 }, (_, i) => board(`h${i}`, [w, 0.05, 0.04], [0, ((i + 1) / bars[1] - 0.5) * h, 0]))}
    </group>
  );
}
/** Puts a window where the sun shines through it onto `on`. */
function sunlit(on, from, away = 3.2) {
  const l = Math.hypot(...from);
  return { at: on.map((v, i) => v + (from[i] / l) * away), turn: Math.atan2(from[0], from[2]) };
}

const TOP = 0.684; // the sideboard's top
const LivingRoom = ({ lit }) => (
  <>
    <Wall /><Floor /><Skirting />
    <Rug at={[1.05, 1.45]} size={[2.3, 1.5]} turn={-0.06} />
    <group position={[1.72, 0, 0.27]}><Thing is="sideboard" /></group>
    <Thing is="tablelamp" at={[2.2, TOP, 0.26]} lit={lit} />
    <Thing is="vase" at={[1.3, TOP, 0.22]} turn={0.4} />
    <Thing is="bowls" at={[1.67, TOP, 0.3]} size={0.86} />
    <group position={[1.42, 1.62, 0.012]}>
      <Slab size={[0.6, 0.8, 0.022]} at={[0, 0, 0]} color="#b58a62" kind="wood" />
      <Slab size={[0.565, 0.765, 0.026]} at={[0, 0, 0]} color="#ece6da" kind="plaster" casts={false} />
      <mesh position={[-0.03, 0.09, 0.0145]}><circleGeometry args={[0.13, 64]} /><meshStandardMaterial color="#9d5a42" roughness={1} /></mesh>
      <mesh position={[0.02, -0.15, 0.0142]}><planeGeometry args={[0.34, 0.2]} /><meshStandardMaterial color="#34493d" roughness={1} /></mesh>
    </group>
    <group position={[0.62, 0.012, 1.25]} rotation={[0, 0.5, 0]}>
      <Thing is="loungechair" />
      <group position={[0.02, 0.43, 0.02]} rotation={[-0.32, 0.12, 0.05]}><Thing is="cushion" size={0.8} /></group>
    </group>
    <Thing is="sidetable" at={[1.32, 0.012, 1.42]} />
    <Thing is="mug" at={[1.25, 0.512, 1.5]} turn={-0.7} />
    <Thing is="notebooks" at={[1.38, 0.512, 1.36]} turn={0.5} size={0.85} />
    <group scale={2.1} position={[2.86, 0, 0.42]}><Thing is="plant" /></group>
  </>
);

const Table = ({ y, color = "#b58a62", depth = 1.2, z = 0.6 }) => <Slab size={[6, 0.05, depth]} at={[0, y - 0.025, z]} color={color} kind="wood" />;
const daylight = [-3.2, 3.1, 3.4];

export const SCENES = {
  hero: {
    set: () => <><LivingRoom /><Window {...sunlit([-0.25, 1.35, 0], [-3.2, 2.5, 3.6], 4)} size={[1.9, 2.3]} /></>,
    shot: { w: 2000, h: 1125, samples: 88, eye: [0.35, 1.22, 6.4], look: [0.35, 0.98, 0], fov: 25.5, lens: 0.012, focus: [0.8, 0.5, 1.2], center: [0.6, 0.8, 0.8], reach: 3.4, sun: { from: [-3.2, 2.5, 3.6], power: 3.6, size: 0.035 }, sky: 3.1, exposure: 1 },
  },
  heroTall: {
    set: () => <><LivingRoom /><Window {...sunlit([0.4, 1.5, 0], [-3.2, 2.5, 3.6], 4)} size={[1.7, 2.3]} /></>,
    shot: { w: 1100, h: 1240, samples: 64, eye: [1.1, 1.15, 6.4], look: [1.1, 0.86, 0], fov: 24, lens: 0.012, focus: [0.8, 0.5, 1.2], center: [0.9, 0.8, 0.8], reach: 3.2, sun: { from: [-3.2, 2.5, 3.6], power: 3.6, size: 0.035 }, sky: 3.1 },
  },
  room: {
    set: () => (
      <>
        <Wall color="#dcc7b4" /><Floor color="#a68b6b" /><Skirting />
        <group position={[0, 0, 0.27]}><Thing is="sideboard" /></group>
        <Thing is="mirror" at={[-0.42, TOP, 0.12]} />
        <Thing is="tablelamp" at={[0.56, TOP, 0.25]} />
        <Thing is="candleholders" at={[-0.02, TOP, 0.28]} />
        <Thing is="bowls" at={[0.19, TOP, 0.33]} size={0.8} />
        <Thing is="vase" at={[-0.66, TOP, 0.31]} turn={0.3} />
        <Thing is="basket" at={[-1.24, 0, 0.42]} turn={0.5} size={1.1} />
        <Thing is="stool" at={[1.22, 0, 0.52]} />
        <Thing is="plant" at={[1.22, 0.45, 0.52]} turn={0.6} size={1.05} />
        <Window {...sunlit([0.55, 1.5, 0], [-3.4, 2.7, 3], 4)} size={[1.5, 2.2]} />
      </>
    ),
    shot: { w: 2000, h: 1084, samples: 88, eye: [0, 1.06, 5.6], look: [0, 0.86, 0], fov: 21, lens: 0.012, focus: [0, 0.8, 0.4], center: [0, 0.8, 0.5], reach: 2.8, sun: { from: [-3.4, 2.7, 3], power: 3.5, size: 0.035 }, sky: 3, spots: ["mirror", "tablelamp", "candleholders", "bowls", "vase", "basket", "stool", "plant", "sideboard"] },
  },
  furniture: {
    set: () => (
      <>
        <Wall color="#cfd3c6" /><Floor /><Skirting />
        <group position={[-0.1, 0, 0.95]} rotation={[0, -0.55, 0]}><Thing is="loungechair" /></group>
        <Thing is="sidetable" at={[0.66, 0, 0.85]} />
        <Thing is="carafe" at={[0.66, 0.5, 0.82]} />
        <Thing is="stool" at={[-0.86, 0, 0.6]} />
        <Window {...sunlit([0.35, 1.1, 0], daylight, 3.6)} size={[1.3, 1.9]} />
      </>
    ),
    shot: { w: 1600, h: 1280, samples: 64, eye: [0, 0.95, 5.2], look: [0, 0.56, 0.3], fov: 20, lens: 0.012, focus: [0, 0.5, 1], center: [0, 0.6, 0.7], reach: 2.2, sun: { from: daylight, power: 3.5, size: 0.04 }, sky: 3 },
  },
  lighting: {
    set: () => (
      <>
        <Wall color="#c9b8a4" /><group position={[0.1, 0, 0.27]}><Thing is="sideboard" /></group>
        <Thing is="tablelamp" at={[0.02, TOP, 0.24]} /><Thing is="notebooks" at={[-0.32, TOP, 0.28]} turn={0.3} /><Thing is="mug" at={[-0.33, TOP + 0.103, 0.27]} turn={0.5} size={0.9} />
        <Window {...sunlit([0.1, 1.15, 0], daylight, 3.4)} size={[1, 1.5]} />
      </>
    ),
    shot: { w: 1400, h: 1500, samples: 64, eye: [0.05, 1.12, 3.3], look: [-0.04, 0.965, 0.2], fov: 18.5, lens: 0.012, focus: [0, 0.9, 0.3], center: [0, 0.9, 0.3], reach: 1.6, sun: { from: daylight, power: 3.4, size: 0.04 }, sky: 2.8 },
  },
  tableware: {
    set: () => (
      <>
        <Wall color="#dcc7b4" z={-0.35} /><Table y={0.7} color="#b58a62" z={0.9} depth={2.4} />
        <Thing is="teapot" at={[-0.01, 0.7, 0.04]} turn={0.35} /><Thing is="mug" at={[0.13, 0.7, 0.27]} turn={0.5} /><Thing is="mug" at={[-0.16, 0.7, 0.3]} turn={2.4} />
        <Thing is="bowls" at={[0.21, 0.7, -0.1]} size={0.92} /><Thing is="carafe" at={[-0.22, 0.7, -0.1]} />
        <Window {...sunlit([0.05, 0.95, -0.35], daylight, 2.6)} size={[0.62, 0.9]} />
      </>
    ),
    shot: { w: 1200, h: 1500, samples: 64, eye: [0.05, 1.08, 2.9], look: [0, 0.825, 0.05], fov: 16.5, lens: 0.014, focus: [0, 0.78, 0.2], center: [0, 0.8, 0.1], reach: 1.1, sun: { from: daylight, power: 3.5, size: 0.04 }, sky: 2.9 },
  },
  storage: {
    set: () => (
      <>
        <Wall color="#e4ddd0" /><Slab size={[4, 0.035, 0.34]} at={[0, 0.98, 0.17]} color="#96704b" kind="wood" /><Slab size={[4, 0.035, 0.34]} at={[0, 0.42, 0.17]} color="#96704b" kind="wood" />
        <Thing is="canisters" at={[-0.2, 0.998, 0.17]} turn={0.2} /><Thing is="clock" at={[0.2, 0.998, 0.17]} turn={-0.25} /><Thing is="basket" at={[-0.2, 0.438, 0.19]} turn={0.4} size={0.86} /><Thing is="crate" at={[0.3, 0.438, 0.18]} turn={-0.12} size={0.95} />
        <Window {...sunlit([0, 0.95, 0], daylight, 3)} size={[0.95, 1.3]} />
      </>
    ),
    shot: { w: 1200, h: 1200, samples: 64, eye: [0.1, 1, 3.3], look: [0.03, 0.82, 0.1], fov: 19, lens: 0.012, focus: [0, 0.8, 0.3], center: [0, 0.8, 0.2], reach: 1.3, sun: { from: daylight, power: 3.4, size: 0.04 }, sky: 3 },
  },
  desk: {
    set: () => (
      <>
        <Wall color="#8f9a86" z={-0.3} /><Table y={0.72} color="#b58a62" z={0.3} />
        <Thing is="desklamp" at={[-0.2, 0.72, 0]} turn={0.15} /><Thing is="notebooks" at={[0.1, 0.72, 0.18]} turn={-0.25} /><Thing is="pencup" at={[0.24, 0.72, -0.06]} /><Thing is="clock" at={[-0.02, 0.72, -0.1]} turn={0.15} />
        <Window {...sunlit([0.05, 1.05, -0.3], daylight, 2.8)} size={[0.75, 1.05]} />
      </>
    ),
    shot: { w: 1200, h: 1200, samples: 64, eye: [0.05, 1.12, 2.8], look: [0, 0.925, 0], fov: 16.5, lens: 0.013, focus: [0, 0.8, 0.1], center: [0, 0.85, 0], reach: 1.1, sun: { from: daylight, power: 3.6, size: 0.04 }, sky: 3 },
  },
  plants: {
    set: () => (
      <>
        <Wall color="#cfd3c6" /><Floor color="#e9e4da" boards={false} />
        <Thing is="stool" at={[-0.17, 0, 0.42]} /><Thing is="plant" at={[-0.17, 0.45, 0.42]} turn={0.4} size={1.1} /><Slab size={[0.34, 0.26, 0.34]} at={[0.24, 0.13, 0.36]} color="#ece6da" kind="plaster" /><Thing is="vase" at={[0.24, 0.26, 0.36]} turn={-0.3} /><Thing is="wateringcan" at={[0.12, 0, 0.72]} turn={0.4} />
        <Window {...sunlit([0.1, 0.8, 0], daylight, 3)} size={[0.9, 1.4]} />
      </>
    ),
    shot: { w: 1200, h: 1500, samples: 64, eye: [0.05, 0.75, 4], look: [0, 0.45, 0.3], fov: 17, lens: 0.013, focus: [0, 0.4, 0.5], center: [0, 0.5, 0.4], reach: 1.4, sun: { from: daylight, power: 3.5, size: 0.04 }, sky: 3 },
  },
  decor: {
    set: () => (
      <>
        <Wall color="#dcc7b4" /><group position={[0.1, 0, 0.27]}><Thing is="sideboard" /></group>
        <Thing is="mirror" at={[-0.2, TOP, 0.11]} /><Thing is="candleholders" at={[0.24, TOP, 0.28]} /><Thing is="vase" at={[0.5, TOP, 0.24]} turn={0.2} /><group position={[-0.46, TOP, 0.24]} rotation={[0, 0.35, 0]}><Thing is="cushion" size={0.62} /></group>
        <Window {...sunlit([0.3, 1.25, 0], daylight, 3.4)} size={[1.05, 1.6]} />
      </>
    ),
    shot: { w: 1600, h: 1280, samples: 64, eye: [0.05, 1.25, 4], look: [0.02, 1.06, 0.2], fov: 17.5, lens: 0.012, focus: [0, 0.9, 0.3], center: [0, 1, 0.3], reach: 1.7, sun: { from: daylight, power: 3.4, size: 0.04 }, sky: 2.9 },
  },
  story: {
    set: () => (
      <>
        <Wall color="#ece6da" /><group position={[0, 0, 0.27]}><Thing is="sideboard" /></group>
        <Thing is="bowls" at={[0.1, TOP, 0.3]} /><Thing is="teapot" at={[-0.24, TOP, 0.26]} turn={-0.4} /><Thing is="candleholders" at={[0.36, TOP, 0.2]} />
        <Window {...sunlit([0.05, 0.9, 0], [-4, 2.4, 2.6], 3)} size={[0.8, 1.1]} />
      </>
    ),
    shot: { w: 1400, h: 1700, samples: 64, eye: [-0.9, 1.1, 2.5], look: [0.02, 0.69, 0.3], fov: 17, lens: 0.016, focus: [0.05, 0.75, 0.42], center: [0, 0.7, 0.3], reach: 1.3, sun: { from: [-4, 2.4, 2.6], power: 3.8, size: 0.035 }, sky: 2.7 },
  },
};
// The same corner after dark, with the lamp on.
SCENES.evening = {
  set: () => (
    <>
      <Wall color="#c9b8a4" /><group position={[0.1, 0, 0.27]}><Thing is="sideboard" /></group>
      <Thing is="tablelamp" at={[0.02, TOP, 0.24]} lit /><Thing is="notebooks" at={[-0.32, TOP, 0.28]} turn={0.3} /><Thing is="mug" at={[-0.33, TOP + 0.103, 0.27]} turn={0.5} size={0.9} />
    </>
  ),
  shot: { ...SCENES.lighting.shot, spots: undefined, sun: { from: daylight, power: 0 }, sky: 0.3, bounce: 0.1, shine: 0.06, lamps: [{ at: [0.02, TOP + 0.33, 0.24], power: 0.8, size: 0.09 }], samples: 96, exposure: 1.12 },
};

// The room at the top of the home page, at three times of the same day.
const HeroRoom = ({ lit }) => (
  <>
    <Wall color="#dccdb8" /><Floor /><Skirting />
    <Rug at={[0.85, 1.5]} size={[2.9, 1.7]} turn={-0.04} />
    <group position={[1.42, 0.012, 0.62]} rotation={[0, -0.05, 0]}><Thing is="sofa" /></group>
    <group position={[2.52, 0, 0.36]} rotation={[0, Math.PI + 0.12, 0]}><Thing is="floorlamp" lit={lit} /></group>
    <group position={[1.18, 1.18, 0.03]}><group position={[0, 0, 0]} rotation={[0.08, 0, 0]}><Thing is="print" size={0.98} /></group></group>
    <Thing is="olivetree" at={[2.86, 0, 0.3]} turn={0.7} size={1.08} />
    <group position={[-0.32, 0.012, 1.2]} rotation={[0, 0.72, 0]}><Thing is="loungechair" /></group>
    <Thing is="coffeetable" at={[0.78, 0.012, 1.56]} />
    <Thing is="bowls" at={[0.68, 0.378, 1.5]} size={0.72} />
    <Thing is="notebooks" at={[0.95, 0.378, 1.6]} turn={0.5} size={0.85} />
    <Thing is="stool" at={[-1.06, 0, 0.72]} />
    <Thing is="globelamp" at={[-1.06, 0.452, 0.72]} lit={lit} />
  </>
);
const HERO = { w: 2000, h: 1125, samples: 48, eye: [0.5, 1.2, 6.5], look: [0.5, 0.98, 0], fov: 25.5, lens: 0.012, focus: [0.8, 0.5, 1.2], center: [0.7, 0.8, 0.8], reach: 3.5 };
const TALL = { ...HERO, w: 1200, h: 1080, samples: 40, eye: [0.5, 1.15, 6.5], look: [0.5, 0.98, 0], fov: 28 };
const TIMES = {
  Morning: { sun: { from: [-3.4, 2.7, 3.4], power: 3.5, size: 0.035, color: "#fff0dc" }, sky: 3.1 },
  Afternoon: { sun: { from: [3.4, 1.55, 3.3], power: 4.4, size: 0.03, color: "#ffb571" }, sky: 1.75, bounce: 0.42, skyColor: "#ffe6cc", exposure: 1.06 },
  Evening: { sun: { from: [-3, 3, 3], power: 0 }, sky: 0.34, bounce: 0.09, shine: 0.05, skyColor: "#93a5c4", exposure: 1.12, lamps: [{ at: [2.13, 1.22, 0.42], power: 1.5, size: 0.06 }, { at: [-1.06, 0.72, 0.72], power: 0.62, size: 0.16 }] },
};
for (const [time, light] of Object.entries(TIMES)) {
  const lit = time === "Evening";
  const pane = lit ? null : <Window {...sunlit(time === "Morning" ? [0.1, 1.25, 0] : [0.35, 1.1, 0], light.sun.from, 4)} size={[2, 2.3]} />;
  SCENES[`hero${time}`] = { set: () => <><HeroRoom lit={lit} />{pane}</>, shot: { ...HERO, ...light, ...(lit && { samples: 64 }) } };
  SCENES[`tall${time}`] = { set: () => <><HeroRoom lit={lit} />{pane}</>, shot: { ...TALL, ...light, ...(lit && { samples: 56 }) } };
}

// Two more rooms with things to choose from.
SCENES.kitchen = {
  set: () => (
    <>
      <Wall color="#a9b6b9" z={-0.42} /><Table y={0.74} color="#b58a62" z={0.9} depth={2.7} />
      <Thing is="boards" at={[-0.6, 0.74, -0.27]} size={1.15} />
      <Thing is="mills" at={[-0.31, 0.74, -0.12]} turn={0.2} size={1.1} />
      <Thing is="plates" at={[0.03, 0.74, 0.05]} size={1.05} />
      <Thing is="tumblers" at={[0.3, 0.74, 0.2]} size={1.12} />
      <Thing is="carafe" at={[0.4, 0.74, -0.13]} />
      <Thing is="teapot" at={[-0.32, 0.74, 0.25]} turn={0.5} />
      <Thing is="bowls" at={[0.68, 0.74, 0.02]} />
      <Thing is="mug" at={[-0.62, 0.74, 0.2]} turn={0.6} />
      <Window {...sunlit([0.05, 1.0, -0.42], daylight, 2.8)} size={[1.05, 1]} />
    </>
  ),
  shot: { w: 2000, h: 1084, samples: 48, eye: [0.04, 1.2, 3.1], look: [0.04, 0.905, 0], fov: 16.8, lens: 0.012, focus: [0, 0.8, 0.1], center: [0, 0.85, 0], reach: 1.4, sun: { from: daylight, power: 3.5, size: 0.04 }, sky: 2.9, spots: ["boards", "mills", "plates", "tumblers", "carafe", "teapot", "bowls", "mug"] },
};
SCENES.study = {
  set: () => (
    <>
      <Wall color="#c8a873" /><Floor color="#a68b6b" /><Skirting />
      <Thing is="bookcase" at={[-1.18, 0, 0.18]} />
      <Slab size={[1.5, 0.035, 0.62]} at={[0.42, 0.735, 0.34]} color="#b58a62" kind="wood" />
      {[-0.28, 1.12].flatMap((x) => [0.09, 0.59].map((z) => <Slab key={`${x}${z}`} size={[0.04, 0.72, 0.04]} at={[x, 0.36, z]} color="#96704b" kind="wood" />))}
      <Thing is="deskshelf" at={[0.5, 0.752, 0.18]} />
      <Thing is="bookends" at={[0.72, 0.906, 0.18]} size={0.92} />
      <Thing is="clock" at={[0.18, 0.906, 0.18]} turn={0.15} />
      <Thing is="desklamp" at={[-0.13, 0.752, 0.26]} turn={0.1} />
      <Thing is="pencup" at={[1.06, 0.752, 0.42]} />
      <group position={[0.34, 0, 0.92]} rotation={[0, Math.PI - 0.35, 0]}><Thing is="diningchair" /></group>
      <Thing is="planter" at={[1.62, 0, 0.36]} size={1.12} />
      <Thing is="hamper" at={[-0.5, 0, 0.3]} size={0.82} />
      <Window {...sunlit([0.3, 1.3, 0], [-3.4, 2.7, 3], 4)} size={[1.7, 2]} />
    </>
  ),
  shot: { w: 2000, h: 1084, samples: 48, eye: [0.1, 1.1, 5.6], look: [0.1, 0.9, 0], fov: 21, lens: 0.012, focus: [0, 0.8, 0.4], center: [0, 0.8, 0.5], reach: 2.8, sun: { from: [-3.4, 2.7, 3], power: 3.5, size: 0.035 }, sky: 3, spots: ["bookcase", "deskshelf", "bookends", "clock", "desklamp", "pencup", "diningchair", "planter", "hamper"] },
};

// Every department has its own colour of paper behind its products.
export const PAPER = {
  furniture: ["#b3baa3", ["loungechair", "sideboard", "sidetable", "stool", "sofa", "coffeetable", "diningchair", "bookcase"]],
  lighting: ["#c58a6e", ["tablelamp", "desklamp", "lantern", "domelamp", "floorlamp", "globelamp"]],
  tableware: ["#a7b6bc", ["mug", "bowls", "teapot", "carafe", "plates", "tumblers", "boards", "mills"]],
  storage: ["#c9aca2", ["basket", "canisters", "crate", "ovalboxes", "hamper"]],
  decor: ["#4f6557", ["mirror", "cushion", "candleholders", "ringvase", "throw", "print", "candle"]],
  desk: ["#c8a56f", ["clock", "notebooks", "pencup", "bookends", "deskshelf"]],
  plants: ["#dcbfac", ["plant", "vase", "wateringcan", "olivetree", "snakeplant", "planter"]],
};
const paperOf = (name) => Object.values(PAPER).find(([, names]) => names.includes(name))?.[0] || "#e9e4da";

// How each product is seen: [turn in the first picture, turn in the second, camera height in degrees, nearness of the second].
export const VIEWS = {
  mug: [0.45, -0.7, 14, 1.5], bowls: [0, 0.8, 16, 1.45], teapot: [0.3, -0.75, 12, 1.4], carafe: [0, 0.6, 10, 1.7], tablelamp: [0, 0.4, 7, 1.7], desklamp: [0.25, -0.6, 8, 1.6], lantern: [0.5, -0.35, 9, 1.6],
  basket: [0.35, 0.9, 14, 1.6], canisters: [0.25, -0.45, 10, 1.6], crate: [0.5, -0.45, 16, 1.4], clock: [0.35, -0.4, 8, 1.5], notebooks: [0.45, -0.5, 22, 1.35], pencup: [0.2, 0.9, 12, 1.6], plant: [0.4, 1.5, 9, 1.6],
  vase: [0.3, 1, 9, 1.6], wateringcan: [0.3, -0.8, 12, 1.4], loungechair: [-0.6, 0.55, 9, 1.35], stool: [0.2, 0.8, 11, 1.6], sidetable: [0, 0.4, 12, 1.6], sideboard: [-0.42, 0.5, 8, 1.6], mirror: [-0.3, 0.42, 5, 1.6], cushion: [-0.3, 0.45, 8, 1.4], candleholders: [0.2, -0.6, 8, 1.6],
  sofa: [-0.38, 0.6, 9, 1.5], coffeetable: [0, 0.5, 15, 1.5], diningchair: [-0.6, 2.5, 12, 1.5], bookcase: [-0.42, 0.4, 5, 1.6], domelamp: [0, 0.4, 8, 1.6], floorlamp: [0.25, -0.5, 4, 2.2], globelamp: [0, 0.6, 6, 1.6],
  plates: [0.2, 0.9, 13, 1.45], tumblers: [0.1, -0.6, 12, 1.5], boards: [-0.25, 0.4, 6, 1.5], mills: [0, 0.7, 8, 1.6], ovalboxes: [0.35, -0.6, 14, 1.5], hamper: [0.35, 0.9, 11, 1.5], ringvase: [0.3, -0.5, 6, 1.6], throw: [-0.45, 0.5, 17, 1.4],
  print: [-0.28, 0.4, 4, 1.6], candle: [0.1, -0.5, 13, 1.45], bookends: [-0.4, 0.5, 10, 1.5], deskshelf: [-0.4, 0.5, 12, 1.5], olivetree: [0.3, 1.2, 5, 1.9], snakeplant: [0.3, 1.2, 8, 1.6], planter: [0.3, 1.1, 8, 1.7],
};
const ON_FLOOR = ["loungechair", "stool", "sidetable", "sideboard", "sofa", "coffeetable", "diningchair", "bookcase", "floorlamp", "olivetree", "planter", "hamper"];
const LEANING = { mirror: 0.28, cushion: 0.28, print: 0.36, boards: 0.36 };

/** One product by itself: on a pale ledge, or on the floor if it is furniture. */
export function Alone({ name, second, r }) {
  const turn = VIEWS[name][second ? 1 : 0];
  const floor = ON_FLOOR.includes(name);
  const paper = paperOf(name);
  return (
    <>
      <mesh position={[0, r * 3, -r * (LEANING[name] || 1.5)]} receiveShadow userData={{ kind: "plaster" }}><boxGeometry args={[r * 30, r * 16, 0.001]} /><meshStandardMaterial color={paper} roughness={1} /></mesh>
      <mesh position={[0, -r * 2, floor ? r * 6 : -r * 8.7]} receiveShadow userData={{ kind: "plaster" }}><boxGeometry args={[r * 30, r * 4, r * 20]} /><meshStandardMaterial color={paper} roughness={1} /></mesh>
      <Thing is={name} turn={turn} />
    </>
  );
}
