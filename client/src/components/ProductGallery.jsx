import { Lightbulb, LightbulbOff, Maximize2, Rotate3d, RotateCw, X } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import toast from "react-hot-toast";
import { isLamp, level3D, modelOf, Optional } from "../three/support.jsx";
import { scrollGently } from "./motion.jsx";
import { Badge, ProductImage } from "./products.jsx";
import { toneOf } from "./tones.js";
import { Zoom } from "./Zoom.jsx";

const ProductStage = lazy(() => import("../three/ProductStage.jsx"));

/** A solid version of the product that can be turned round. It is only loaded when someone asks for it. */
function Turnable({ name, paper, onClose }) {
  const [ready, setReady] = useState(false);
  const [angle, setAngle] = useState(-20);
  const [lit, setLit] = useState(false);
  const grab = useRef(null);
  const id = useId();
  const onReady = useCallback(() => setReady(true), []);
  const onFail = useCallback(() => {
    toast.error("The 3D view doesn't work on this device.");
    onClose();
  }, [onClose]);
  const wrapAngle = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
  return (
    <div className="absolute inset-0 bg-[#e6dfd2]">
      {!ready && <p role="status" className="absolute inset-0 flex items-center justify-center text-ink-soft">Loading the 3D view</p>}
      <div
        className={`absolute inset-0 cursor-grab touch-pan-y transition-opacity duration-500 active:cursor-grabbing ${ready ? "" : "opacity-0"}`}
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          grab.current = { x: e.clientX, angle };
        }}
        onPointerMove={(e) => grab.current && setAngle(Math.round(wrapAngle(grab.current.angle + (e.clientX - grab.current.x) * 0.6)))}
        onPointerUp={() => (grab.current = null)}
        onPointerCancel={() => (grab.current = null)}
      >
        <Optional onFail={onFail}>
          <Suspense fallback={null}><ProductStage name={name} paper={paper} lit={lit} angle={angle} onReady={onReady} onFail={onFail} /></Suspense>
        </Optional>
      </div>
      <button type="button" onClick={onClose} className="icon-btn absolute! right-3 top-3 bg-white hover:bg-sand" aria-label="Back to the pictures"><X size={20} strokeWidth={1.5} aria-hidden="true" /></button>
      <div className="absolute inset-x-3 bottom-3 flex items-center gap-4 rounded-ui bg-card px-4 shadow-lift sm:inset-x-5 sm:bottom-5">
        <label htmlFor={id} className="flex shrink-0 items-center gap-2 text-sm font-medium"><RotateCw size={17} strokeWidth={1.5} aria-hidden="true" /> Turn</label>
        <input id={id} type="range" min="-180" max="180" step="5" value={angle} onChange={(e) => setAngle(Number(e.target.value))} aria-valuetext={`${angle} degrees`} className="h-12 min-w-0 grow cursor-pointer accent-forest" />
        {isLamp(name) && (
          <button type="button" onClick={() => setLit(!lit)} aria-label={lit ? "Switch the lamp off" : "Switch the lamp on"} className={`icon-btn ${lit ? "bg-tint-ochre" : ""}`}>
            {lit ? <LightbulbOff size={19} strokeWidth={1.5} aria-hidden="true" /> : <Lightbulb size={19} strokeWidth={1.5} aria-hidden="true" />}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The product's pictures: swipe them on a phone, or choose one from the small versions beside them.
 * `stacked` is for the product's own page, where large screens show all pictures under each other at full width.
 */
export function ProductGallery({ product, stacked = false, show }) {
  const track = useRef(null);
  const [shown, setShown] = useState(0);
  const [zoom, setZoom] = useState(null); // the picture open over the whole screen
  const closeZoom = useCallback(() => setZoom(null), []);
  const [solid, setSolid] = useState(false);
  const closeSolid = useCallback(() => setSolid(false), []);
  const images = product.images.length ? product.images : [null];
  const model = modelOf(product);
  const go = useCallback((i) => {
    setSolid(false);
    track.current.scrollTo({ left: i * track.current.clientWidth, behavior: scrollGently() });
    if (stacked && window.matchMedia("(min-width: 64rem)").matches) track.current.children[i]?.scrollIntoView({ block: "nearest", behavior: scrollGently() });
  }, [stacked]);
  // A chosen colour or size can bring its own picture forward.
  const lastShow = useRef(show); // the first choice is the one the page opens with, so nothing moves then
  useEffect(() => {
    if (show === lastShow.current) return;
    lastShow.current = show;
    if (show != null && product.images[show]) go(show);
  }, [show, product.images, go]);
  return (
    <div className={stacked ? "" : "gap-4 lg:flex lg:flex-row-reverse"} style={stacked ? { backgroundColor: toneOf(product).paper } : undefined}>
      <div className={`relative w-full overflow-hidden aspect-4/5 ${stacked ? "lg:aspect-auto" : "bg-sand"}`}>
        <ul ref={track} onScroll={(e) => setShown(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className={`no-bar flex size-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain ${stacked ? "lg:block lg:h-auto lg:snap-none lg:overflow-visible" : ""}`}>
          {images.map((image, i) => <li key={image?.url || i} data-arrived={stacked && i === 0 ? "" : undefined} className={`h-full w-full shrink-0 snap-center ${stacked ? "lg:aspect-4/5 lg:h-auto" : ""} ${stacked && i === 0 ? "[view-transition-name:product-picture]" : ""}`}>{image ? (
            <button type="button" onClick={() => setZoom(i)} className="block size-full cursor-zoom-in" aria-label={`Enlarge picture ${i + 1} of ${product.name}`}>
              <ProductImage image={image} name={product.name} eager={i === 0} fetchPriority={i === 0 ? "high" : undefined} />
            </button>
          ) : <ProductImage image={image} name={product.name} />}</li>)}
        </ul>
        <Badge product={product} className="absolute left-4 top-4" />
        {product.images.length > 0 && !solid && (
          <button type="button" onClick={() => setZoom(shown)} className="icon-btn absolute! right-4 top-4 bg-white shadow-lift hover:bg-forest! hover:text-white" aria-label="Enlarge the pictures" title="Enlarge">
            <Maximize2 size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        )}
        {model && !solid && level3D() !== "none" && (
          <button type="button" onClick={() => setSolid(true)} className={`absolute left-4 flex min-h-11 ${stacked ? "bottom-4 lg:bottom-auto lg:left-6 lg:top-[calc((100vw*0.528)*1.25-4.25rem)] 2xl:top-[calc(min(100vw,110rem)*0.66-4.25rem)]" : "bottom-4"} items-center gap-2 rounded-ui bg-white px-4 text-sm font-medium shadow-lift transition-colors duration-200 hover:bg-forest hover:text-white`}>
            <Rotate3d size={18} strokeWidth={1.5} aria-hidden="true" /> View in 3D
          </button>
        )}
        <Zoom images={product.images} name={product.name} start={zoom ?? 0} open={zoom !== null} onClose={closeZoom} />
        {solid && <div className={`absolute inset-x-0 top-0 ${stacked ? "aspect-4/5" : "bottom-0"}`}><Turnable name={model} paper={toneOf(product).paper} onClose={closeSolid} /></div>}
      </div>
      {images.length > 1 && (
        <ul className={`flex shrink-0 gap-3 ${stacked ? "px-5 py-3 sm:px-8 lg:hidden" : "mt-3 lg:mt-0 lg:w-20 lg:flex-col"}`}>
          {images.map((image, i) => (
            <li key={image.url}>
              <button type="button" onClick={() => go(i)} aria-label={`Picture ${i + 1} of ${images.length}`} aria-pressed={i === shown && !solid} className={`block aspect-4/5 w-16 overflow-hidden bg-sand outline-offset-2 transition-opacity duration-300 lg:w-full ${i === shown && !solid ? "outline outline-ink" : "opacity-65 hover:opacity-100"}`}>
                <ProductImage image={image} name="" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
