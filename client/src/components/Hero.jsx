import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import { nightFell } from "../store/uiSlice.js";

// One room, photographed three times on the same day. `wall` continues the picture behind the words on a phone.
const DAY = [
  { name: "Morning", file: "Morning", wall: "#d5cbbc", alt: "in morning light" },
  { name: "Afternoon", file: "Afternoon", wall: "#cabaa4", alt: "in low afternoon sun" },
  { name: "Evening", file: "Evening", wall: "#4c4138", alt: "after dark, with both lamps on" },
];
const NIGHT = 2;
const ROOM = "Living room with a rust sofa, an oak lounge chair, a stone coffee table and two lamps, ";

/** The light a visitor would have at home right now. */
const lightNow = (hour = new Date().getHours()) => (hour >= 5 && hour < 12 ? 0 : hour >= 12 && hour < 18 ? 1 : NIGHT);

function Light({ time, shown, onLoad }) {
  const { file, alt } = DAY[time];
  const set = (kind, width) => `/images/${kind}${file}-720.webp 720w, /images/${kind}${file}.webp ${width}w`;
  return (
    <picture className={`absolute inset-0 transition-opacity duration-1200 ease-in-out ${shown ? "" : "opacity-0"}`}>
      <source media="(min-width: 64rem)" srcSet={set("hero", 1600)} sizes="(min-aspect-ratio: 16/9) 100vw, 130vw" />
      <img src={`/images/tall${file}.webp`} srcSet={set("tall", 1000)} sizes="100vw" alt={shown ? ROOM + alt : ""} fetchPriority={shown ? "high" : "low"} onLoad={onLoad} className="size-full object-cover object-bottom lg:object-[72%_100%] xl:object-bottom" />
    </picture>
  );
}

/** The sun's way across the sky. Choose a time by its name, or by pressing on the arc. */
function Dial({ time, onChoose, onNear, night }) {
  const arc = useRef(null);
  const press = (e) => {
    const box = arc.current.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    onChoose(x < 0.36 ? 0 : x < 0.64 ? 1 : 2);
  };
  return (
    <fieldset onPointerEnter={onNear} onFocus={onNear} className="w-54 select-none">
      <legend className="sr-only">Light in the room</legend>
      <div
        ref={arc} aria-hidden="true" className="relative mx-auto h-22 w-44 cursor-pointer touch-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press(e); }}
        onPointerMove={(e) => e.buttons && press(e)}
      >
        <svg viewBox="0 0 176 88" className="absolute inset-0 size-full overflow-visible" fill="none" stroke="currentColor">
          <path d="M14 86a74 74 0 0 1 148 0" strokeOpacity="0.45" strokeDasharray="1.5 5" strokeLinecap="round" strokeWidth="1.5" />
          <path d="M0 86h176" strokeOpacity="0.45" />
        </svg>
        <div className="absolute bottom-0.5 left-1/2 h-18.5 w-0 origin-bottom transition-transform duration-1200 ease-soft" style={{ transform: `rotate(${(time - 1) * 58}deg)` }}>
          <span className={`absolute -left-3.5 -top-3.5 size-7 rounded-full transition-colors duration-1000 ${night ? "bg-[#f6efe0] shadow-[0_0_28px_6px_rgb(246_239_224/0.35)]" : time ? "bg-[#cf6f3f] shadow-[0_0_28px_8px_rgb(207_111_63/0.4)]" : "bg-[#e0a63c] shadow-[0_0_28px_8px_rgb(224_166_60/0.4)]"}`} />
        </div>
      </div>
      <div className="mt-1 grid grid-cols-3 text-center text-[0.9rem]">
        {DAY.map(({ name }, i) => (
          <label key={name} className="group/time relative flex min-h-11 cursor-pointer items-center justify-center rounded-ui has-focus-visible:outline-2 has-focus-visible:outline-current">
            <input type="radio" name="light" className="sr-only" checked={i === time} onChange={() => onChoose(i)} />
            <span className={`border-b transition-colors duration-300 ${i === time ? "border-current font-medium" : "border-transparent group-hover/time:border-current/50"}`}>{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The room at the top of the home page. It opens in the light of the visitor's own time of day. */
export function Hero() {
  const dispatch = useDispatch();
  const [time, setTime] = useState(() => lightNow());
  const [loaded, setLoaded] = useState([]);
  const [all, setAll] = useState(false); // the other two pictures wait until the first is there
  const [shown, setShown] = useState(time);
  const arrived = (i) => () => setLoaded((l) => (l.includes(i) ? l : [...l, i]));

  useEffect(() => {
    if (!loaded.length) return undefined;
    const timer = setTimeout(() => setAll(true), 1800);
    return () => clearTimeout(timer);
  }, [loaded.length]);
  useEffect(() => {
    if (loaded.includes(time)) setShown(time);
  }, [time, loaded]);

  const night = shown === NIGHT;
  useEffect(() => {
    dispatch(nightFell(night));
    return () => dispatch(nightFell(false));
  }, [night, dispatch]);

  return (
    <section className={`relative transition-colors duration-1200 lg:h-[max(44rem,min(56.25vw,66rem))] ${night ? "on-dark text-white" : ""}`} style={{ backgroundColor: DAY[shown].wall }}>
      <div className="wrap pointer-events-none relative z-10 pb-10 pt-26 *:pointer-events-auto lg:pt-[max(5.75rem,6.6vw)]">
        <h1 className="text-[clamp(3rem,1.1rem+6vw,7rem)]! lg:text-[clamp(4rem,0.6rem+5.6vw,7rem)]! leading-[0.95]! tracking-[-0.035em]!" aria-label="Good things. Made for living.">
          <span aria-hidden="true" className="rise-line"><span>Good things.</span></span>
          <span aria-hidden="true" className="rise-line"><span style={{ "--i": 1 }}>Made for living.</span></span>
        </h1>
        <div className="appear" style={{ "--i": 6 }}>
          <p className="mt-5 max-w-[34rem] text-lg leading-relaxed lg:mt-4 lg:max-w-[30rem] xl:max-w-[34rem] 2xl:max-w-none">Thoughtfully chosen objects and timeless pieces that make everyday living feel extraordinary.</p>
          <div className="mt-7 flex flex-wrap items-center gap-x-8 gap-y-3 lg:mt-4">
            <Link to="/products" className={`btn max-sm:w-full ${night ? "btn-light" : "btn-primary"}`}>Explore the collection</Link>
            <Link to="/about" className="link inline-flex min-h-11 items-center transition-none!">Discover our story</Link>
          </div>
        </div>
      </div>
      <div className="relative aspect-10/9 overflow-hidden sm:aspect-4/3 lg:absolute lg:inset-0 lg:aspect-auto">
        <div className="settle absolute inset-0">
          {/* Later pictures lie on top of earlier ones, so a change is one picture fading over another. */}
          {DAY.map(({ name }, i) => (all || i === time || loaded.includes(i)) && <Light key={name} time={i} shown={i === shown || (i < shown && loaded.includes(i))} onLoad={arrived(i)} />)}
        </div>
      </div>
      <div className="appear absolute left-4 z-10 max-lg:bottom-[calc(min(90vw,100%)-9.5rem)] sm:left-8 sm:max-lg:bottom-[calc(75vw-10rem)] lg:left-auto lg:right-12 lg:top-19 xl:top-24 2xl:right-[calc((100vw-90rem)/2+3rem)]" style={{ "--i": 9 }}>
        <Dial time={time} onChoose={setTime} onNear={() => setAll(true)} night={night} />
      </div>
    </section>
  );
}
