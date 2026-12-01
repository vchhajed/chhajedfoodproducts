import type { Metadata } from 'next';
import Header from '@/components/common/Header';
import ProductCatalogInteractive from './components/ProductCatalogInteractive';
import { getProducts } from '@/lib/supabase';
import { absoluteUrl } from '@/lib/productSeo';

export const metadata: Metadata = {
  title: 'Product Catalog - Chhajed Food Products Hub',
  description:
    'Browse dips, spreads, syrups, chatni and fragrances from Chhajed Food Products. Compare pack sizes, prices and availability for your business.',
  ...(absoluteUrl('/product-catalog')
    ? { alternates: { canonical: absoluteUrl('/product-catalog') } }
    : {}),
};

// Always render fresh so price / stock edits from the admin console show immediately.
export const dynamic = 'force-dynamic';

export default async function ProductCatalogPage() {
  const products = await getProducts();

  return (
    <>
      <Header />
      <main className="pt-16 sm:pt-20">
        <ProductCatalogInteractive initialProducts={products} />
      </main>
    </>
  );
}
