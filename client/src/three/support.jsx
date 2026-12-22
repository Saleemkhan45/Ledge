import { Component } from "react";

// Kept apart from the 3D code, so pages can ask these questions without downloading it.
const NAMES = new Set(["mug", "bowls", "teapot", "carafe", "tablelamp", "desklamp", "lantern", "basket", "canisters", "crate", "clock", "notebooks", "pencup", "plant", "vase", "wateringcan",
  "loungechair", "stool", "sidetable", "sideboard", "mirror", "cushion", "candleholders",
  "sofa", "coffeetable", "diningchair", "bookcase", "domelamp", "floorlamp", "globelamp", "plates", "tumblers", "boards", "mills", "ovalboxes", "hamper", "ringvase", "throw", "print", "candle", "bookends", "deskshelf",
  "olivetree", "snakeplant", "planter"]);
const LAMPS = new Set(["tablelamp", "desklamp", "lantern", "domelamp", "floorlamp", "globelamp"]);

/** The 3D model that belongs to a product's first picture. Your own photographs have none and stay photographs. */
export function modelOf(product) {
  const name = /\/media\/(?:products|objects)\/(\w+)\.(?:svg|webp)$/.exec(product?.images?.[0]?.url || "")?.[1];
  return NAMES.has(name) ? name : null;
}
export const isLamp = (name) => LAMPS.has(name);

let level;
/**
 * How much 3D this device can take.
 * full: animated. lite: no graphics card in use, so only still pictures of the scene are drawn. none: only pictures.
 */
export function level3D() {
  if (level) return level;
  const context = (options) => {
    const gl = document.createElement("canvas").getContext("webgl2", options);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  };
  try {
    if (navigator.connection?.saveData) level = "none";
    else if (context({ failIfMajorPerformanceCaveat: true })) level = "full";
    else level = context({}) ? "lite" : "none";
  } catch {
    level = "none";
  }
  return level;
}
/** True when things should change at once instead of moving. */
export const calm = () => level3D() !== "full" || matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Canvas settings for this device. */
export const quality = (dpr) => ({
  frameloop: "demand", flat: true, shadows: "percentage", dpr: level3D() === "full" ? [1, dpr] : 1, gl: { antialias: true, powerPreference: "low-power" },
});

/** If the 3D part fails, the pictures underneath simply stay. */
export class Optional extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail?.();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
