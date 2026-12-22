import { AnimatePresence, LazyMotion, MotionConfig, useReducedMotion, useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";

const features = () => import("./motionFeatures.js").then((module) => module.default);

const Moves = ({ children }) => (
  <LazyMotion features={features} strict>
    <MotionConfig reducedMotion="user" transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>{children}</MotionConfig>
  </LazyMotion>
);

/** A list whose items slide to their new places when others are added, removed or sorted. */
export function MovingList({ items, idOf, className = "", itemClassName = "", children, ...props }) {
  return (
    <Moves>
      <ul className={`relative ${className}`} {...props}>
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((item, i) => (
            <m.li key={idOf(item)} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} className={typeof itemClassName === "function" ? itemClassName(i) : itemClassName} style={{ "--i": i % 4 }}>
              {children(item, i)}
            </m.li>
          ))}
        </AnimatePresence>
      </ul>
    </Moves>
  );
}

/** Lets a picture drift a little slower than the page. */
export function Drift({ children, className = "", by = 5 }) {
  const ref = useRef(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], still ? ["0%", "0%"] : [`-${by}%`, `${by}%`]);
  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      <Moves><m.div className="absolute inset-x-0" style={{ y, top: `-${by}%`, bottom: `-${by}%` }}>{children}</m.div></Moves>
    </div>
  );
}

let watcher;
/** Use as a ref together with the class `unveil`: the picture is uncovered when it comes into view. */
export function unveil(node) {
  if (!node || !("IntersectionObserver" in window)) return undefined;
  watcher ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.dataset.seen = "yes";
      watcher.unobserve(target);
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  if (node.dataset.seen !== "yes") {
    node.dataset.seen = "no";
    watcher.observe(node);
  }
  return () => watcher.unobserve(node);
}

/** Lets one picture travel to its place on the next page. Two pictures may not carry the same name, so any earlier one gives it up. */
export function carry(picture) {
  for (const other of document.querySelectorAll("[data-carried]")) {
    other.style.viewTransitionName = "";
    delete other.dataset.carried;
  }
  if (!picture) return;
  for (const arrived of document.querySelectorAll("[data-arrived]")) arrived.style.viewTransitionName = "none";
  picture.dataset.carried = "";
  picture.style.viewTransitionName = "product-picture";
}

export const scrollGently = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
