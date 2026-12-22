# Ledge: architecture report and plan

Phase 1 of the upgrade brief, written 22 December 2026 after reading the whole project. Nothing in this report has been changed yet, except the sign-in fix noted at the end.

## How the project is built

One repository, three apps, one database. They share all products, orders and customers.

| Part | Folder | Built with | Live address |
|---|---|---|---|
| Shop | `client/` | React 19, Vite, Tailwind 4, Redux Toolkit (RTK Query), React Router 7, Motion, Three.js for the 3D room | `https://ledge-ebon.vercel.app` |
| Admin | `admin/` | React 19, Vite, Tailwind 4, RTK Query | `https://ledge-ebon.vercel.app/admin` |
| API | `server/` | Node, Express 5, Mongoose 9 | `https://ledge-ebon.vercel.app/api` |
| Vercel bridge | `api/index.js`, `vercel.json`, `scripts/vercel-build.mjs` | One function in Mumbai, next to the Atlas cluster | |
| Database | MongoDB Atlas (Mumbai) | 16 collections: users, products, categories, orders, payments, carts, coupons, reviews, returns, stock alerts, inventory history, notifications, sessions, one-time codes, settings, audit log | |

The shop and admin call the API at `/api/v1`. Because all three share one address, sign-in cookies need no special settings.

## What already works

**Shop**
- **Home page:** 3D hero room, the five departments, new arrivals, a "shop the room" section, brand story and facts.
- **Menu:** Shop menu with Furniture, Lighting, Tableware, Storage and Home décor, plus New arrivals, search, account, wishlist and cart. It works on phones too.
- **Catalogue:** search, category, price range, in-stock only, sorting (newest, popular, price both ways, rating), pages, badges, wishlist hearts and quick view.
- **Product page:** picture gallery, price and sale price, specifications, stock, quantity, add to cart, wishlist, compare, reviews from verified buyers, related products, recently viewed, delivery estimate, and an email alert when a sold-out item is back.
- **Wishlist:** saved on the account, with "save for later" and "move to cart".
- **Cart:** side drawer and full page, quantities, coupons, shipping and tax worked out on the server, free-shipping threshold.
- **Checkout:** guests or signed-in customers, saved addresses, cash on delivery. Card payment through Stripe works only once it's set up, and an order is marked paid only when Stripe confirms it.
- **Accounts:** sign up with an emailed code, sign in, Google sign-in (once set up), forgot and reset password, profile, addresses, orders, order tracking, returns, notifications, data download and account deletion.

**Admin**
- **Dashboard:** real figures from the database, a revenue chart compared with the previous period, low stock and recent orders.
- **Products:** create, edit, archive and restore, picture upload to Cloudinary, categories, prices, sale prices, featured, publish or hide, stock adjustments with history.
- **Orders:** search, filter, details, status changes, cancellation, refunds (card refunds only once Stripe is set up), returns, payments list.
- **Customers and staff:** search, profiles, order history, disable and enable. Staff have 6 roles with fine-grained permissions, invitations and required two-step login.
- **Other:** coupons, review moderation, reports with CSV download, store settings (shipping, tax, returns window, cash on delivery, announcement bar), audit log and search everything with Ctrl K.

**Security already in place:** bcrypt passwords, 15-minute access tokens plus refresh cookies that scripts can't read, account lockout, rate limits, checks against cross-site requests and NoSQL injection, image checks by file content, permission checks on every admin request, prices locked into each order, Stripe webhook signature checks, and no secrets in the repository.

**Tests:** 30 unit tests and 20 integration tests (integration tests run on a separate `_test` database).

## What is incomplete or missing

These are the parts of the brief the code does not have yet. I checked each one in the code.

1. **Product options:** there are no colours or sizes. Each product is one item with one price and one stock count.
2. **Choosing a delivery method:** there is one shipping fee. Customers can't pick standard or express delivery.
3. **Rating filter in the catalogue:** sorting by rating exists, but filtering by it doesn't.
4. **Newsletter:** there's no sign-up and no subscriber list in the admin.
5. **Promotional banners and campaigns:** there's only the one-line announcement bar. There are no banner images or timed sales.
6. **Invoices:** customers can print a receipt, but the admin can't produce an invoice.
7. **Picture zoom** on the product page.
8. **SEO:** each page has its own title, but there's no sitemap, no robots.txt, no Open Graph tags (the preview when a link is shared) and no product structured data for Google.
9. **Best-selling products** appear only as a sort option. There's no home page section for them, and none in the admin dashboard.

## What needs improvement

1. **Live site settings:** the two-step login key (`MFA_ENCRYPTION_KEY`) isn't in Vercel's Production settings yet, so the live admin can't be used. Stripe and Google sign-in aren't set up, so the live shop takes cash on delivery only.
2. **Rate limits** are counted per running copy on Vercel, so they're looser than on one server. A shared store such as Redis would fix it, but adds a service.
3. **Shop download size:** one file in the shop's build is larger than Vite recommends, mainly the 3D room. One page (`Info.jsx`) is imported in two ways, so code splitting can't separate it. Both are worth tidying.
4. **Colours:** the brief's palette is close to the current one, but not the same. Background `#F7F6F2` instead of `#F8F7F3`, beige `#E9E5DA` instead of `#EEECE6`, text `#171916` instead of `#171717`, green `#294C3B` instead of `#314B3C`, and a new sage `#84947F`. The clay accent `#B76E50` isn't in the brief.
5. **The integration tests** were last run before the Vercel changes. They should be run again.

## What to keep as it is

The data model, order and stock logic (transactions, price snapshots, stock history), the sign-in and permission system, the API structure, the admin layout, the shop's page structure and the Vercel setup. They work, are tested, and match the brief's security rules.

## What to refactor

Only small things: split the 3D room into its own smaller download, fix the `Info.jsx` double import, and move repeated product-card code into one component where the shop now has near-copies (`products.jsx`, `shelf.jsx`, `ShopTheRoom.jsx`). No rewrite is needed.

## Plan, in priority order

| Phase | Work | Why this order |
|---|---|---|
| 2. Design system | Switch to the brief's colours (the sage colour becomes a secondary accent), check contrast, and tidy shared buttons, cards and form fields. | Every later page uses it. |
| 3. Home and menu | Best sellers section, newsletter sign-up in the footer, promotional banner managed in the admin. | Most visible first. |
| 4. Catalogue and product | Rating filter, picture zoom, product options (colours and sizes with their own stock and price), shown in the shop and edited in the admin. | Options change the data model, so they come before cart and checkout. |
| 5. Wishlist, cart and checkout | Delivery methods (standard and express, set in admin settings) with prices worked out on the server, and options carried through the cart. | Depends on options. |
| 6. Accounts | Review and polish: most of it already exists. | Little missing. |
| 7. Admin | Best sellers on the dashboard, invoice PDF or print page, newsletter subscribers, banners and timed sales, delivery settings. | Admin side of phases 3 to 5. |
| 8. Security, SEO, speed | Sitemap, robots.txt, Open Graph tags, product structured data, smaller downloads, a recheck of the security list. | Needs final pages. |
| 9. Testing | Unit and integration tests for the new parts, a full click-through on desktop, tablet and phone, then a push to Vercel. | Last. |

Things that need you, outside the code:
- Add `MFA_ENCRYPTION_KEY` to Vercel's Production settings.
- If you want card payments: a Stripe account with its secret key and webhook secret.
- If you want Google sign-in: Google client ID and secret.
- For the newsletter: either keep the subscriber list in the store (for you to export) or connect an email service such as Mailchimp. The first needs no new account.

## Already done in this phase

After signing in, shoppers now land on the home page instead of the orders list. If they were sent to sign in from somewhere, such as checkout, the wishlist heart or an account page, they go back there. I tested both cases in a test copy of the store.
