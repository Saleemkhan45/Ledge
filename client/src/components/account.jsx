import { Check, Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "./ui.jsx";

// The same room as on the home page. You come back to it in the evening, and start in it in the morning.
const LIGHT = {
  morning: { file: "tallMorning", wall: "#d5cbbc" },
  evening: { file: "tallEvening", wall: "#4c4138", dark: true },
};

/** The two ways in. Pressing the other one changes the light in the room. */
function Ways() {
  const { pathname, state } = useLocation();
  return (
    <nav aria-label="Sign in or create an account" className="mb-7 grid grid-cols-[2fr_3fr] border-b sm:grid-cols-2 border-ink/20">
      {[["/login", "Sign in"], ["/register", "Create an account"]].map(([to, label]) => {
        const here = pathname === to;
        return (
          <Link key={to} to={to} state={state} replace viewTransition aria-current={here ? "page" : undefined} className={`relative flex min-h-13 items-center justify-center whitespace-nowrap font-display text-[1.35rem] transition-colors duration-200 ${here ? "" : "text-ink-soft hover:text-ink"}`}>
            {label}
            {here && <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-0.5 bg-ink [view-transition-name:chosen-way]" />}
          </Link>
        );
      })}
    </nav>
  );
}

/** A form beside the room. On a phone the room is a strip above it. */
export function Shell({ title, light = "evening", ways = false, children }) {
  const { file, wall, dark } = LIGHT[light];
  return (
    <div className="-mb-28 grid lg:min-h-[max(33rem,calc(100svh-4.5rem))] lg:grid-cols-[1.35fr_1fr]">
      <div className={`relative isolate overflow-hidden ${dark ? "on-dark text-white" : ""}`} style={{ backgroundColor: wall }}>
        <h1 className="relative z-1 max-w-[14ch] px-5 pb-36 pt-7 text-[clamp(2.6rem,1.4rem+3.6vw,5.75rem)]! leading-[0.98]! sm:px-8 sm:pb-56 sm:pt-10 lg:max-w-none lg:px-12 lg:pb-0 lg:pt-10 lg:text-[clamp(3rem,0.9rem+3.3vw,5.75rem)]! 2xl:pl-[max(3rem,calc((100vw-90rem)/2+3rem))]"><span className="block max-w-[14ch]">{title}</span></h1>
        <img src={`/images/${file}.webp`} srcSet={`/images/${file}-720.webp 720w, /images/${file}.webp 1200w`} sizes="(min-width: 64rem) 60vw, 100vw" alt="" fetchPriority="high" className="absolute inset-0 size-full object-cover object-bottom max-lg:top-auto max-lg:h-40 max-lg:mask-[linear-gradient(transparent,black_45%)] sm:max-lg:h-72 lg:object-[25%_100%]" />
      </div>
      <div className="flex flex-col justify-center px-5 py-9 sm:px-8 sm:py-14 lg:px-12 lg:py-8">
        <div className="mx-auto w-full max-w-[27rem]">
          {ways && <Ways />}
          {children}
        </div>
      </div>
    </div>
  );
}

/** A field with its label inside. Passwords can be shown while you type them. */
export function Inset({ label, error, hint, type = "text", ...props }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const secret = type === "password";
  const Eyes = shown ? EyeOff : Eye;
  return (
    <div>
      <div className="inset-field">
        <label htmlFor={id}>{label}</label>
        <input id={id} type={secret && shown ? "text" : type} aria-invalid={error ? "true" : undefined} aria-describedby={[error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined} {...(secret && { className: "pr-14", spellCheck: false, autoCapitalize: "none" })} {...props} />
        {secret && (
          <button type="button" className="icon-btn absolute! right-2 top-2 text-ink-soft" aria-pressed={shown} aria-label="Show password" title={shown ? "Hide password" : "Show password"} onClick={() => setShown(!shown)}><Eyes size={19} strokeWidth={1.5} aria-hidden="true" /></button>
        )}
      </div>
      {error && <p id={`${id}-error`} className="mt-2 text-sm font-medium text-bad">{error}</p>}
      {hint && <div id={`${id}-hint`} className="mt-2 text-sm text-ink-soft">{hint}</div>}
    </div>
  );
}

/** Says how long a new password has to be, and ticks it off as soon as it is. */
export const LongEnough = ({ password, children }) => {
  const done = password.length >= 10;
  return (
    <p className={`flex items-start gap-2 transition-colors duration-300 ${done ? "text-forest" : ""}`}>
      <span aria-hidden="true" className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ${done ? "border-forest bg-forest text-white" : "border-ink/40 text-transparent"}`}><Check size={11} strokeWidth={3} /></span>
      <span>At least 10 characters. {children}</span>
    </p>
  );
};

export const Submit = (props) => <Button type="submit" className="mt-1 min-h-14! w-full text-base!" {...props} />;
