import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Button, Field, Loading, Page, Panel } from "../components/ui.jsx";
import { useAction, useForm, useStore } from "../hooks.js";
import { errorMessage, mediaUrl, useAuthMutation } from "../services/api.js";
import { signedIn } from "../store.js";

const Shell = ({ title, children }) => {
  const name = useStore()?.storeName;
  useEffect(() => { document.title = title; }, [title]);
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <div className="hidden overflow-hidden bg-[#dbae89] lg:sticky lg:top-0 lg:block lg:h-dvh" aria-hidden="true">
        <img src={mediaUrl("/media/objects/domelamp.webp")} alt="" width="840" height="1050" className="size-full object-cover object-[50%_60%]" />
      </div>
      <div className="flex flex-col px-5 py-6 sm:px-12 lg:py-9">
        <p className="font-display text-[1.7rem] leading-none">{name}<span className="ml-2 font-sans text-sm text-ink-soft">admin</span></p>
        <div className="mx-auto flex w-full max-w-sm grow flex-col justify-center py-10">
          <h1 className="mb-8 text-[clamp(2.4rem,2rem+1.5vw,3.2rem)]!">{title}</h1>
          <div>{children}</div>
        </div>
      </div>
    </main>
  );
};

export function Login() {
  const { user, ready } = useSelector((s) => s.auth);
  const dispatch = useDispatch();
  const location = useLocation();
  const [send, { isLoading }] = useAuthMutation();
  const [step, setStep] = useState({ name: "password" });
  const [problem, setProblem] = useState("");
  const [forgot, setForgot] = useState(false);
  const form = useForm({ email: "", password: "", code: "" });

  if (!ready) return <Shell title="Store admin"><Loading rows={2} /></Shell>;
  if (user) return <Navigate to={location.state?.from || "/"} replace />;

  const attempt = async (url, body, next) => {
    setProblem("");
    try {
      next(await send({ url, body }).unwrap());
    } catch (error) {
      if (error?.data?.code === "MFA_EXPIRED") setStep({ name: "password" });
      if (error?.status === 422) form.fail(error);
      else setProblem(errorMessage(error));
    }
  };
  const { email, password, code } = form.values;
  const onPassword = (e) => {
    e.preventDefault();
    attempt("/admin/login", { email, password }, (result) => (result.step === "done" ? dispatch(signedIn(result)) : setStep({ name: result.step, ...result })));
  };
  const onCode = (e) => {
    e.preventDefault();
    attempt("/admin/verify", { mfaToken: step.mfaToken, code }, (result) => (result.recoveryCodes ? setStep({ name: "recovery", result }) : dispatch(signedIn(result))));
  };
  const alert = problem && <p role="alert" className="rounded-ui bg-tint-bad p-3.5">{problem}</p>;

  if (forgot) {
    return (
      <Shell title="Reset your password">
        <form noValidate className="grid gap-5" onSubmit={(e) => { e.preventDefault(); attempt("/forgot-password", { email }, (r) => { toast.success(r.message); setForgot(false); }); }}>
          {alert}
          <Field label="Email address" type="email" autoComplete="username" {...form.field("email")} />
          <Button type="submit" busy={isLoading}>Send reset link</Button>
          <button type="button" className="link min-h-10 justify-self-start" onClick={() => setForgot(false)}>Back to sign in</button>
        </form>
      </Shell>
    );
  }
  if (step.name === "recovery") {
    return (
      <Shell title="Save your recovery codes">
        <p>If you lose your phone, each of these signs you in once. This is the only time you'll see them.</p>
        <ul className="my-5 grid grid-cols-2 gap-2 rounded-ui bg-sand p-5 text-lg font-semibold">{step.result.recoveryCodes.map((c) => <li key={c}>{c}</li>)}</ul>
        <Button className="w-full" onClick={() => dispatch(signedIn(step.result))}>I've saved them</Button>
      </Shell>
    );
  }
  if (step.name === "setup" || step.name === "code") {
    return (
      <Shell title={step.name === "setup" ? "Set up two-step login" : "Enter your code"}>
        {step.name === "setup" && (
          <div className="mb-5">
            <p>Scan this with an authenticator app, such as Google Authenticator or 1Password. Then enter the code it shows.</p>
            <img src={step.qr} alt="QR code for your authenticator app" width="220" height="220" className="my-4" />
            <p className="text-sm text-ink-soft">Can't scan it? Type this key: <span className="break-all font-semibold text-ink">{step.secret}</span></p>
          </div>
        )}
        <form noValidate onSubmit={onCode} className="grid gap-5">
          {alert}
          <Field label="Code" autoComplete="one-time-code" autoFocus hint={step.name === "code" ? "From your authenticator app, or one of your recovery codes." : undefined} {...form.field("code")} />
          <Button type="submit" busy={isLoading}>Sign in</Button>
        </form>
      </Shell>
    );
  }
  return (
    <Shell title="Welcome back">
      <form noValidate onSubmit={onPassword} className="grid gap-5">
        {alert}
        <Field label="Email address" type="email" autoComplete="username" {...form.field("email")} />
        <Field label="Password" type="password" autoComplete="current-password" {...form.field("password")} />
        <Button type="submit" busy={isLoading}>Sign in</Button>
        <button type="button" className="link min-h-10 justify-self-start" onClick={() => { setProblem(""); setForgot(true); }}>Forgot your password?</button>
      </form>
    </Shell>
  );
}

/** Also where invited staff choose their first password. */
export function ResetPassword() {
  const [token] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  const navigate = useNavigate();
  const [send, { isLoading }] = useAuthMutation();
  const form = useForm({ password: "" });
  if (!token) return <Shell title="This link doesn't work"><p>Open it again from the email, or ask an administrator for a new one.</p></Shell>;
  const submit = async (e) => {
    e.preventDefault();
    try {
      toast.success((await send({ url: "/reset-password", body: { token, ...form.values } }).unwrap()).message);
      navigate("/login", { replace: true });
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <Shell title="Choose a password">
      <form noValidate onSubmit={submit} className="grid gap-5">
        <Field label="New password" type="password" autoComplete="new-password" hint="At least 10 characters. A few random words work well." {...form.field("password")} />
        <Button type="submit" busy={isLoading}>Save password</Button>
      </form>
    </Shell>
  );
}

export function Account() {
  const dispatch = useDispatch();
  const [run, busy] = useAction();
  const form = useForm({ currentPassword: "", newPassword: "" });
  const submit = async (e) => {
    e.preventDefault();
    const result = await run({ url: "/account/password", body: form.values }, "Password changed. Other devices are signed out.", form.fail);
    if (!result) return;
    dispatch(signedIn(result));
    form.setValues({ currentPassword: "", newPassword: "" });
  };
  return (
    <Page title="Your account" intro="Changing your password signs you out on every other device.">
      <Panel title="Change your password" className="max-w-xl">
        <form noValidate onSubmit={submit} className="grid gap-5">
          <Field label="Current password" type="password" autoComplete="current-password" {...form.field("currentPassword")} />
          <Field label="New password" type="password" autoComplete="new-password" hint="At least 10 characters." {...form.field("newPassword")} />
          <Button type="submit" busy={busy} className="justify-self-start">Change password</Button>
        </form>
      </Panel>
    </Page>
  );
}
