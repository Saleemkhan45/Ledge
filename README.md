# Ledge: online store and admin area

One API and one database, used by two separate React apps.

| Folder | What it is | Local address |
|---|---|---|
| `server/` | Express API, MongoDB models, payments, email | http://localhost:5000 |
| `client/` | The store customers see | http://localhost:5173 |
| `admin/` | The admin area for staff | http://localhost:5174 |

"Ledge" is a placeholder. Change the store name in the admin area under Settings.

## First start

You need a current Node.js (built and tested on version 26) and a MongoDB database.

1. Install everything, from the project folder:

   ```powershell
   npm run setup
   ```

2. Create a database at [MongoDB Atlas](https://www.mongodb.com/atlas). The free cluster is enough to start.
   - Under **Database Access**, add a database user with a strong password.
   - Under **Network Access**, add your current IP address.
   - Under **Database > Connect > Drivers**, copy the connection string.
3. Put the string in `server/.env` as `MONGO_URI`. Replace the password placeholder and add a database name before the `?`:

   ```
   MONGO_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/ecommerce?retryWrites=true
   ```

   If `server/.env` doesn't exist (for example on a second computer), copy `server/.env.example` and fill in three different random strings for the secrets. This makes one:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

4. The store sells in Pakistani rupees (`STORE_CURRENCY=PKR`). To use another currency, change it **before** adding products, then set the delivery fees under Settings. Prices are stored as whole numbers in the smallest unit (paisa) and are not converted later. The sample prices are in rupees too.
5. Add the sample catalogue (optional) and create your admin account. The password is typed in the terminal and never stored in a file:

   ```powershell
   npm --prefix server run seed
   ```

   ```powershell
   npm --prefix server run create-admin -- you@example.com "Your Name"
   ```

6. Start all three parts:

   ```powershell
   npm run dev
   ```

Until you connect an email service, emails are printed in this terminal. Open the links from there.

New customers confirm their address with a six-digit code or the button in the same email. They can ask for a new email every 30 seconds, up to 8 an hour.

## Optional services

Each one switches on when its keys are in `server/.env`. The admin area shows what is connected under Settings.

| Service | Keys | Notes |
|---|---|---|
| Card payments (Stripe) | `PAYMENT_SECRET_KEY`, `PAYMENT_WEBHOOK_SECRET` | Needs both. See below. |
| Google sign-in | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Redirect address: `{API_URL}/api/v1/auth/google/callback` |
| Image upload (Cloudinary) | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | All three are on the API Keys page at [Cloudinary](https://console.cloudinary.com/). Then run `npm --prefix server run test:images`. Without it, paste `https://` image addresses. |
| Email (Gmail) | `SMTP_USER`, `SMTP_PASSWORD` | Your Gmail address and a Google app password. Then run `npm --prefix server run test:email`. Gmail allows about 500 messages a day. |
| Email (Resend) | `EMAIL_API_KEY`, `EMAIL_FROM` | Instead of Gmail, once you have your own web domain. One of the two is required in production. |

### Stripe

Stripe doesn't accept businesses from every country, so [check yours](https://stripe.com/global) first. Cash on delivery works without it.

Add a webhook to `{API_URL}/api/v1/payments/webhook` with these events:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`
- `charge.refunded`

To test locally, use the Stripe CLI and copy the signing secret it prints into `PAYMENT_WEBHOOK_SECRET`:

```powershell
stripe listen --forward-to localhost:5000/api/v1/payments/webhook
```

An order is marked paid only by a signed message from Stripe, never by the browser. Card numbers never reach this server.

## Staff roles

| Role | Can do |
|---|---|
| Super admin | Everything, including staff, settings and the audit log |
| Manager | Everything except those three |
| Inventory staff | Products, categories and stock |
| Order staff | Orders, and viewing products |
| Support staff | Viewing orders, returns, customers and reviews |

A super admin can give single extra permissions. The API checks permissions on every request; the admin app only hides what won't work. The full list is in `server/src/config/permissions.js`.

## The design

The home page opens in a room that follows the visitor's own time of day: morning, afternoon or evening with the lamps on. Every department has its own colour of paper behind its products, and that colour carries through the home page, the shop and the product page. The rest is quiet: warm ivory, forest green and rooms made only of things that are for sale. Colours, type and shared styles are in `client/src/index.css` and `admin/src/index.css`.

| Part of the store | Where |
|---|---|
| Menu, search, cart panel, quick view | `client/src/components/` (`Header`, `SearchPanel`, `CartDrawer`, `QuickView`) |
| Which panel is open | `client/src/store/uiSlice.js` |
| Movement | `client/src/components/motion.jsx`. It is off for people who ask their device for less motion. |
| The room at the top of the home page and its three times of day | `client/src/components/Hero.jsx` |

**Pictures.** The sample products and rooms are pictures made from the 3D models in `client/src/three/`. Product pictures are in `server/public/media/objects/` (an earlier set is in `server/public/media/products/`; old orders still show it) and rooms in `client/public/images/`. Replace a product's pictures in the admin area; the second one appears when a mouse is over the product. To replace a room, save your photo under the same name and size, with a 720 pixel wide copy named `<name>-720.webp`. A category you add yourself shows its best-selling product until you add a room for it in `client/src/components/pictures.jsx`.

**View in 3D.** Every sample product can be turned round on its page. The 3D code is loaded only when someone presses the button. Products with your own photographs don't show it.

**Labels.** "New", "Bestseller", "Limited", "Sold out" and "% off" come from a product's real age, sales, stock and price. They can't be set by hand.

`client/studio/` is the page that made the pictures. The store doesn't include it.

If you added the sample catalogue before it had these pictures, run both commands. The first adds what is missing. The second changes only sample values you haven't edited.

```powershell
npm --prefix server run seed
```

```powershell
npm --prefix server run seed:refresh
```

## Tests

Unit and HTTP tests run without a database:

```powershell
npm test
```

The integration tests cover orders, stock, refunds, returns and access rules against a real database. **They empty that database first.** Set `MONGO_TEST_URI` to a separate database whose name ends in `_test`, then run:

```powershell
npm --prefix server run test:integration
```

Without `MONGO_TEST_URI` they are skipped.

## How the important parts work

- **Prices and stock.** The server works out every total again at checkout. If a price changed, the customer is asked to look again. Orders keep their own copy of names and prices.
- **Overselling.** Stock is taken in the same database transaction that creates the order. This is why MongoDB must be a replica set; Atlas always is.
- **Double clicks.** Each checkout and refund has a unique key, so a repeated request can't charge or refund twice.
- **Unpaid card orders** are cancelled after about 30 minutes and their stock goes back.
- **Sign-in.** Access tokens last 15 minutes and stay in memory. The longer-lived token is in a cookie that scripts can't read and is replaced on every use. Five wrong passwords lock the account for 15 minutes.

## Going live

1. Build the two apps with the API's public address. Set `VITE_API_URL` in `client/.env` and `admin/.env`, then:

   ```powershell
   npm run build
   ```

   Host `client/dist` and `admin/dist` as two static sites. Both need a rule that sends unknown paths to `index.html`.
2. Run `server/` with `npm start` and these values:
   - `NODE_ENV=production`
   - `CLIENT_URL`, `ADMIN_URL` and `API_URL`, all with `https://`
   - `ADMIN_MFA_REQUIRED=true`. Staff set up two-step login the next time they sign in.
   - `TRUST_PROXY=1` if the host puts one proxy in front, which most do
   - new secrets, not the ones from your computer

   In production mode the server refuses to start, and lists what is wrong, if an address isn't `https://`, two-step login is off, or email isn't connected.
3. Use addresses on one domain, such as `shop.example.com`, `admin.example.com` and `api.example.com`. If you can't, set `COOKIE_SAMESITE=none`; some browsers will still block sign-in.
4. In Atlas, allow only the server's IP address, and turn on backups. Free clusters don't have them.
5. Watch `GET /api/v1/health` with an uptime monitor.
6. Before you run more than one copy of the server, move the rate limits to a shared store such as Redis. They are kept in memory now.
7. Have the privacy policy, terms and returns policy checked. The texts included are drafts.

### On Vercel

`vercel.json` puts everything on one address: the shop at `/`, the admin at `/admin`, the API at `/api` (one function, `api/index.js`, in Mumbai near the Atlas cluster) and the pictures at `/media`. Because it is one address, sign-in cookies work without extra settings, and `CLIENT_URL`, `ADMIN_URL`, `API_URL` and `TRUST_PROXY` are filled in from the project's address.

1. In Vercel, import the GitHub repository and keep the settings it reads from `vercel.json`.
2. Under Environment Variables add the values from `server/.env` except `PORT`, `MONGO_TEST_URI`, the three addresses and `NODE_ENV`. Vercel counts its live site as production by itself. Keep `MFA_ENCRYPTION_KEY` the same as on your computer: it unlocks the two-step login of accounts that already exist.
3. In Atlas, under Network Access, allow `0.0.0.0/0`. Vercel's servers don't have fixed IP addresses.

Every push to `main` puts a new version online. Things that work differently from a long-running server:

- A request may carry at most 4.5 MB, so the admin uploads one picture at a time and makes big photos smaller first.
- The five-minute chores (stale card payments, stock alerts that failed) run along with visitors instead of on a timer.
- Rate limits are counted per running copy, so they are looser.

Never commit `.env` files. `.gitignore` already excludes them.
