import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { Drift } from "../components/motion.jsx";
import { Picture } from "../components/pictures.jsx";
import { Button, Field } from "../components/ui.jsx";
import { useForm, useMoney, useStoreName, useTitle, useUser } from "../hooks/index.js";
import { useContactMutation, useSettingsQuery } from "../services/api.js";

const Page = ({ title, children }) => {
  useTitle(title);
  return (
    <div className="wrap grid gap-x-16 gap-y-10 pt-12 lg:grid-cols-[1fr_1.4fr] lg:pt-24">
      <h1 className="self-start lg:sticky lg:top-30">{title}</h1>
      <div className="grid max-w-prose content-start gap-4 text-lg leading-relaxed [&_h2]:mt-7 [&_h2]:text-[1.75rem]!">{children}</div>
    </div>
  );
};

export function About() {
  const name = useStoreName();
  useTitle("About us");
  return (
    <>
      <div className="wrap pb-12 pt-14 lg:pb-20 lg:pt-28">
        <h1 className="max-w-[13ch] text-[clamp(3rem,1.2rem+6vw,6.75rem)]! leading-[0.95]!">Things that earn their place.</h1>
      </div>
      <Drift className="aspect-4/3 lg:aspect-[21/9]"><Picture name="study" /></Drift>
      <div className="wrap grid gap-x-16 gap-y-8 pt-20 text-lg leading-relaxed lg:grid-cols-[1.3fr_1fr] lg:pt-32">
        <p className="max-w-[24ch] font-display text-[clamp(1.8rem,1.3rem+2vw,3rem)] leading-[1.15] tracking-tight">{name} sells furniture and homeware for people who would rather have one good lamp than three.</p>
        <div className="grid max-w-prose content-start gap-5 lg:pt-3">
          <p>Lamps you can read by. Bowls that stack. Baskets that carry weight. We keep the range small, and we add something when it does its job better than what is already there.</p>
          <p className="text-ink-soft">Each product page says what a thing is made of, how big it is and how to look after it, so you know what you're getting before it arrives.</p>
        </div>
      </div>
      <div className="wrap grid items-center gap-x-16 gap-y-12 pt-24 lg:grid-cols-12 lg:pt-36">
        <div className="lg:col-span-7"><Drift className="aspect-5/4"><Picture name="furniture" sizes="(min-width: 64rem) 58vw, 100vw" /></Drift></div>
        <div className="lg:col-span-5">
          <h2>Come and look around.</h2>
          <p className="mt-5 max-w-[42ch] text-lg text-ink-soft">Seven kinds of things, from a lounge chair to a pen cup. If you can't find an answer on the page, write to us.</p>
          <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
            <Link to="/products" className="btn btn-primary">Shop all</Link>
            <Link to="/contact" className="link inline-flex min-h-11 items-center">Ask us a question</Link>
          </div>
        </div>
      </div>
    </>
  );
}

export function Contact() {
  const user = useUser();
  const { data: settings } = useSettingsQuery();
  const [send, { isLoading }] = useContactMutation();
  const form = useForm({ name: user?.name || "", email: user?.email || "", message: "" });
  const submit = async (e) => {
    e.preventDefault();
    try {
      toast.success((await send(form.values).unwrap()).message);
      form.set("message", "");
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <Page title="Contact us">
      <p>
        For an existing order, include the order number so we can help faster.
        {settings?.supportEmail && <> You can also write to <a className="link" href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a>.</>}
      </p>
      <form onSubmit={submit} noValidate className="mt-4 grid gap-5 text-base">
        <Field label="Name" autoComplete="name" {...form.field("name")} />
        <Field label="Email address" type="email" autoComplete="email" {...form.field("email")} />
        <Field label="Message" as="textarea" rows={6} maxLength={2000} {...form.field("message")} />
        <Button type="submit" busy={isLoading} className="justify-self-start">Send message</Button>
      </form>
    </Page>
  );
}

const Draft = () => <p className="bg-tint-ochre p-4 text-sm">Store owner: this is a starting text, not legal advice. Have it checked for the countries you sell to before launch, then remove this note.</p>;

export function Privacy() {
  const name = useStoreName();
  return (
    <Page title="Privacy policy">
      <Draft />
      <h2>What we collect</h2>
      <p>Your name, email address, phone number and delivery address, so that we can deliver your order. If you create an account, we also store your order history, wishlist, reviews and a scrambled form of your password that can't be read back.</p>
      <h2>Payment details</h2>
      <p>Card payments happen on our payment provider's page. {name} never receives your card number.</p>
      <h2>Newsletter</h2>
      <p>If you sign up, we keep your email address and when you confirmed it. You're only added after you press the link in our confirmation email, and you can leave with the link in our welcome email or by writing to us. Deleting your account also removes you from the list.</p>
      <h2>Who sees it</h2>
      <p>Staff who need it to handle your order, the courier, and the services that process payments, send our emails and host this store. We don't sell your data.</p>
      <h2>Cookies and storage</h2>
      <p>We use one cookie to keep you signed in, and one for a few minutes if you sign in with Google. Your cart, the products you looked at last, your comparison and what you saved for later are kept in your browser. We don't use advertising or tracking cookies.</p>
      <h2>How long we keep it</h2>
      <p>Account details stay until you delete your account. Notifications are deleted after 180 days. If you ask us to tell you when a product is back, we delete that request once the email is sent, or after a year. Order records are kept for as long as tax law requires.</p>
      <h2>Your choices</h2>
      <p>You can download your data or delete your account under <Link to="/account/security" className="link">Password and privacy</Link>.</p>
    </Page>
  );
}

export function Terms() {
  const name = useStoreName();
  return (
    <Page title="Terms of sale">
      <Draft />
      <h2>Your order</h2>
      <p>These terms apply to orders placed with {name}. Your order is accepted when we send your confirmation. If we can't supply something, we'll tell you and refund what you paid for it.</p>
      <h2>Prices and payment</h2>
      <p>You pay the price shown at checkout. Later price changes don't affect an order you've already placed.</p>
      <h2>Delivery</h2>
      <p>We send your order to the address you give us. You can follow it from your account or on the <Link to="/track" className="link">order tracking page</Link>.</p>
      <h2>Cancelling and returning</h2>
      <p>You can cancel until we start packing. After delivery, our <Link to="/returns-policy" className="link">returns policy</Link> applies.</p>
      <h2>Discount codes</h2>
      <p>Codes can't be exchanged for cash, and each has its own limits and end date.</p>
    </Page>
  );
}

export function Returns() {
  const money = useMoney();
  const { data: settings } = useSettingsQuery();
  return (
    <Page title="Returns and refunds">
      <p>You can return anything within {settings?.returnWindowDays ?? 30} days of delivery.</p>
      <h2>How to return something</h2>
      <ol className="list-decimal space-y-2 pl-6">
        <li>Open the order in <Link to="/account" className="link">your account</Link> and choose “Request a return”.</li>
        <li>Wait for our answer by email, then send the items back.</li>
        <li>We refund you once they arrive.</li>
      </ol>
      <p>Ordered as a guest? <Link to="/contact" className="link">Contact us</Link> with your order number.</p>
      <h2>What we refund</h2>
      <p>The price you paid for the items, including tax and after any discount. The delivery fee{settings ? ` of ${money(settings.shippingFee)}` : ""} isn't part of a normal return.</p>
      <h2>How you get it</h2>
      <p>Card payments go back to the same card, usually within 5 to 10 days. For cash payments, we'll agree on a way with you.</p>
    </Page>
  );
}

export function NotFound() {
  return (
    <Page title="This page doesn't exist">
      <p>The address may be mistyped, or the product may no longer be sold.</p>
      <p><Link to="/products" className="btn btn-primary">Shop all</Link></p>
    </Page>
  );
}
