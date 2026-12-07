import type { Product } from '@/data/products';

export function siteOrigin(): string | undefined {
  const value = process.env.SITE_URL?.trim();
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
      return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

export function absoluteUrl(path: string): string | undefined {
  const origin = siteOrigin();
  if (!origin) return undefined;
  const url = new URL(path, origin);
  return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
}

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** One slug per product family (same brand + name), e.g. "divya-kamal-mango-dip". */
export function familySlug(product: Pick<Product, 'name' | 'brand'>): string {
  const brand = slugify(product.brand);
  const name = slugify(product.name);
  // Avoid "yuhvi-s-yuhvi-s-\u2026" when the name already starts with the brand.
  const slug = brand && (name === brand || name.startsWith(`${brand}-`)) ? name : `${brand}-${name}`;
  return slugify(slug) || 'product';
}

/** Pack-size segment, e.g. "750g" or "5kg". */
export function sizeSlug(product: Pick<Product, 'weight'>): string {
  return slugify(product.weight) || 'pack';
}

/** Family page that lists every pack size: /products/divya-kamal-mango-dip */
export function familyPath(product: Pick<Product, 'name' | 'brand'>): string {
  return `/products/${familySlug(product)}`;
}

/** Page for one pack size: /products/divya-kamal-mango-dip/750g */
export function productPath(product: Pick<Product, 'name' | 'brand' | 'weight'>): string {
  return `${familyPath(product)}/${sizeSlug(product)}`;
}

/** Every product in the same family, smallest pack first. */
export function familyOf<T extends Pick<Product, 'name' | 'brand' | 'weight'>>(
  products: T[],
  product: Pick<Product, 'name' | 'brand'>
): T[] {
  const slug = familySlug(product);
  return products.filter((p) => familySlug(p) === slug).sort((a, b) => grams(a.weight) - grams(b.weight));
}

/** Where a link to a family should go: the family page, or the only size if there is just one. */
export function familyLink(products: Product[], product: Product): string {
  return familyOf(products, product).length > 1 ? familyPath(product) : productPath(product);
}

export function grams(weight: string): number {
  const n = parseFloat(weight.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n)) return Number.MAX_SAFE_INTEGER;
  return /kg/i.test(weight) ? n * 1000 : n;
}

/** Old links looked like /products/15-divya-kamal-mango-dip-5kg; the leading number is the id. */
export function productIdFromSlug(slug: string): number | null {
  const match = /^([1-9]\d*)(?:-|$)/.exec(slug);
  const id = match ? Number(match[1]) : NaN;
  return Number.isSafeInteger(id) ? id : null;
}

export function productTitle(product: Product): string {
  return product.content?.seoTitle || `${product.name} ${product.weight} | ${product.brand}`;
}

export function productDescription(product: Product): string {
  return (
    product.content?.seoDescription ||
    product.description ||
    `${product.name} from ${product.brand}. View pack size, price and availability from Chhajed Food Products.`
  );
}

export function productSchema(product: Product) {
  const url = absoluteUrl(productPath(product));
  const image = absoluteUrl(product.image);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `${product.name} ${product.weight}`.trim(),
    description: product.description || productDescription(product),
    sku: String(product.id),
    category: product.category,
    brand: { '@type': 'Brand', name: product.brand },
    ...(image ? { image: [image] } : {}),
    ...(url ? { url } : {}),
    ...(Number.isFinite(product.sellingPrice) && product.sellingPrice > 0
      ? {
          offers: {
            '@type': 'Offer',
            price: product.sellingPrice,
            priceCurrency: 'INR',
            availability: `https://schema.org/${product.inStock ? 'InStock' : 'OutOfStock'}`,
            ...(url ? { url } : {}),
            seller: { '@type': 'Organization', name: 'Chhajed Food Products' },
          },
        }
      : {}),
  };
}

/** Escape HTML parser-significant characters in JSON-LD, including user-edited text. */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}
