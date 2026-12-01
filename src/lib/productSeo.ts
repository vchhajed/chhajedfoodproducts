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

export function productPath(product: Pick<Product, 'id' | 'name' | 'brand' | 'weight'>): string {
  const slug = `${product.brand}-${product.name}-${product.weight}`
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `/products/${product.id}-${slug || 'product'}`;
}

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
