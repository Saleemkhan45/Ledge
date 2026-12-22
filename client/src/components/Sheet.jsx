import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

const LEAVING = 450; // as long as the .sheet transition

// The browser also reports a close that the page asked for itself. Only one made by the visitor (Escape) is passed on,
// because by then another panel may already have taken this one's place.

/** A panel over the page: `right`, `left`, `top` or `center`. Put `data-focus` on the element that should be focused first. */
export function Sheet({ open, onClose, side = "right", className = "", children, ...props }) {
  const ref = useRef(null);
  const [kept, setKept] = useState(open); // the contents stay while the panel slides out
  const wanted = useRef(open);
  wanted.current = open;
  useEffect(() => {
    const dialog = ref.current;
    if (open) {
      setKept(true);
      if (!dialog.open) dialog.showModal(); // traps focus, closes on Escape and restores focus by itself
      dialog.querySelector("[data-focus]")?.focus();
      return undefined;
    }
    if (dialog.open) dialog.close();
    const timer = setTimeout(() => setKept(false), LEAVING);
    return () => clearTimeout(timer);
  }, [open]);
  return (
    <dialog ref={ref} onClose={() => wanted.current && onClose()} onClick={(e) => e.target === ref.current && onClose()} className={`sheet sheet-${side} ${className}`} {...props}>
      {(open || kept) && children}
    </dialog>
  );
}

export const CloseButton = ({ onClose, label = "Close", className = "" }) => (
  <button type="button" className={`icon-btn ${className}`} onClick={onClose} aria-label={label}>
    <X size={22} strokeWidth={1.5} aria-hidden="true" />
  </button>
);

export function Dialog({ open, onClose, title, children }) {
  const id = useId();
  return (
    <Sheet open={open} onClose={onClose} side="center" aria-labelledby={id}>
      <div className="p-6 sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-4">
          <h2 id={id} className="text-3xl!">{title}</h2>
          <CloseButton onClose={onClose} className="-mr-2 -mt-1" />
        </div>
        {children}
      </div>
    </Sheet>
  );
}
