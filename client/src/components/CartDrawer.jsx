import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { useMoney } from "../hooks/index.js";
import { selectCount } from "../store/cartSlice.js";
import { panelsClosed } from "../store/uiSlice.js";
import { CartLines, FreeDelivery, GoneItems, useCartQuote } from "./cart.jsx";
import { CloseButton, Sheet } from "./Sheet.jsx";
import { Failed, Loading } from "./ui.jsx";

function Contents({ onClose }) {
  const money = useMoney();
  const count = useSelector(selectCount);
  const { items, quote, error, isFetching, refetch } = useCartQuote();
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-4 border-b border-ink/12 py-4 pl-6 pr-4">
        <h2 className="text-[1.75rem]!">Your cart{count > 0 && <span className="ml-2 font-sans text-base tracking-normal text-ink-soft">{count} {count === 1 ? "item" : "items"}</span>}</h2>
        <CloseButton onClose={onClose} label="Close cart" />
      </div>
      {!items.length ? (
        <div className="flex grow flex-col justify-center px-6 pb-16">
          <p className="font-display text-3xl leading-tight">Nothing in here yet.</p>
          <p className="mt-3 text-ink-soft">Things you add will wait here for you.</p>
          <Link to="/products" className="btn btn-primary mt-8 self-start">Shop all</Link>
        </div>
      ) : (
        <>
          <div className="grow overflow-y-auto overscroll-contain px-6 pt-1">
            {error && !quote ? <div className="py-6"><Failed error={error} retry={refetch} /></div> : !quote ? <div className="py-6"><Loading label="Loading your cart" /></div> : (
              <>
                <GoneItems quote={quote} />
                <CartLines items={items} quote={quote} small aria-busy={isFetching} />
              </>
            )}
          </div>
          {quote && (
            <div className="grid gap-5 border-t border-ink/12 bg-sand px-6 pb-6 pt-5">
              <FreeDelivery quote={quote} />
              <p className="flex items-baseline justify-between gap-4"><span>Subtotal</span><span className="font-display text-2xl">{money(quote.subtotal)}</span></p>
              <div className="grid grid-cols-2 gap-2">
                <Link to="/cart" className="btn btn-plain px-3!">View cart</Link>
                <Link to={quote.issues.length ? "/cart" : "/checkout"} className="btn btn-primary px-3!">Check out</Link>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function CartDrawer() {
  const dispatch = useDispatch();
  const open = useSelector((s) => s.ui.panel === "cart");
  const close = () => dispatch(panelsClosed());
  return <Sheet open={open} onClose={close} side="right" aria-label="Your cart"><Contents onClose={close} /></Sheet>;
}
