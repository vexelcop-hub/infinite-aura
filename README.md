# INFINITE AURA®

**THE ART OF DRESSING IS THE NEW AURA.**

Premium independent fashion label — luxury restraint meets streetwear energy, gym culture,
raw denim and refined accessories. Built with React, TypeScript, Vite, Framer Motion, GSAP
and Lucide.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build
npm run lint     # TypeScript only
```

## What's inside

- **Home** — cinematic editorial hero (GSAP parallax), THE AURA SHIFT collection discovery,
  featured products, full-bleed campaign, perks and a validated newsletter (`AURA10`).
- **Shop** — collection + category filtering, live search, five sort orders, empty state.
- **Product pages** — image galleries, size selection with guide, quantity, accordions,
  buy-now, related pieces.
- **Cart** — animated drawer, quantity controls, free-shipping progress (₹4,999 threshold),
  persisted in `localStorage`.
- **Checkout** — full Indian address validation, UPI / card / COD options, order summary and
  a demo confirmation. **No payment is processed.**
- **Our Story** — brand philosophy and Season 002 roadmap.

All prices are INR (`en-IN` formatting). All catalogue data is clearly-marked demo data in
`src/data/products.ts` — swap it for a Supabase query later without touching the UI.

## Architecture

```
src/
  data/products.ts        catalogue, collections, categories (demo data)
  context/CartContext.tsx cart state + localStorage persistence
  utils/                  INR formatting, hash routing
  components/             Header, Footer, CartDrawer, ProductCard, Newsletter, Reveal
  pages/                  Home, Shop, ProductDetail, Checkout, Story
  styles.css              design tokens: Obsidian #171717 · Bone #F2EFE8 · Olive #777966 · Taupe #B6A58D
```

Routing is hash-based (`#/shop?collection=gym`) so the static build works anywhere with no
server rewrites. Motion respects `prefers-reduced-motion` via Framer Motion's
`MotionConfig` plus CSS/GSAP guards.

## Future backend (planned, not yet implemented)

1. **Supabase Auth** — customer accounts, magic-link + Google sign-in.
2. **Supabase Postgres** — `products`, `variants`, `inventory`, `orders`, `order_items`.
3. **Admin dashboard** — drop management, stock levels, order fulfilment.
4. **Razorpay** — UPI/cards/net-banking checkout with server-side signature verification;
   COD as fallback. Order creation happens server-side only.
5. **Hardening** — Row Level Security, edge-function payment verification, transactional
   email (order/shipping), analytics.

The current checkout is intentionally a polished frontend demo: it validates and "places" an
order locally, then clears the bag. Nothing is charged and no order leaves the browser.
