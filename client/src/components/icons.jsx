// The store's own icons: fine lines with a touch of brass. Drawn for a square of 64 units.
// With the class `drawn`, the lines draw themselves (see index.css); `pathLength` makes them all take equally long.
const BRASS = "#dcb872";
const line = { pathLength: 1 };

const Icon = ({ size = 96, weight = 1.15, className = "", children }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>{children}</svg>
);

/** A delivery van with the shop's initial on its side. */
export const DeliveryIcon = (props) => (
  <Icon {...props}>
    <g stroke="none" fill={BRASS} className="tint">
      <circle cx="21" cy="28.5" r="7" />
      <path d="M41 28h5.6c.9 0 1.6.4 2.1 1.1l3.8 6.4H41z" opacity="0.55" />
      <path d="M6 41h30v3H6z" />
    </g>
    <path {...line} d="M11 47H6V19a3 3 0 0 1 3-3h27v31H23" />
    <path {...line} d="M36 23h11.4c1.8 0 3.4.9 4.4 2.4L58 35.6V47h-5.5M40.5 47H36" />
    <path {...line} d="M41 28h5.6c.9 0 1.6.4 2.1 1.1l3.8 6.4H41z" />
    <path {...line} d="M6 41h30" />
    <circle {...line} cx="21" cy="28.5" r="7" />
    <path {...line} d="M19.2 25h2.6M20.5 25v7h4v-1.8M19.2 32h1.3" />
    <circle {...line} cx="17" cy="47" r="5.5" /><circle {...line} cx="17" cy="47" r="1.6" />
    <circle {...line} cx="46.5" cy="47" r="5.5" /><circle {...line} cx="46.5" cy="47" r="1.6" />
  </Icon>
);

/** A tied parcel on its way back. */
export const ReturnIcon = (props) => (
  <Icon {...props}>
    <g stroke="none" fill={BRASS} className="tint">
      <path d="M29 29h6v27h-6z" />
      <path d="M32 29c-2-5-8-6-8.5-3 0 2.5 5 3 8.5 3zM32 29c2-5 8-6 8.5-3 0 2.5-5 3-8.5 3z" opacity="0.55" />
    </g>
    <path {...line} d="M15 36v18a2 2 0 0 0 2 2h30a2 2 0 0 0 2-2V36" />
    <path {...line} d="M12.5 29h39v7h-39z" />
    <path {...line} d="M29 29v27M35 29v27" />
    <path {...line} d="M32 29c-2-5-8-6-8.5-3 0 2.5 5 3 8.5 3zM32 29c2-5 8-6 8.5-3 0 2.5-5 3-8.5 3z" />
    <path {...line} d="M55 21C50.5 12.5 42 7 32 7 22.5 7 14.5 11.8 10 19.5" />
    <path {...line} d="M9 10.5v9.5h9.5" />
  </Icon>
);

/** Banknotes and coins, or a card once card payments are switched on. */
export const PaymentIcon = ({ card = false, ...props }) => (
  <Icon {...props}>
    <g stroke="none" fill={BRASS} className="tint">
      {card ? <path d="M5 23h46v6H5z" /> : <circle cx="28" cy="30" r="6" />}
      <path d="M39 45.5c0-1.9 4-3.5 9-3.5s9 1.6 9 3.5V54c0 1.9-4 3.5-9 3.5S39 55.9 39 54z" opacity="0.75" />
    </g>
    {card ? (
      <>
        <path {...line} d="M35 45H8a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3h40a3 3 0 0 1 3 3v20" />
        <path {...line} d="M5 23h46M5 29h46M11 37h10" />
      </>
    ) : (
      <>
        <path {...line} d="M35 43H7a2 2 0 0 1-2-2V19a2 2 0 0 1 2-2h42a2 2 0 0 1 2 2v19" />
        <path {...line} d="M10 17v-3a2 2 0 0 1 2-2h42a2 2 0 0 1 2 2v20" />
        <circle {...line} cx="28" cy="30" r="6" />
        <path {...line} d="M10 27a5 5 0 0 0 5-5M10 33a5 5 0 0 1 5 5M46 27a5 5 0 0 1-5-5" />
      </>
    )}
    <ellipse {...line} cx="48" cy="45.5" rx="9" ry="3.5" />
    <path {...line} d="M39 45.5V54c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5v-8.5" />
    <path {...line} d="M39 49.7c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5" />
  </Icon>
);
