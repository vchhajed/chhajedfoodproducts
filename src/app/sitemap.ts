import type { MetadataRoute } from 'next';
import { getProducts } from '@/lib/supabase';
import { absoluteUrl, familyOf, familyPath, productPath, siteOrigin } from '@/lib/productSeo';

export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!siteOrigin()) return [];
  const pages = [
    '/homepage',
    '/product-catalog',
    '/contact',
    '/manufacturing-story',
    '/quality-commitment',
    '/recipe-hub',
  ];
  const products = await getProducts();
  const families = products
    .filter((p) => familyOf(products, p).length > 1)
    .map(familyPath);
  const paths = [...pages, ...families, ...products.map(productPath)];
  return Array.from(new Set(paths)).map((path) => ({
    url: absoluteUrl(path)!,
  }));
}
