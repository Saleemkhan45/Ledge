import { Canvas, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useLayoutEffect, useRef } from "react";
import { MathUtils } from "three";
import { useGlide } from "./glow.jsx";
import { Model } from "./models.jsx";
import { Started } from "./stage.jsx";
import { calm, quality } from "./support.jsx";

// Brings small objects closer, so each one fills its picture about equally.
const SCALE = { mug: 1.5, bowls: 1.4, teapot: 1.32, basket: 1.22, notebooks: 1.35, clock: 1.2, crate: 1.2, canisters: 1.2, lantern: 1.12, wateringcan: 1.12, pencup: 1.1, plant: 1.05,
  loungechair: 1.65, stool: 2.9, sidetable: 2.7, sideboard: 1.02, mirror: 1.55, cushion: 2.5, candleholders: 3,
  sofa: 0.95, coffeetable: 1.9, diningchair: 1.75, bookcase: 0.98, domelamp: 3.6, floorlamp: 1, globelamp: 3.7, plates: 4.6, tumblers: 6.5, boards: 3, mills: 6, ovalboxes: 5, hamper: 2.4,
  ringvase: 2.9, throw: 3.4, print: 1.95, candle: 9, bookends: 3.6, deskshelf: 1.8, olivetree: 1.05, snakeplant: 2.3, planter: 1.75 };

function Camera() {
  const { camera, invalidate } = useThree();
  useLayoutEffect(() => {
    camera.position.set(0, 1.95, 7.2);
    camera.lookAt(0, 0.72, 0);
    invalidate();
  }, [camera, invalidate]);
  return null;
}

function Light({ lit }) {
  const sky = useRef(null);
  const sun = useRef(null);
  useGlide(lit, (v) => {
    sky.current.intensity = MathUtils.lerp(2.3, 0.5, v);
    sun.current.intensity = MathUtils.lerp(1.6, 0.05, v);
  });
  return (
    <>
      <hemisphereLight ref={sky} args={["#fffaf0", "#d8c7ad", 2.3]} />
      <directionalLight ref={sun} position={[-3.5, 5.5, 4.5]} color="#fff3dc" intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-3, 3, 3, -3, 0.5, 20]} />
      </directionalLight>
    </>
  );
}

function Turntable({ name, lit, angle }) {
  const ref = useRef(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    gsap.to(ref.current.rotation, { y: MathUtils.degToRad(angle), duration: calm() ? 0 : 0.35, ease: "power2.out", overwrite: true, onUpdate: invalidate, onComplete: invalidate });
  }, [angle, invalidate]);
  return <group ref={ref} scale={SCALE[name] || 1}><Model name={name} lit={lit} /></group>;
}

/** One product on its own, seen from the front, turned by `angle` degrees. */
export default function ProductStage({ name, lit, angle, paper = "#e9e2d5", onReady, onFail }) {
  return (
    <Canvas {...quality(1.75)} camera={{ fov: 25, near: 0.5, far: 30 }}>
      <Camera />
      <Light lit={lit} />
      <mesh receiveShadow position={[0, 3, -1.5]}><planeGeometry args={[24, 14]} /><meshStandardMaterial color={paper} roughness={1} /></mesh>
      <mesh receiveShadow position={[0, -1, 3]}><boxGeometry args={[24, 2, 9]} /><meshStandardMaterial color={paper} roughness={0.9} /></mesh>
      <Turntable name={name} lit={lit} angle={angle} />
      <Started onReady={onReady} onFail={onFail} />
    </Canvas>
  );
}
