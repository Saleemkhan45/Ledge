// The picture studio. It isn't part of the store: `npm run dev`, then open /studio/ and call `shoot` in the console.
//   await shoot("hero")            a room from scenes.jsx
//   await shoot("mug")             a product by itself, first picture
//   await shoot("mug", true)       the same product, second picture
import { Canvas, useThree } from "@react-three/fiber";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Box3, photograph, Vector3 } from "./camera.js";
import { Alone, METRES, SCENES, Thing, VIEWS } from "./scenes.jsx";

let show;
let kit;
const Kit = () => {
  kit = useThree();
  return null;
};
function Studio() {
  const [subject, setSubject] = useState(null);
  show = setSubject;
  return <Canvas frameloop="never" flat shadows="basic" gl={{ antialias: false, preserveDrawingBuffer: true }}><Kit />{subject}</Canvas>;
}
createRoot(document.getElementById("root")).render(<Studio />);

const settle = (ms = 250) => new Promise((done) => setTimeout(done, ms));
async function put(element) {
  flushSync(() => show(null));
  await settle(60);
  flushSync(() => show(element));
  await settle();
}
/** The lamps in the models are for the store's 3D view. Here the studio brings its own light. */
const lampsOff = () => kit.scene.traverse((o) => { if (o.isPointLight) o.visible = false; });

const LONG = { sideboard: 0.86, sofa: 0.86, deskshelf: 0.84, bookends: 0.8 }; // how much of the picture's width long things may take
const HIGH = { floorlamp: 0.74, olivetree: 0.72, bookcase: 0.66, planter: 0.64, snakeplant: 0.62, ringvase: 0.62 }; // and of its height, for tall ones
async function alone(name, second, over) {
  const [, , height, near] = VIEWS[name];
  const turn = VIEWS[name][second ? 1 : 0];
  await put(<Thing is={name} turn={turn} />);
  const box = new Box3().setFromObject(kit.scene.getObjectByName(name));
  const size = box.getSize(new Vector3());
  const middle = box.getCenter(new Vector3());
  const r = Math.max(size.x, size.y, size.z) / 2;
  await put(<Alone name={name} second={second} r={r} />);
  lampsOff();
  const [w, h, fov] = [over.w || 840, over.h || 1050, 17];
  const tall = Math.tan((fov / 2) * (Math.PI / 180));
  const zoom = second ? near : 1;
  const away = Math.max(size.y / (2 * tall * (HIGH[name] || 0.56)), size.x / (2 * tall * (w / h) * (LONG[name] || 0.74))) / zoom + size.z / 2;
  const up = ((second ? height + 5 : height) * Math.PI) / 180;
  const look = [middle.x + (second ? size.x * 0.06 : 0), second ? middle.y + size.y * (LONG[name] ? 0.1 : 0.08) : middle.y + size.y * 0.03 - away * tall * 0.05, middle.z];
  return photograph(kit, {
    w, h, fov, look, eye: [look[0], look[1] + away * Math.sin(up), look[2] + away * Math.cos(up)], center: [0, middle.y, 0], reach: r * 3.2, samples: 40,
    lens: r * (second ? 0.055 : 0.018), focus: [middle.x, middle.y, box.max.z * 0.6], sun: { from: [-3.4, 3.4, 3.6], power: 2.2, size: 0.2 }, sky: 2.7, bounce: 0.45, exposure: 0.94, ...over,
  });
}

window.shoot = async (name, second = false, over = {}) => {
  if (!SCENES[name]) return alone(name, second, over);
  await put(SCENES[name].set());
  lampsOff();
  return photograph(kit, { ...SCENES[name].shot, ...over });
};
window.names = { scenes: Object.keys(SCENES), products: Object.keys(VIEWS), METRES };
