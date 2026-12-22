import { useThree } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useRef } from "react";
import { DoubleSide } from "three";
import { calm } from "./support.jsx";

/** Runs `apply` with a value that glides between 0 and 1. The scene only draws while something changes. */
export function useGlide(on, apply, duration = 0.9) {
  const invalidate = useThree((s) => s.invalidate);
  const level = useRef({ v: on ? 1 : 0 });
  const run = useRef(apply);
  run.current = apply;
  useEffect(() => {
    const update = () => {
      run.current(level.current.v);
      invalidate();
    };
    update();
    const tween = gsap.to(level.current, { v: on ? 1 : 0, duration: calm() ? 0 : duration, ease: "power2.inOut", onUpdate: update, onComplete: update });
    return () => tween.kill();
  }, [on, duration, invalidate]);
}

/** A bulb that lights the scene around it when switched on. */
export function Bulb({ lit, position, power, r = 0.09 }) {
  const light = useRef(null);
  const glass = useRef(null);
  useGlide(lit, (v) => {
    light.current.intensity = power * v;
    glass.current.emissiveIntensity = 2.2 * v;
  });
  return (
    <group position={position}>
      <pointLight ref={light} color="#ffc873" intensity={0} distance={9} decay={1.6} />
      <mesh>
        <sphereGeometry args={[r, 20, 16]} />
        <meshStandardMaterial ref={glass} color="#fff6e0" emissive="#ffd48a" emissiveIntensity={0} />
      </mesh>
    </group>
  );
}

/** A shade that shines through when its lamp is on. Its geometry comes in as children. */
export function Shade({ lit, color, glow = 0.75, children, ...props }) {
  const material = useRef(null);
  useGlide(lit, (v) => { material.current.emissiveIntensity = glow * v; });
  return (
    <mesh castShadow={!lit} receiveShadow {...props}>
      {children}
      <meshStandardMaterial ref={material} color={color} emissive="#ffb566" emissiveIntensity={0} roughness={0.8} side={DoubleSide} />
    </mesh>
  );
}
