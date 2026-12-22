import { Scale } from "lucide-react";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { compareToggled, MAX_COMPARE } from "../store/shelfSlice.js";

/** Adds a product to the comparison, or takes it out again. `text` shows words next to the icon. */
export function CompareButton({ id, name, text = false, className = "" }) {
  const dispatch = useDispatch();
  const chosen = useSelector((s) => s.shelf.compare);
  const isIn = chosen.includes(id);
  const press = () => {
    if (!isIn && chosen.length >= MAX_COMPARE) return toast(`You can compare ${MAX_COMPARE} products at a time. Take one out first.`);
    dispatch(compareToggled(id));
  };
  return (
    <button type="button" onClick={press} aria-pressed={isIn} aria-label={`Compare ${name}`} title={text ? undefined : isIn ? "Remove from comparison" : "Compare"} className={className}>
      <Scale size={18} strokeWidth={1.75} aria-hidden="true" />
      {text && (isIn ? "In your comparison" : "Compare")}
    </button>
  );
}
