import { useState } from "react";
import { Link } from "react-router-dom";
import { useCategoriesQuery } from "../services/api.js";
import { CategoryPicture } from "./pictures.jsx";
import { toneOfCategory } from "./tones.js";

/** On a large screen the names are the design, and the picture beside them follows the one you point at. On a phone you swipe through them. */
export function Departments() {
  const { data = [] } = useCategoriesQuery();
  const [at, setAt] = useState(0);
  const [seen, setSeen] = useState([0]);
  const top = data.filter((c) => !c.parent);
  if (!top.length) return null;
  const point = (i) => {
    setAt(i);
    setSeen((s) => (s.includes(i) ? s : [...s, i]));
  };
  const chosen = top[Math.min(at, top.length - 1)];
  const { paper, dark } = toneOfCategory(chosen.slug);
  return (
    <section aria-labelledby="departments">
      <h2 id="departments" className="sr-only">Departments</h2>
      <div className={`hidden transition-colors duration-700 lg:block ${dark ? "on-dark text-white" : ""}`} style={{ backgroundColor: paper }}>
        <div className="mx-auto grid max-w-[110rem] grid-cols-[1.05fr_1fr]">
          <ul className="flex flex-col justify-center py-16 pl-12 2xl:pl-[max(3rem,calc((100vw-90rem)/2+3rem))]">
            {top.map((c, i) => (
              <li key={c._id}>
                <Link
                  to={`/products?category=${c.slug}`} onPointerEnter={() => point(i)} onFocus={() => point(i)}
                  className={`block py-1 font-display text-[clamp(2.75rem,5.1vw,5.5rem)] leading-[1.08] tracking-[-0.03em] transition-[opacity,translate] duration-500 ease-soft ${c === chosen ? "translate-x-3" : "opacity-75 hover:opacity-100"}`}
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
          <div className="relative min-h-[42rem] overflow-hidden">
            {top.map((c, i) => seen.includes(i) && (
              <div key={c._id} className={`absolute inset-0 transition-opacity duration-700 ${c === chosen ? "z-1" : "opacity-0"}`}><CategoryPicture category={c} sizes="50vw" /></div>
            ))}
            <p key={chosen._id} className="appear absolute bottom-6 left-6 z-2 max-w-[calc(100%-3rem)] bg-ivory px-5 py-3 text-ink">{chosen.description}</p>
          </div>
        </div>
      </div>

      <ul className="no-bar flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pt-16 sm:scroll-px-8 sm:gap-5 sm:px-8 lg:hidden">
        {top.map((c) => {
          const tone = toneOfCategory(c.slug);
          return (
            <li key={c._id} className={`relative w-[74vw] shrink-0 snap-start sm:w-[42vw] ${tone.dark ? "text-white" : ""}`} style={{ backgroundColor: tone.paper }}>
              <div className="aspect-4/5 overflow-hidden"><CategoryPicture category={c} sizes="(min-width: 40rem) 42vw, 74vw" /></div>
              <div className="px-5 pb-6 pt-4">
                <h3 className="text-[2rem]!"><Link to={`/products?category=${c.slug}`} className="after:absolute after:inset-0">{c.name}</Link></h3>
                <p className="mt-1">{c.description}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
