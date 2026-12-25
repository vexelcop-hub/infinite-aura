# INFINITE AURA® — Deployment Guide

**Status: frontend is deployment-ready. The ecommerce business is not live yet** — payments,
order verification, email and server-side catalogue require backend configuration (see
[Backend dependencies](#backend-dependencies)).

Nothing in this document has been executed against a live domain. No DNS records, secrets or
third-party accounts were touched.

---

## 1. Hosting recommendation

| Option | Config file | Verdict |
| --- | --- | --- |
| **Vercel** | `vercel.json` | **Recommended.** Zero-config Vite detection, atomic deploys with instant rollback, per-route headers, preview deployments per PR. |
| Netlify | `netlify.toml` | Fully supported. Same SPA fallback and headers. |
| Cloudflare Pages | `public/_redirects` | Fully supported. Set build command `npm run build`, output `dist`. |
| GitHub Pages | — | Not recommended: needs a `base` path change and has no rewrite rules (deep links 404). |

All three supported hosts serve the app as static files; there is no server runtime in this
repository.

### What the configuration does

`vercel.json`
- `rewrites: /(.*) → /index.html` — the SPA fallback. Without it, a hard refresh or direct link on
  `/product/void-hoodie` returns 404 because that file does not exist on disk. Static files still
  win over the rewrite, so assets and images are served normally.
- `headers` for `/assets/(.*)` — one-year immutable caching. Safe because Vite fingerprints every
  filename; a new deploy produces new names.
- `headers` for `/(.*)` — `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`,
  `Strict-Transport-Security`, `Permissions-Policy`.
- `installCommand: npm ci` — reproducible installs from `package-lock.json`.

`netlify.toml` — identical SPA fallback (`status = 200`) and header set, plus `NODE_VERSION = 20`.

`public/_redirects` — the same fallback for Cloudflare Pages / Netlify.

`vite.config.ts`
- `base: '/'` — absolute asset paths, so a custom domain or subdomain works without rebuilding.
- `manualChunks` — React/router vendor, Three.js and Supabase are separate chunks.
- `server.allowedHosts` / `preview.allowedHosts` — dev/preview convenience only (sandbox preview
  hostnames). No effect on the deployed static site.
- `server`/`preview` bind `0.0.0.0` for local container previews only.

---

## 2. Build and deploy commands

```bash
npm ci              # install exact dependencies
npm run lint        # eslint, zero warnings allowed
npm run typecheck   # tsc --noEmit (project references)
npm test            # vitest unit + component tests
npm run build       # tsc -b && vite build → dist/
npm run preview     # serve dist/ locally on :4173
```

Deploy (choose one, none performed yet):

```bash
# Vercel — Git integration (recommended)
#   Import the repo in Vercel; it reads vercel.json. No extra settings needed.
# or CLI
npx vercel --prod

# Netlify
npx netlify deploy --prod --dir=dist

# Cloudflare Pages
npx wrangler pages deploy dist --project-name infinite-aura
```

Environment variables must be set in the host dashboard **before** the build that consumes them —
Vite inlines `VITE_*` values at build time, so changing a variable requires a redeploy.

---

## 3. Environment variables

Copy `.env.example` to `.env.local` for local work. All values are **public** (they ship inside
the browser bundle).

| Variable | Required | Purpose / notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | optional | Supabase project URL. Required with the anon key to enable accounts, server orders and order history. |
| `VITE_SUPABASE_ANON_KEY` | optional | **Public anon key only.** Row-level security must be enabled on every table. |
| `VITE_RAZORPAY_KEY_ID` | optional | Public Key ID (`rzp_test_…` / `rzp_live_…`). Required to enable the payment button. |
| `VITE_STORE_NAME` | optional | Defaults to `INFINITE AURA®`. |
| `VITE_STORE_CURRENCY` | optional | Defaults to `INR`. |

Rules enforced by the code:

- Only `VITE_*` variables are read (`src/lib/env.ts`), and only the three public credentials above.
- **No service-role key, Razorpay secret, SMTP password or webhook secret may ever be added** — the
  bundle is public. The Razorpay secret is only used by the server that verifies signatures.
- Missing variables never crash the app: the store degrades into an explicitly labelled demo mode
  (`demoModeReasons()` explains what is missing on the checkout page).
- `.env*` files are git-ignored (`.gitignore`) except `.env.example`; no credentials are committed.
- Nothing sensitive is logged. The only console output is a `console.warn` when Supabase fails to
  initialise, and it never prints keys.

---

## 4. Backend dependencies

### Works today without any backend (verified in a real browser)

| Feature | Where |
| --- | --- |
| Brand world, hero campaign, marquee | `/` |
| Immersive 5-chapter experience + WebGL fallback | `/experience` |
| Catalogue browsing, category filters, 8 products | `/shop` |
| Product detail, size selection, stock limits, related garments | `/product/:slug` |
| Cart: add/merge/remove, quantity, stock caps, persistence across refreshes | drawer, `/cart` |
| Free-shipping threshold + shipping calculation | `/cart`, `/checkout` |
| Checkout form with full client-side validation | `/checkout` |
| Demo order creation (clearly labelled, local only) | `/checkout` → `/order-confirmation/:id` |
| Order history of demo orders | `/orders` |
| Story page, 404 page, error boundary | `/story`, any unknown route |
| SEO metadata, OG/Twitter cards, sitemap-ready robots | `<head>`, `robots.txt` |

### Requires configuration to become real

| Feature | Requires | Current behaviour without it |
| --- | --- | --- |
| Authentication (magic link) | Supabase Auth + `VITE_SUPABASE_*` | `/account` shows a demo notice; browsing stays guest-only |
| Server-side order storage | Supabase `orders` table + RLS | Orders are written to `localStorage` and labelled **DEMO** |
| Order history for signed-in users | Supabase + RLS (`user_id` scoped) | Demo orders only |
| Live payments | Razorpay Key ID + **server-side verification** | Checkout button reads “Review demo order”; no payment is taken |
| Payment verification | Server endpoint / webhook comparing `razorpay_signature` | Orders stay `pending_verification`; nothing is auto-confirmed |
| Order confirmation email | Email provider (server side) | Not sent |
| Inventory sync across customers | Server catalogue (Supabase) | Stock comes from the local catalogue in `src/data/products.ts` |
| Analytics, taxes, invoices | Third-party services | Not present |

**Never treat a browser callback as proof of payment.** The client creates orders as
`pending_verification`; only a server that verifies the Razorpay signature may move an order to
`confirmed`. No success state is ever fabricated in the UI.

### Supabase schema the frontend expects

Written by `src/services/orders.ts`:

```
orders
  id                  uuid / text  (primary key)
  created_at          timestamptz  (default now())
  user_id             uuid         (auth.users.id)
  status              text         ('pending_verification' | 'confirmed' | 'demo')
  currency            text
  subtotal_minor      int          (paise)
  shipping_minor      int          (paise)
  total_minor         int          (paise)
  customer_name       text
  customer_email      text
  shipping_address    jsonb        { address, city, state, postal_code, phone }
  items               jsonb        [{ product_id, name, size, quantity, price_minor }]
  payment_id          text null
```

Enable RLS and allow only `insert` for anon/authenticated users plus `select` of their own rows
(`user_id = auth.uid()`). Prices must be re-validated server-side — the client total is not
trustworthy.

---

## 5. Custom domain

Nothing in the build is domain-specific, so connecting a domain does **not** require a rebuild of
paths:

1. Add the domain in the host dashboard and follow its DNS instructions (TXT/CNAME). No DNS was
   changed in this repository.
2. HTTPS is provisioned automatically by Vercel/Netlify/Cloudflare.
3. After the domain resolves, update:
   - `index.html` — uncomment `<link rel="canonical">` and set the production URL.
   - `index.html` — `og:image` / `twitter:image` may be switched to absolute URLs
     (`https://<domain>/og-cover.jpg`). Absolute URLs are required by some scrapers.
   - `public/robots.txt` — uncomment the `Sitemap:` line once a sitemap exists.
4. Optional sitemap: create `public/sitemap.xml` listing `/`, `/shop`, `/experience`, `/story` and
   each `/product/<slug>` with absolute URLs.

Verify after switching domains: deep link refresh, image loading, font loading, cart persistence,
and that `og:image` renders in a link preview.

---

## 6. Rollback

| Scenario | Action |
| --- | --- |
| Bad deploy on Vercel | Deployments → previous build → **Promote to production** (instant, no rebuild) |
| Bad deploy on Netlify | Deploys → select previous deploy → **Publish deploy** |
| Bad deploy on Cloudflare Pages | Pages → project → Deployments → previous → **Rollback** |
| Bad commit | `git revert <sha>` → push → host rebuilds automatically |
| Emergency | `git checkout <last-good-sha> -- .` → build → redeploy, or re-promote the previous build |

Rollback does not need a database migration in this phase; orders are created only after backend
configuration.

---

## 7. Post-deployment verification checklist

Run after the first deploy and after every release:

**Routing**
- [ ] `/` loads and the hero renders with the campaign image
- [ ] `/shop`, `/shop?category=Tees`, `/product/void-hoodie`, `/experience`, `/story` load directly
- [ ] Hard-refresh on a deep link returns the page (not a 404)
- [ ] An unknown URL shows the 404 page with working links
- [ ] Back/forward navigation works; scroll resets on route change

**Assets & performance**
- [ ] Hero image, product images (`.webp`), fonts and favicon all load with no 404s
- [ ] `view-source` shows the correct title, description, OG image (`/og-cover.jpg`) and manifest
- [ ] `/assets/*` responses carry `Cache-Control: public, max-age=31536000, immutable`
- [ ] No console errors or warnings on `/`, `/shop`, `/product`, `/cart`, `/checkout`

**Commerce**
- [ ] Category filters update the URL and the grid
- [ ] Add to cart opens the drawer; quantity changes; remove works
- [ ] Cart survives a page refresh (localStorage)
- [ ] Free shipping appears at and above ₹9,999
- [ ] Empty-form submit shows seven inline errors and focuses the first invalid field
- [ ] Demo order reaches `/order-confirmation/:id` and is labelled DEMO (with Razorpay configured:
      confirm the real flow only on a test key, with a `pending_verification` result)

**Accessibility & devices**
- [ ] Tab order starts with “Skip to content”; every control shows a visible focus ring
- [ ] Closed cart drawer cannot be reached by keyboard
- [ ] Screen reader announces chapter changes on `/experience`
- [ ] 390 px viewport: header fits, product image is fully visible, menu opens, checkout completes
- [ ] `prefers-reduced-motion` disables the drifting hero and the 3D scene loads the CSS fallback
- [ ] WebGL disabled → `/experience` still readable (CSS gradient world)

**Security**
- [ ] No `VITE_*` secret beyond the three public values is present in `dist/`
- [ ] `dist/assets/*.js` contains no Razorpay secret, service-role key or email password
- [ ] Security headers present (`curl -I https://<domain>/`)

---

## 8. Known limitations (honest list)

1. **No live payments.** Razorpay verification, webhooks and confirmation emails need a server.
2. **Catalogue is local.** `src/data/products.ts` is the source of truth until a product API exists;
   stock is per-browser, not globally reserved.
3. **No accounts without Supabase.** `/account` explains this instead of failing.
4. **Orders are local in demo mode** and stored per browser (last 50).
5. **No sitemap yet** — `robots.txt` documents where to add one.
6. **No analytics/consent tooling** — add before running paid traffic in regions that require
   consent banners.
7. **Content Security Policy is not enforced** (it would break Razorpay and Supabase if misconfigured).
   A recommended starting policy is included below; roll it out in report-only mode first:

```
Content-Security-Policy-Report-Only:
  default-src 'self';
  script-src 'self' https://checkout.razorpay.com;
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: https://*.razorpay.com;
  font-src 'self';
  connect-src 'self' https://*.supabase.co https://api.razorpay.com;
  frame-src https://api.razorpay.com https://checkout.razorpay.com;
  base-uri 'self';
  form-action 'self'
```
