/**
 * Local catalogue — the store's source of product truth when Supabase
 * is not configured (and the fallback seed when it is).
 *
 * Prices are stored in minor units (paise) to avoid float errors.
 * Stock is tracked per size; `stock: 0` renders as sold out.
 */

export type Category = 'Outerwear' | 'Fleece' | 'Tees' | 'Bottoms' | 'Accessories';

export interface ProductVariant {
  size: string;
  stock: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: Category;
  priceMinor: number;
  compareAtMinor?: number;
  image: string;
  alt: string;
  tagline: string;
  description: string;
  details: string[];
  variants: ProductVariant[];
  featured?: boolean;
  limited?: boolean;
}

const sizes = (stock: number[]): ProductVariant[] =>
  ['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((size, i) => ({ size, stock: stock[i] ?? 0 }));

export const PRODUCTS: Product[] = [
  {
    id: 'void-hoodie',
    slug: 'void-hoodie',
    name: 'Void Hoodie',
    category: 'Fleece',
    priceMinor: 499900,
    image: '/images/product-void-hoodie.webp',
    alt: 'Void Hoodie — oversized black heavyweight hoodie with violet rim light',
    tagline: '480 GSM of engineered darkness.',
    description:
      'Cut oversized from 480 GSM brushed fleece, the Void Hoodie is the foundation of the aura. A double-lined hood, dropped shoulders and a kangaroo pocket deep enough for the whole world. Garment-washed for a lived-in hand feel from day one.',
    details: [
      '480 GSM organic cotton fleece, garment-washed',
      'Double-lined hood with tonal drawcords',
      'Oversized drop-shoulder silhouette',
      'Kangaroo pocket with hidden phone sleeve',
      'Ribbed cuffs and hem, pre-shrunk',
    ],
    variants: sizes([4, 9, 12, 10, 6, 3]),
    featured: true,
    limited: true,
  },
  {
    id: 'aura-shell',
    slug: 'aura-shell-jacket',
    name: 'Aura Shell Jacket',
    category: 'Outerwear',
    priceMinor: 1299900,
    compareAtMinor: 1499900,
    image: '/images/product-aura-shell.webp',
    alt: 'Aura Shell Jacket — black technical jacket with violet iridescent panels',
    tagline: 'Weatherproof. Iridescent. Unmistakable.',
    description:
      'A three-layer technical shell whose violet panels shift with the light — the aura made literal. Fully taped seams, a storm placket and a silhouette that moves like armour. Built for cities that never dry.',
    details: [
      '3-layer waterproof-breathable shell, 10k/10k',
      'Iridescent violet panel system',
      'Fully taped seams, storm placket',
      'Two-way YKK® AquaGuard® zips',
      'Packable into its own pocket',
    ],
    variants: sizes([2, 5, 7, 5, 3, 1]),
    featured: true,
    limited: true,
  },
  {
    id: 'eclipse-tee',
    slug: 'eclipse-tee',
    name: 'Eclipse Tee',
    category: 'Tees',
    priceMinor: 249900,
    image: '/images/product-eclipse-tee.webp',
    alt: 'Eclipse Tee — black boxy t-shirt with muted gold eclipse graphic',
    tagline: 'The mark. The moment of alignment.',
    description:
      'A boxy 240 GSM tee with the Eclipse mark — a muted-gold circle printed with water-based ink that softens with every wash. Heavy enough to hold its shape, soft enough to live in.',
    details: [
      '240 GSM combed cotton, boxy fit',
      'Water-based Eclipse chest print',
      'Ribbed crew collar, side-seamed',
      'Pre-shrunk, garment-dyed black',
    ],
    variants: sizes([8, 14, 18, 15, 9, 5]),
    featured: true,
  },
  {
    id: 'monolith-cargo',
    slug: 'monolith-cargo',
    name: 'Monolith Cargo',
    category: 'Bottoms',
    priceMinor: 699900,
    image: '/images/product-monolith-cargo.webp',
    alt: 'Monolith Cargo — black wide-leg cargo pants with violet stitching',
    tagline: 'Structure you can stand inside.',
    description:
      'Wide-leg cargos cut from a dense cotton twill with six utility pockets and a single line of violet stitching running the full length. The Monolith is architecture for the lower body.',
    details: [
      'Dense cotton twill, wide-leg cut',
      'Six-pocket utility layout',
      'Violet contrast stitching',
      'Adjustable bungee hem',
      'YKK® zip fly, metal shank button',
    ],
    variants: sizes([3, 6, 8, 7, 4, 2]),
    featured: true,
  },
  {
    id: 'halo-crew',
    slug: 'halo-crewneck',
    name: 'Halo Crewneck',
    category: 'Fleece',
    priceMinor: 449900,
    image: '/images/product-halo-crew.webp',
    alt: 'Halo Crewneck — bone cream oversized sweatshirt with embroidered halo',
    tagline: 'Light, worn on purpose.',
    description:
      'The counterpoint to the Void: a bone-cream crewneck in loopback fleece with a tonal embroidered halo at the chest. Same oversized architecture, opposite energy.',
    details: [
      '400 GSM loopback fleece',
      'Tonal chain-stitch halo embroidery',
      'Oversized body, dropped shoulder',
      'Ribbed collar, cuffs and hem',
    ],
    variants: sizes([5, 8, 10, 9, 6, 0]),
  },
  {
    id: 'phantom-wind',
    slug: 'phantom-windbreaker',
    name: 'Phantom Windbreaker',
    category: 'Outerwear',
    priceMinor: 899900,
    image: '/images/product-phantom-wind.webp',
    alt: 'Phantom Windbreaker — deep violet lightweight jacket with matte finish',
    tagline: 'A second skin for moving air.',
    description:
      'A featherweight windbreaker in deep violet matte nylon. Packs to the size of a fist, shrugs off drizzle, and disappears under a shell when the weather turns. The layer you will reach for daily.',
    details: [
      'Featherweight matte nylon, water-repellent',
      'Packable into interior pocket',
      'Half-zip storm collar',
      'Elasticated hem and cuffs',
    ],
    variants: sizes([4, 7, 9, 6, 4, 2]),
  },
  {
    id: 'relic-denim',
    slug: 'relic-denim-jacket',
    name: 'Relic Denim Jacket',
    category: 'Outerwear',
    priceMinor: 999900,
    image: '/images/product-relic-denim.webp',
    alt: 'Relic Denim Jacket — washed black denim trucker jacket',
    tagline: 'A relic, worn daily.',
    description:
      'A washed-black trucker in 12 oz Japanese denim, stone-washed until it reads like an artefact. Tonal stitching, antique hardware, and a fit that layers over everything in the collection.',
    details: [
      '12 oz Japanese denim, stone-washed',
      'Tonal stitching, antique hardware',
      'Four-pocket trucker layout',
      'Relaxed layering fit',
    ],
    variants: sizes([2, 4, 6, 5, 3, 1]),
    limited: true,
  },
  {
    id: 'orbit-cap',
    slug: 'orbit-cap',
    name: 'Orbit Cap',
    category: 'Accessories',
    priceMinor: 149900,
    image: '/images/product-orbit-cap.webp',
    alt: 'Orbit Cap — black structured cap with embroidered orbit ring emblem',
    tagline: 'The smallest orbit.',
    description:
      'A structured six-panel cap in washed black twill with the Orbit ring embroidered at the front. Adjustable strap, pre-curved brim, and the same obsidian palette as the rest of the world.',
    details: [
      'Washed black cotton twill',
      'Embroidered Orbit ring emblem',
      'Structured six-panel crown',
      'Adjustable metal strap',
    ],
    variants: [
      { size: 'OS', stock: 14 },
    ],
  },
];

export const CATEGORIES: ('All' | Category)[] = [
  'All',
  'Outerwear',
  'Fleece',
  'Tees',
  'Bottoms',
  'Accessories',
];

export function getProductBySlug(slug: string): Product | undefined {
  return PRODUCTS.find((p) => p.slug === slug);
}

export function getRelated(product: Product, count = 4): Product[] {
  const sameCategory = PRODUCTS.filter(
    (p) => p.id !== product.id && p.category === product.category,
  );
  const rest = PRODUCTS.filter((p) => p.id !== product.id && p.category !== product.category);
  return [...sameCategory, ...rest].slice(0, count);
}

export function totalStock(product: Product): number {
  return product.variants.reduce((sum, v) => sum + v.stock, 0);
}
