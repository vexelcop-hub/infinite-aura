/**
 * Responsive image helpers.
 *
 * Every catalogue image ships in two widths (`-800` and the full 1400px
 * master) so phones download roughly a third of the pixels they used to.
 * Naming is conventional, so no extra data has to be maintained per product.
 */
export function imageSrcSet(path: string): string {
  const small = path.replace(/\.webp$/, '-800.webp');
  return `${small} 800w, ${path} 1400w`;
}

export function heroSrcSet(path: string): string {
  const small = path.replace(/\.webp$/, '-900.webp');
  return `${small} 900w, ${path} 1400w`;
}
