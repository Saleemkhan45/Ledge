import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Inset, LongEnough, Shell, Submit } from "../components/account.jsx";
import { announceConfirmed, ConfirmEmail, SendAgain } from "../components/ConfirmEmail.jsx";
import { Loading } from "../components/ui.jsx";
import { useForm, useTitle } from "../hooks/index.js";
import {
  API_ORIGIN, errorMessage, useForgotPasswordMutation, useLoginMutation, useRegisterMutation,
  useResendVerificationMutation, useResetPasswordMutation, useSettingsQuery, useVerifyEmailMutation,
} from "../services/api.js";
import { signedIn } from "../store/authSlice.js";

/** Tokens arrive after the # so they never reach a server log. They're removed from the address bar at once. */
function useHashToken() {
  const [token] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  return token;
}

function GoogleButton() {
  const { data } = useSettingsQuery();
  if (!data?.googleEnabled) return null;
  return (
    <>
      <a href={`${API_ORIGIN}/api/v1/auth/google`} className="btn btn-plain w-full">Continue with Google</a>
      <p className="my-5 flex items-center gap-4 text-ink-soft before:h-px before:grow before:bg-ink/15 after:h-px after:grow after:bg-ink/15">or use your email address</p>
    </>
  );
}

const GOOGLE_PROBLEM = {
  cancelled: "Google sign-in was cancelled.",
  failed: "Google sign-in didn't work. Try again, or use your email address.",
  unavailable: "That Google account can't be used here. Sign in with your email address.",
};

export function Login() {
  useTitle("Sign in");
  const { user, ready } = useSelector((s) => s.auth);
  const dispatch = useDispatch();
  const location = useLocation();
  const [params] = useSearchParams();
  const [login, { isLoading }] = useLoginMutation();
  const [resend, { isLoading: isSending }] = useResendVerificationMutation();
  const [problem, setProblem] = useState(GOOGLE_PROBLEM[params.get("google")] || "");
  const [unverified, setUnverified] = useState(false);
  const form = useForm({ email: "", password: "" });

  if (!ready) return <Shell title="Welcome back" ways><Loading label="Checking your session" /></Shell>;
  // After signing in: back to where the visitor was sent from (checkout, a saved item), otherwise the home page.
  if (user) return <Navigate to={location.state?.from || "/"} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setProblem("");
    setUnverified(false);
    try {
      dispatch(signedIn(await login(form.values).unwrap()));
    } catch (error) {
      if (error?.status === 422) return form.fail(error);
      if (error?.data?.code !== "UNVERIFIED") return setProblem(errorMessage(error));
      try {
        await resend({ email: form.values.email }).unwrap();
      } catch (failed) {
        if (failed?.status !== 429) return setProblem(errorMessage(failed)); // 429: the last email is still on its way
      }
      setUnverified(true);
    }
  };
  if (unverified) return <ConfirmEmail {...form.values} onBack={() => setUnverified(false)} />;

  return (
    <Shell title="Welcome back" ways>
      <GoogleButton />
      <form onSubmit={submit} noValidate className="grid gap-3.5">
        {problem && (
          <div role="alert" className="border border-bad/40 bg-white p-4">{problem}</div>
        )}
        <Inset label="Email address" type="email" autoComplete="username" {...form.field("email")} />
        <Inset label="Password" type="password" autoComplete="current-password" {...form.field("password")} />
        <Submit busy={isLoading || isSending}>Sign in</Submit>
      </form>
      <p className="mt-5 flex flex-wrap justify-between gap-x-6">
        <Link to="/forgot-password" className="link inline-flex min-h-11 items-center">Forgot your password?</Link>
        <Link to="/track" className="link inline-flex min-h-11 items-center">Track an order as a guest</Link>
      </p>
    </Shell>
  );
}

export function Register() {
  useTitle("Create an account");
  const [register, { isLoading, data, reset }] = useRegisterMutation();
  const form = useForm({ name: "", email: "", password: "" });
  const submit = async (e) => {
    e.preventDefault();
    try {
      await register(form.values).unwrap();
    } catch (error) {
      form.fail(error);
    }
  };
  if (data) return <ConfirmEmail email={form.values.email.trim()} password={form.values.password} light="morning" onBack={reset} />;
  return (
    <Shell title="Make yourself at home" light="morning" ways>
      <p className="mb-5 text-ink-soft">Follow orders, save addresses and keep a wishlist.</p>
      <GoogleButton />
      <form onSubmit={submit} noValidate className="grid gap-3.5">
        <Inset label="Name" autoComplete="name" {...form.field("name")} />
        <Inset label="Email address" type="email" autoComplete="email" {...form.field("email")} />
        <Inset label="Password" type="password" autoComplete="new-password" hint={<LongEnough password={form.values.password}>A few random words work well.</LongEnough>} {...form.field("password")} />
        <Submit busy={isLoading}>Create account</Submit>
      </form>
      <p className="mt-4 text-sm text-ink-soft">We use your details as described in our <Link to="/privacy" className="link">privacy policy</Link>.</p>
    </Shell>
  );
}

/** For a link that has expired or was cut off: ask for a new email right here. */
function NewEmail({ problem }) {
  const [resend, { isLoading, data }] = useResendVerificationMutation();
  const form = useForm({ email: "" });
  if (data) return <ConfirmEmail email={form.values.email.trim()} />;
  const submit = async (e) => {
    e.preventDefault();
    try {
      await resend(form.values).unwrap();
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <Shell title="This link doesn't work">
      <p className="mb-6 text-lg">{problem} Enter your email address and we'll send you a new one.</p>
      <form onSubmit={submit} noValidate className="grid gap-3.5">
        <Inset label="Email address" type="email" autoComplete="email" {...form.field("email")} />
        <Submit busy={isLoading}>Send a new email</Submit>
      </form>
      <p className="mt-4"><Link to="/login" className="link inline-flex min-h-11 items-center">Back to sign in</Link></p>
    </Shell>
  );
}

export function VerifyEmail() {
  useTitle("Confirm your email");
  const token = useHashToken();
  const [verify, { data, error }] = useVerifyEmailMutation();
  const sent = useRef(false);
  useEffect(() => {
    if (!token || sent.current) return; // the token works once, and development mode runs effects twice
    sent.current = true;
    verify({ token }).unwrap().then(announceConfirmed, () => {});
  }, [token, verify]);
  if (data) return <Shell title="Your email is confirmed" light="morning"><p className="mb-6 text-lg">Thank you. Your account is ready to use.</p><Link to="/login" className="btn btn-primary min-h-14! w-full">Sign in</Link></Shell>;
  if (error || !token) return <NewEmail problem={error ? errorMessage(error) : "Part of the link is missing."} />;
  return <Shell title="Confirming your email"><Loading label="Confirming" rows={1} /></Shell>;
}

export function ForgotPassword() {
  useTitle("Forgot your password");
  const [send, { isLoading, data }] = useForgotPasswordMutation();
  const form = useForm({ email: "" });
  if (data) {
    return (
      <Shell title={<>Check<br />your inbox</>}>
        <p className="text-lg">{data.message} It works for one hour.</p>
        <SendAgain label="Send a new link" send={async () => { await send(form.values).unwrap(); return "A new link is on its way. Only the newest one works."; }}>
          <Link to="/login" className="link inline-flex min-h-11 items-center">Back to sign in</Link>
        </SendAgain>
      </Shell>
    );
  }
  const submit = async (e) => {
    e.preventDefault();
    try {
      await send(form.values).unwrap();
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <Shell title="Forgot your password?">
      <form onSubmit={submit} noValidate className="grid gap-3.5">
        <Inset label="Email address" type="email" autoComplete="email" hint="We'll send you a link to choose a new password." {...form.field("email")} />
        <Submit busy={isLoading}>Send reset link</Submit>
      </form>
      <p className="mt-4"><Link to="/login" className="link inline-flex min-h-11 items-center">Back to sign in</Link></p>
    </Shell>
  );
}

export function ResetPassword() {
  useTitle("Choose a new password");
  const token = useHashToken();
  const navigate = useNavigate();
  const [reset, { isLoading }] = useResetPasswordMutation();
  const form = useForm({ password: "" });
  if (!token) return <Shell title="This link doesn't work"><p>Open it again from the email, or <Link to="/forgot-password" className="link">request a new one</Link>.</p></Shell>;
  const submit = async (e) => {
    e.preventDefault();
    try {
      toast.success((await reset({ token, ...form.values }).unwrap()).message);
      navigate("/login", { replace: true });
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <Shell title="Choose a new password">
      <form onSubmit={submit} noValidate className="grid gap-3.5">
        <Inset label="New password" type="password" autoComplete="new-password" hint={<LongEnough password={form.values.password}>Saving it signs you out on every device.</LongEnough>} {...form.field("password")} />
        <Submit busy={isLoading}>Save password</Submit>
      </form>
    </Shell>
  );
}
