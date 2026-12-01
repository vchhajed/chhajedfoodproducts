import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/productSeo';

export default function robots(): MetadataRoute.Robots {
  const sitemap = absoluteUrl('/sitemap.xml');
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/admin/', '/order-success'] },
    ...(sitemap ? { sitemap } : {}),
  };
}
