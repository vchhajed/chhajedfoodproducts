import type { MetadataRoute } from 'next';
import { getProducts } from '@/lib/supabase';
import { absoluteUrl, productPath, siteOrigin } from '@/lib/productSeo';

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
  return [...pages, ...(await getProducts()).map(productPath)].map((path) => ({
    url: absoluteUrl(path)!,
  }));
}
