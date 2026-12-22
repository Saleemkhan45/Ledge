import { ArrowLeft, ArrowRight, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mediaUrl } from "../services/api.js";
import { CloseButton, Sheet } from "./Sheet.jsx";

const SCALE = 2.5;

/**
 * The product's pictures over the whole screen. A click or tap magnifies the spot it lands on;
 * then the mouse, a finger or the arrow keys move around. Escape or the close button ends it.
 */
export function Zoom({ images, name, start, open, onClose }) {
  const [index, setIndex] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const drag = useRef(null);
  const frame = useRef(null);
  useEffect(() => {
    if (open) setIndex(start);
  }, [open, start]);
  useEffect(() => {
    setZoomed(false);
    setOrigin({ x: 50, y: 50 });
  }, [index]);

  const at = (e) => {
    const box = frame.current.getBoundingClientRect();
    return { x: Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)), y: Math.min(100, Math.max(0, ((e.clientY - box.top) / box.height) * 100)) };
  };
  const step = (by) => setIndex((i) => (i + by + images.length) % images.length);
  const image = images[index];
  const many = images.length > 1;

  const onKeyDown = (e) => {
    if (zoomed && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      const move = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
      setOrigin((o) => ({ x: Math.min(100, Math.max(0, o.x + move[0])), y: Math.min(100, Math.max(0, o.y + move[1])) }));
    } else if (many && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      step(e.key === "ArrowLeft" ? -1 : 1);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} side="full" aria-label={`Pictures of ${name}`} onKeyDown={onKeyDown}>
      {image && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <p className="text-sm text-ink-soft" aria-live="polite">{many ? `Picture ${index + 1} of ${images.length}` : name}</p>
            <div className="flex items-center gap-1">
              <button type="button" className="icon-btn" onClick={() => setZoomed(!zoomed)} aria-pressed={zoomed} aria-label={zoomed ? "Zoom out" : "Zoom in"} data-focus>
                {zoomed ? <ZoomOut size={21} strokeWidth={1.5} aria-hidden="true" /> : <ZoomIn size={21} strokeWidth={1.5} aria-hidden="true" />}
              </button>
              <CloseButton onClose={onClose} label="Close the pictures" />
            </div>
          </div>
          <div
            ref={frame}
            className={`relative min-h-0 grow overflow-hidden select-none ${zoomed ? "cursor-zoom-out touch-none" : "cursor-zoom-in"}`}
            onClick={(e) => {
              if (drag.current?.moved) return;
              if (!zoomed) setOrigin(at(e));
              setZoomed(!zoomed);
            }}
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, y: e.clientY, origin, moved: false, touch: e.pointerType !== "mouse" };
            }}
            onPointerMove={(e) => {
              if (!zoomed) return;
              if (e.pointerType === "mouse") return setOrigin(at(e));
              const d = drag.current;
              if (!d) return;
              const box = frame.current.getBoundingClientRect();
              const dx = ((e.clientX - d.x) / box.width) * 100;
              const dy = ((e.clientY - d.y) / box.height) * 100;
              if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
              // A finger drags the picture, so the spot in view moves the other way.
              setOrigin({ x: Math.min(100, Math.max(0, d.origin.x - dx)), y: Math.min(100, Math.max(0, d.origin.y - dy)) });
            }}
            onPointerUp={() => setTimeout(() => (drag.current = null))}
            onPointerCancel={() => (drag.current = null)}
          >
            <img
              src={mediaUrl(image.url)}
              alt={image.alt || name}
              draggable="false"
              className="absolute inset-0 size-full object-contain transition-transform duration-300 ease-soft motion-reduce:transition-none"
              style={{ transform: zoomed ? `scale(${SCALE})` : "none", transformOrigin: `${origin.x}% ${origin.y}%` }}
            />
          </div>
          {many && (
            <div className="flex items-center justify-center gap-3 px-4 py-3">
              <button type="button" className="icon-btn border border-ink/20" onClick={() => step(-1)} aria-label="Previous picture"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
              <button type="button" className="icon-btn border border-ink/20" onClick={() => step(1)} aria-label="Next picture"><ArrowRight size={20} strokeWidth={1.5} aria-hidden="true" /></button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
