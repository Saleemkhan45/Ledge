import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Loading } from "../components/ui.jsx";
import { useTitle } from "../hooks/index.js";
import { errorMessage, useConfirmNewsletterMutation, useUnsubscribeMutation } from "../services/api.js";

/** The token after # in the email's link. It is taken out of the address bar so it doesn't stay in the history. */
function useLinkToken() {
  const [token] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  return token;
}

const Frame = ({ title, children }) => (
  <div className="wrap max-w-2xl! py-20 lg:py-32">
    <h1>{title}</h1>
    <div className="mt-6 grid justify-items-start gap-6 text-lg">{children}</div>
  </div>
);

const Problem = ({ text }) => (
  <Frame title="This link didn't work">
    <p>{text}</p>
    <Link to="/" className="btn btn-primary">Go to the home page</Link>
  </Frame>
);

export function Confirm() {
  useTitle("Confirm your sign-up");
  const token = useLinkToken();
  const [confirm, { data, error }] = useConfirmNewsletterMutation();
  const sent = useRef(false);
  useEffect(() => {
    if (!token || sent.current) return; // the link works once, and development mode runs effects twice
    sent.current = true;
    confirm({ token });
  }, [token, confirm]);
  if (!token) return <Problem text="Part of the link is missing. Open it again from the email." />;
  if (error) return <Problem text={errorMessage(error)} />;
  if (!data) return <Frame title="Confirming your sign-up"><Loading label="Confirming" rows={1} /></Frame>;
  return (
    <Frame title="You're on the list">
      <p>{data.message}</p>
      <Link to="/products?sort=newest" className="btn btn-primary">See what's new</Link>
    </Frame>
  );
}

/** Asks first: some mail scanners open every link in an email, and that alone mustn't unsubscribe anybody. */
export function Unsubscribe() {
  useTitle("Unsubscribe");
  const token = useLinkToken();
  const [unsubscribe, { data, error, isLoading }] = useUnsubscribeMutation();
  if (!token) return <Problem text="Part of the link is missing. Open it again from the email." />;
  if (error) return <Problem text={errorMessage(error)} />;
  if (data) {
    return (
      <Frame title="You're unsubscribed">
        <p>{data.message} You can sign up again at the bottom of any page.</p>
        <Link to="/" className="btn btn-plain">Go to the home page</Link>
      </Frame>
    );
  }
  return (
    <Frame title="Stop the newsletter?">
      <p>You won't get any more newsletters. Emails about your orders still arrive as usual.</p>
      <Button busy={isLoading} onClick={() => unsubscribe({ token })}>Unsubscribe</Button>
    </Frame>
  );
}
