# INFINITE AURA®

**Clothing beyond the ordinary.** A luxury-meets-streetwear storefront: a cinematic brand world,
a five-chapter immersive experience, and a complete browse → cart → checkout journey.

> **Status:** the frontend is deployment-ready and fully testable. The *business* is not live —
> payments, order verification, accounts, email and server-side inventory need backend
> configuration. See [DEPLOYMENT.md](./DEPLOYMENT.md). Nothing here has been deployed publicly.

---

## Stack

| Concern | Choice |
| --- | --- |
| UI | React 19 + TypeScript (strict) |
| Build | Vite 6, `tsc -b` type-checked build, manual vendor/three/supabase chunks |
| Routing | react-router-dom 7 (`BrowserRouter` + host-level SPA fallback) |
| State | zustand 5 — persisted cart, Supabase auth bridge |
| 3D | three.js, lazy-loaded only on `/experience`, CSS fallback when WebGL is unavailable |
| Backend (optional) | Supabase (auth + orders), Razorpay checkout (public key only) |
| Styling | hand-written design system in `src/index.css`, self-hosted Syne / Space Grotesk / Cormorant Garamond |
| Tests | Vitest + Testing Library (35 tests), axe-core WCAG 2.1 AA browser audit |

## Scripts

```bash
npm run dev        # dev server (0.0.0.0:5173)
npm run build      # type-check + production build → dist/
npm run preview    # serve the built app (0.0.0.0:4173)
npm run lint       # eslint, zero warnings allowed
npm run typecheck  # tsc -b --noEmit
npm test           # vitest run
npm run test:watch # vitest watch mode
```

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Campaign hero, featured garments, experience teaser, newsletter |
| `/experience` | Five-chapter scroll world with shoppable chapters |
| `/shop` | Collection with category filters (`?category=Outerwear`) |
| `/product/:slug` | Product detail, size/stock, add to cart, buy now, related garments |
| `/cart` | Line editing, shipping threshold, totals |
| `/checkout` | Validated contact/shipping form, demo-mode notice, Razorpay hook |
| `/order-confirmation/:id` | Demo / pending / confirmed states — never a fake success |
| `/orders` | Order history (demo orders locally, Supabase when configured) |
| `/account` | Magic-link sign-in, or an explicit demo-mode explanation |
| `/story` | House story, care and shipping information |
| `*` | 404 with routes back into the store |

## Brand system

- **Palette** — obsidian `#0a0a0c`, bone `#ece7df`, aura violet `#8b7cf6`, molten gold `#c9a45c`
- **Type** — Syne (display), Space Grotesk (UI), Cormorant Garamond italic (editorial), self-hosted
  so the storefront does not depend on Google Fonts at runtime
- **Imagery** — a single dark-studio campaign language, WebP with `800w/1400w` responsive variants
- **Motion** — IntersectionObserver reveals, drifting hero, scroll-driven 3D; all removed under
  `prefers-reduced-motion`

## Project structure

```
src/
  components/   Layout, Header, Footer, ProductCard, CartDrawer, Toast,
                Reveal, ErrorBoundary, AuraScene (three.js)
  data/         products.ts — catalogue, stock, categories, helpers
  lib/          env, format, images, seo, supabase (lazy), toast, validation
  pages/        Home, Experience, Shop, Product, Cart, Checkout,
                Confirmation, Orders, Account, Story, NotFound
  services/     orders.ts (shipping rules, order creation), payments.ts (Razorpay)
  store/        cart.ts (persisted), auth.ts (Supabase session bridge)
  test/         vitest setup
public/         images (WebP), icons, og-cover.jpg, robots.txt, manifest, SPA redirects
qa-artifacts/   browser QA screenshots + route audit (desktop & mobile)
```

## Data and money

Prices are integer **minor units** (paise) and formatted with `Intl.NumberFormat` (`en-IN`, INR).
Shipping is free at or above ₹9,999, otherwise ₹299. Catalogue prices, stock and business rules live
in `src/data/products.ts` and `src/services/orders.ts` — change them there, not in components.

## Demo mode

Without `VITE_SUPABASE_*` and `VITE_RAZORPAY_KEY_ID` the store runs in demo mode:

- the catalogue, cart, checkout and confirmation flow all work end to end;
- orders are stored **locally** and labelled `DEMO` on the confirmation page and in `/orders`;
- the checkout button reads “Review demo order” and the page states plainly that no payment is taken;
- no payment success is ever simulated.

## Testing

```bash
npm test     # 35 unit/component tests: cart persistence, pricing, validation, catalogue, cards
npm run lint # zero-warning policy
npm run build
```

The `qa-artifacts/` folder holds screenshots and the machine-readable route audit produced by a real
Chromium session (1440×900 and 390×844) covering console errors, HTTP failures, overflow, tap-target
sizes and axe-core WCAG 2.1 A/AA results.

## Deployment

Vercel is the recommended host (`vercel.json`); Netlify (`netlify.toml`) and Cloudflare Pages
(`public/_redirects`) are supported. Environment variables, backend requirements, rollback steps and
the post-deployment checklist are documented in [DEPLOYMENT.md](./DEPLOYMENT.md).
