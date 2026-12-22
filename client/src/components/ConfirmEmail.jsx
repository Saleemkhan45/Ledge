import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useDispatch } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { errorMessage, useLoginMutation, useResendVerificationMutation, useVerifyCodeMutation } from "../services/api.js";
import { signedIn } from "../store/authSlice.js";
import { Shell, Submit } from "./account.jsx";

const WAIT = 30; // seconds; the server refuses anything faster
const LENGTH = 6;

/** Tells a waiting page in another tab that the link in the email was opened. */
const channel = () => ("BroadcastChannel" in window ? new BroadcastChannel("email-confirmed") : null);
export function announceConfirmed() {
  const c = channel();
  c?.postMessage("confirmed");
  c?.close();
}

/** Sends another email, and shows how long until you can ask again. */
export function SendAgain({ label, send, children }) {
  const [until, setUntil] = useState(() => Date.now() + WAIT * 1000);
  const [left, setLeft] = useState(WAIT);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [until]);
  const press = async () => {
    setBusy(true);
    setSaid("");
    try {
      setSaid(await send());
      setUntil(Date.now() + WAIT * 1000);
    } catch (error) {
      setSaid(errorMessage(error));
      if (error?.status === 429) setUntil(Date.now() + WAIT * 1000);
    }
    setBusy(false);
  };
  return (
    <div className="mt-6 border-t border-ink/15 pt-4">
      <p role="status" className={said ? "mb-1" : ""}>{said}</p>
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        {left > 0 ? (
          <span className="inline-flex min-h-11 items-center text-ink-soft tabular-nums">{label} in {left} s</span>
        ) : (
          <button type="button" className="link inline-flex min-h-11 items-center" disabled={busy} onClick={press}>{busy ? "Sending" : label}</button>
        )}
        {children}
      </div>
    </div>
  );
}

/** Six boxes that are really one field, so pasting, autofill and screen readers work as usual. */
function CodeField({ value, onChange, error, ref }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-ink-soft">6-digit code</label>
      <div className="relative">
        <input
          ref={ref} id={id} value={value} autoFocus inputMode="numeric" autoComplete="one-time-code" spellCheck={false}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, LENGTH))}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          aria-invalid={error ? "true" : undefined} aria-describedby={error ? `${id}-error` : undefined}
          className="absolute inset-0 z-1 size-full cursor-text text-base opacity-0"
        />
        <div aria-hidden="true" className="grid grid-cols-6 gap-2 sm:gap-2.5">
          {Array.from({ length: LENGTH }, (_, i) => {
            const here = focused && i === Math.min(value.length, LENGTH - 1);
            return (
              <span key={i} className={`flex h-16 items-center justify-center rounded-ui border bg-white font-display text-[1.9rem] leading-none tabular-nums transition-[border-color,box-shadow] duration-200 ${error ? "border-bad" : here ? "border-forest shadow-[inset_0_0_0_1px_var(--color-forest)]" : value[i] ? "border-ink/70" : "border-ink/45"}`}>{value[i]}</span>
            );
          })}
        </div>
      </div>
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-sm font-medium text-bad">{error}</p>}
    </div>
  );
}

/**
 * Asks for the code from the email: after creating an account, and when an unconfirmed account signs in.
 * The password typed a moment ago signs you in once the address is confirmed. It isn't stored anywhere.
 */
export function ConfirmEmail({ email, password, light, onBack }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [verify, { isLoading }] = useVerifyCodeMutation();
  const [resend] = useResendVerificationMutation();
  const [login] = useLoginMutation();
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const [entering, setEntering] = useState(false);
  const field = useRef(null);

  const signIn = async () => {
    if (!password) return false;
    try {
      const session = await login({ email, password }).unwrap();
      toast.success("Your email address is confirmed. Welcome in.");
      navigate(state?.from || "/account", { replace: true });
      dispatch(signedIn(session));
      return true;
    } catch {
      return false;
    }
  };
  const openedElsewhere = useEffectEvent(signIn);
  useEffect(() => {
    const c = channel();
    if (c) c.onmessage = () => openedElsewhere();
    return () => c?.close();
  }, []);

  const check = async (digits) => {
    if (isLoading || entering) return;
    if (digits.length < LENGTH) {
      setProblem("Enter the 6 digits from the email.");
      field.current?.focus();
      return;
    }
    try {
      await verify({ email, code: digits }).unwrap();
    } catch (error) {
      setProblem(errorMessage(error));
      setCode("");
      field.current?.focus();
      return;
    }
    setEntering(true);
    if (!(await signIn())) {
      toast.success("Your email address is confirmed. Sign in to continue.");
      setEntering(false);
      if (onBack) onBack();
      navigate("/login", { replace: true, state });
    }
  };
  const type = (digits) => {
    setProblem("");
    setCode(digits);
    if (digits.length === LENGTH && digits !== code) check(digits);
  };

  return (
    <Shell title={<>Check<br />your inbox</>} light={light}>
      <p className="mb-6 text-lg">Enter the code we've sent to <strong className="font-medium wrap-anywhere">{email}</strong>, or press the button in the email.</p>
      <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); check(code); }}>
        <CodeField ref={field} value={code} onChange={type} error={problem} />
        <Submit busy={isLoading || entering}>Confirm email</Submit>
      </form>
      <SendAgain
        label="Send a new code"
        send={async () => {
          await resend({ email }).unwrap();
          setProblem("");
          setCode("");
          field.current?.focus();
          return "A new code is on its way. Look in your spam folder too.";
        }}
      >
        {onBack && <button type="button" className="link inline-flex min-h-11 items-center" onClick={onBack}>Use another address</button>}
      </SendAgain>
    </Shell>
  );
}
