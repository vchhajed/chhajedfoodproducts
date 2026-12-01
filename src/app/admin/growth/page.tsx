import Link from 'next/link';
import { getProducts } from '@/lib/supabase';
import { productPath, siteOrigin } from '@/lib/productSeo';

export const dynamic = 'force-dynamic';

export default async function GrowthPage() {
  const products = await getProducts();
  const origin = siteOrigin();
  return (
    <main className="max-w-6xl mx-auto px-4 py-8 font-body">
      <nav className="flex gap-5 mb-6 text-sm" aria-label="Admin sections">
        <Link href="/admin" className="underline">
          Products
        </Link>
        <Link href="/admin/parties" className="underline">
          Parties & coverage
        </Link>
      </nav>
      <h1 className="font-headline text-3xl mb-4">Product visibility & integrations</h1>
      <p className="mb-4">
        <Link href="/admin/inquiries" className="underline">
          Review saved product enquiries
        </Link>
      </p>
      <p className="mb-6">
        Each catalogue item has a public detail page. Edit product facts, search titles,
        descriptions and questions through Products → Edit. Featured status controls homepage
        placement.
      </p>
      <section className="mb-8 space-y-3">
        <h2 className="font-headline text-xl">Search setup</h2>
        <p>
          {origin
            ? `Canonical website: ${origin}`
            : 'Production website URL is not configured. Set SITE_URL on the server to enable absolute canonical URLs, product-image metadata and the sitemap.'}
        </p>
        <p>
          <Link href="/sitemap.xml" className="underline">
            Sitemap
          </Link>{' '}
          ·{' '}
          <Link href="/robots.txt" className="underline">
            Crawler rules
          </Link>
        </p>
        <p>
          After publishing: verify the domain in Search Console, submit the sitemap, and validate
          representative product pages with Google’s Rich Results Test. Track product-page visits,
          enquiries and orders. Search and AI-answer placement is not guaranteed.
        </p>
      </section>
      <section className="mb-8 space-y-3">
        <h2 className="font-headline text-xl">Wishcow MCP</h2>
        <p>
          Endpoint supplied:{' '}
          <a href="https://team.wishcow.in/api/mcp" className="underline">
            team.wishcow.in/api/mcp
          </a>
          . Connection requires Wishcow OAuth sign-in. An unauthenticated initialization check
          returned 401; no tools or account data have been accessed.
        </p>
        <p>
          The server identifies itself as WishCow Portal and advertises authorization-code sign-in
          with PKCE. Complete OAuth client setup and consent before testing tool discovery. This
          website does not yet contain an MCP client or an authenticated connection.
        </p>
        <p>
          The public{' '}
          <a href="/api/products" className="underline">
            catalogue JSON feed
          </a>{' '}
          is available for a read-only product tool. It is an HTTP feed, not an MCP endpoint. Buyer
          data stays in authenticated admin routes.
        </p>
        <p>
          Confirm which operations Wishcow should perform before enabling tool access. Store
          credentials on the server. Use reviewed drafts for public content changes.
        </p>
      </section>
      <h2 className="font-headline text-xl mb-4">Product content to complete</h2>
      <p className="text-sm text-muted-foreground mb-4">
        Missing facts below are editorial tasks, not a ranking score. Use actual labels and approved
        specifications; do not infer food, health or certification claims.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b border-border">
              <th className="p-3">Public product page</th>
              <th className="p-3">Missing verified content</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => {
              const c = p.content || {};
              const missing = [
                !p.description && 'Description',
                !p.alt && 'Image description',
                !c.ingredients && 'Ingredients',
                !c.allergens && 'Allergens',
                !c.storage && 'Storage',
                !c.shelfLife && 'Shelf life',
                !c.minimumOrder && 'Minimum order',
                !c.applications && 'Uses',
                !c.faqs?.length && 'Product questions',
              ].filter(Boolean);
              return (
                <tr key={p.id} className="border-b border-border">
                  <td className="p-3">
                    <Link className="underline" href={productPath(p)}>
                      {p.name} {p.weight} — {p.brand}
                    </Link>
                  </td>
                  <td className="p-3">{missing.join(', ') || 'All listed fields supplied'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
