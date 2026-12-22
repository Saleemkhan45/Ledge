import { RoundedBox } from "@react-three/drei";
import { useMemo } from "react";
import { DoubleSide, PlaneGeometry, Shape, Vector2 } from "three";

// Furniture and décor as solid objects, in metres. Every object stands on y = 0.
export const F = { oak: "#b58a62", oakDark: "#96704b", oat: "#ddd2be", terracotta: "#9d5a42", forest: "#34493d", brass: "#b8924f", wax: "#efe6d3", mirror: "#dfe3e0" };

export const Skin = ({ color, ...props }) => <meshStandardMaterial color={color} roughness={0.6} {...props} />;

export const Block = ({ size, color, radius = 0.008, ...props }) => (
  <RoundedBox args={size} radius={Math.min(radius, ...size.map((s) => s * 0.49))} smoothness={3} castShadow receiveShadow {...props}><Skin color={color} /></RoundedBox>
);

export function Turning({ points, color, material, ...props }) {
  const profile = useMemo(() => points.map(([r, y]) => new Vector2(r, y)), [points]);
  return (
    <mesh castShadow receiveShadow {...props}>
      <latheGeometry args={[profile, 72]} />
      <Skin color={color} side={DoubleSide} {...material} />
    </mesh>
  );
}

/** A leg between two points on the floor plan: [x, z] at the foot and at the top. */
export function Leg({ foot, top, height, r = 0.016, r2 = r * 1.35, color }) {
  const [dx, dz] = [top[0] - foot[0], top[1] - foot[1]];
  const length = Math.hypot(dx, height, dz);
  return (
    <group position={[foot[0], 0, foot[1]]} rotation={[0, -Math.atan2(dz, dx), 0]}>
      <group rotation={[0, 0, -Math.atan2(Math.hypot(dx, dz), height)]}>
        <mesh castShadow receiveShadow position={[0, length / 2, 0]}><cylinderGeometry args={[r2, r, length, 28]} /><Skin color={color} /></mesh>
      </group>
    </group>
  );
}

/** Something stuffed. A high `power` gives a squared pad, a low one a loose cushion with pointed corners. */
export function Stuffed({ size: [w, h, t], power = 8, pinch = 0, color, ...props }) {
  const geometry = useMemo(() => {
    const plane = new PlaneGeometry(2, 2, 56, 56);
    const at = plane.attributes.position;
    for (let i = 0; i < at.count; i += 1) {
      const [x, y] = [at.getX(i), at.getY(i)];
      const full = ((1 - Math.abs(x) ** power) * (1 - Math.abs(y) ** power)) ** 0.42;
      const crease = pinch * 0.05 * Math.sin(x * 9 + y * 4) * Math.sin(y * 7 - x * 3) * full;
      at.setXYZ(i, (x * w * (1 - pinch * (1 - y * y))) / 2, (y * h * (1 - pinch * (1 - x * x))) / 2, (t / 2) * (full + crease));
    }
    plane.computeVertexNormals();
    return plane;
  }, [w, h, t, power, pinch]);
  return (
    <group {...props}>
      {[0, Math.PI].map((turn) => <mesh key={turn} geometry={geometry} rotation={[0, turn, 0]} castShadow receiveShadow><Skin color={color} roughness={0.95} side={DoubleSide} /></mesh>)}
    </group>
  );
}

export const LoungeChair = () => (
  <>
    {[-1, 1].map((s) => (
      <group key={s}>
        <Leg foot={[s * 0.335, 0.31]} top={[s * 0.32, 0.27]} height={0.56} color={F.oak} />
        <Leg foot={[s * 0.335, -0.37]} top={[s * 0.32, -0.29]} height={0.52} color={F.oak} />
        <Block size={[0.075, 0.028, 0.7]} radius={0.013} color={F.oak} position={[s * 0.325, 0.55, -0.01]} rotation={[-0.05, 0, 0]} />
        <Block size={[0.024, 0.045, 0.6]} color={F.oak} position={[s * 0.318, 0.27, -0.02]} rotation={[-0.08, 0, 0]} />
      </group>
    ))}
    {[0.25, -0.27].map((z) => <Block key={z} size={[0.64, 0.045, 0.024]} color={F.oak} position={[0, z > 0 ? 0.295 : 0.25, z]} />)}
    <group position={[0, 0.3, -0.24]} rotation={[-0.32, 0, 0]}>
      {[0.12, 0.27, 0.42].map((y) => <Block key={y} size={[0.62, 0.05, 0.018]} color={F.oak} position={[0, y, -0.02]} />)}
      {[-0.29, 0.29].map((x) => <Block key={x} size={[0.03, 0.52, 0.024]} color={F.oak} position={[x, 0.24, -0.02]} />)}
      <Stuffed size={[0.57, 0.52, 0.15]} color={F.oat} position={[0, 0.33, 0.065]} />
    </group>
    <Stuffed size={[0.58, 0.6, 0.16]} color={F.oat} position={[0, 0.375, 0.03]} rotation={[-Math.PI / 2 - 0.09, 0, 0]} />
  </>
);

const SEAT = [[0, 0.418], [0.14, 0.418], [0.168, 0.428], [0.175, 0.44], [0.168, 0.452], [0.15, 0.456], [0, 0.448]];
export const Stool = () => (
  <>
    <Turning points={SEAT} color={F.oak} />
    {[0.5, 0.5 + (Math.PI * 2) / 3, 0.5 + (Math.PI * 4) / 3].map((a) => (
      <Leg key={a} foot={[Math.cos(a) * 0.19, Math.sin(a) * 0.19]} top={[Math.cos(a) * 0.1, Math.sin(a) * 0.1]} height={0.42} r={0.012} r2={0.019} color={F.oak} />
    ))}
  </>
);

const PEDESTAL = [[0, 0], [0.165, 0], [0.17, 0.006], [0.168, 0.016], [0.06, 0.022], [0.045, 0.03], [0.045, 0.45], [0.06, 0.468], [0.235, 0.474], [0.245, 0.482], [0.245, 0.494], [0.238, 0.5], [0, 0.5]];
export const SideTable = () => <Turning points={PEDESTAL} color={F.forest} material={{ roughness: 0.5 }} />;

const FLUTES = Array.from({ length: 62 }, (_, i) => (i - 30.5) * 0.0248);
export const Sideboard = () => (
  <>
    <Block size={[1.6, 0.5, 0.4]} radius={0.014} color={F.oak} position={[0, 0.41, 0]} />
    <Block size={[1.63, 0.026, 0.44]} radius={0.01} color={F.oak} position={[0, 0.67, 0.005]} />
    {FLUTES.map((x) => <mesh key={x} castShadow receiveShadow position={[x, 0.41, 0.2]}><cylinderGeometry args={[0.0122, 0.0122, 0.45, 14]} /><Skin color={F.oak} /></mesh>)}
    {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Leg key={`${x}${z}`} foot={[x * 0.7, z * 0.14]} top={[x * 0.68, z * 0.13]} height={0.17} r={0.014} r2={0.019} color={F.oakDark} />))}
    {[-0.035, 0.035].map((x) => <mesh key={x} castShadow position={[x, 0.42, 0.222]}><sphereGeometry args={[0.011, 20, 16]} /><Skin color={F.brass} metalness={0.9} roughness={0.35} /></mesh>)}
  </>
);

function arch(w, h) {
  const shape = new Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(-w / 2, h - w / 2);
  shape.absarc(0, h - w / 2, w / 2, Math.PI, 0, true);
  shape.lineTo(w / 2, 0);
  shape.closePath();
  return shape;
}
export function Mirror() {
  const [frame, glass] = useMemo(() => [arch(0.56, 0.95), arch(0.52, 0.91)], []);
  return (
    <group position={[0, 0.004, 0]} rotation={[-0.09, 0, 0]}>
      <mesh castShadow receiveShadow><extrudeGeometry args={[frame, { depth: 0.022, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3, curveSegments: 48 }]} /><Skin color={F.oak} /></mesh>
      <mesh position={[0, 0.02, 0.0275]}><shapeGeometry args={[glass, 48]} /><Skin color={F.mirror} metalness={1} roughness={0.06} /></mesh>
    </group>
  );
}

export const LinenCushion = () => <Stuffed size={[0.5, 0.5, 0.19]} power={2.4} pinch={0.055} color={F.terracotta} position={[0, 0.235, 0]} rotation={[-0.2, 0, 0]} />;

const holder = (h) => [[0, 0], [0.045, 0], [0.048, 0.004], [0.044, 0.01], [0.012, 0.016], [0.008, 0.03], [0.008, h - 0.03], [0.018, h - 0.02], [0.019, h], [0.013, h], [0.012, h - 0.01], [0, h - 0.01]];
const [TALL, SHORT] = [holder(0.19), holder(0.12)];
const Candle = ({ points, height, ...props }) => (
  <group {...props}>
    <Turning points={points} color={F.brass} material={{ metalness: 0.9, roughness: 0.32 }} />
    <mesh castShadow receiveShadow position={[0, height + 0.115, 0]}><cylinderGeometry args={[0.0075, 0.0115, 0.25, 28]} /><Skin color={F.wax} /></mesh>
    <mesh position={[0, height + 0.246, 0]}><cylinderGeometry args={[0.001, 0.001, 0.014, 6]} /><Skin color="#3b352c" /></mesh>
  </group>
);
export const CandleHolders = () => (
  <>
    <Candle points={TALL} height={0.19} position={[-0.055, 0, -0.02]} />
    <Candle points={SHORT} height={0.12} position={[0.06, 0, 0.03]} />
  </>
);
