# Admin, product discovery and enquiry rollout

## Included in this branch

- `/admin`: existing price/stock/featured controls plus product facts, image descriptions, search titles/descriptions and up to ten visible product Q&As.
- `/products/<id>-<brand>-<product>-<pack>`: server-rendered detail pages, Product/Offer and breadcrumb JSON-LD, share metadata, and related-product links. A renamed slug redirects permanently to the current URL for that ID. Different pack IDs retain separate URLs.
- The catalogue now renders product cards in its initial HTML; catalogue and homepage names link to detail pages.
- `/admin/parties`: private CSV import, group/state filtering, state counts, unknown-state handling and a zoomable India/Maharashtra/Pune map. Missing coordinates are never invented. Import upserts by Party ID without deleting other records.
- `/admin/inquiries`: saved contact/product/sample-availability enquiries. Contact submission reports success only after a database insert succeeds; sample/bulk catalogue buttons carry product context into that form.
- `/admin/growth`: product facts still to complete, search setup and the explicitly pending Wishcow integration.
- `/sitemap.xml` and `/robots.txt`: public discovery with admin/API-admin paths excluded from crawl rules. Authentication and RLS, rather than robots rules, protect private data.

## Before deployment

1. Review and apply `supabase/migrations/0002_product_content_and_parties.sql` to the application's Supabase project after migration 0001. This adds `cfp_products.content`, `cfp_parties` and `cfp_inquiries`. Party/inquiry tables have RLS enabled and no anon/authenticated access. Do not add public-read policies for them.
2. Set server environment variable `SITE_URL` to the real production origin (for example, `https://your-confirmed-domain`). There is deliberately no invented domain fallback. Without a valid origin the sitemap is empty, and absolute canonical/image metadata is omitted.
3. Retain the existing Supabase and admin-session environment variables from `ADMIN_SETUP.md`. Use deployment secret storage; do not commit credentials or buyer records. No migration, seed, live enquiry, deployment or external MCP call was performed while preparing this branch.
4. Sign in, edit one product, verify its public page, then verify an enquiry appears in the admin inbox. Test that signed-out requests to party/inquiry APIs return an authorization error.
5. The repository currently pins Next.js 14.2.0 and has mismatched Next/ESLint tooling. Treat framework security updates, public-form abuse controls and host-level rate limits as deployment review items. The new public enquiry route bounds and validates inputs; it is not a full bot-protection service.

## Importing the reconciled party database

Export **Register aliases** from the Google workbook as CSV and import it in `/admin/parties`. Keep the existing `Party ID` values. The importer recognizes the supplied column labels, including `Original register label`, `Register entries`, `Effective owner`, `Ownership status` and `SALES PERSON (Debtors)`.

Optional additional columns: `State`, `Area`, `Latitude`, `Longitude`, `Source note`, and the debtors-list columns `GSTIN`, `Debtors Sales Person`, `Buyer Address` and `In Debtors` (Yes/No). A GSTIN must be 15 letters/digits or blank. These need `supabase/migrations/0006_party_debtor_columns.sql` applied first. Re-importing a CSV that omits these columns clears them, so keep them in the file. Coordinates must be paired and refer to the intended area/city or shop. Leave them blank when unknown. Verify locations before importing; a shared sales group does not establish a geographic location. Owner-list-only parties are not automatically combined with register labels.

CSV is limited to 1 MB / 2500 rows. IDs must be unique in a batch; malformed counts, coordinates or incomplete required fields reject the entire batch before a write. A single database upsert makes each batch atomic. Existing records omitted from the import are retained. Correct owners in the source database and re-import the same IDs. LOCAL, Dhiraj Jain and Dhiraj Kagrecha are not merged automatically.

No customer dataset is bundled in source code or public assets. The boundary asset contains geometry only, attributed below. State-party counts and register-entry counts are not revenue, demand estimates or market share.

## Product visibility and AEO work

Prioritize actual product information: ingredients, allergens, pack sizes, storage, shelf life, minimum order, preparation/use cases, and direct answers to buyer questions. Verify all facts against approved labels/specifications. Missing facts remain hidden; no ratings, certifications, health claims, delivery coverage or guaranteed shelf life are generated.

1. Complete the highest-priority product/pack pages in admin. Use distinctive descriptions based on actual uses; avoid making dozens of near-identical city pages.
2. Review pre-existing marketing claims and demo contact/region/certification copy across the website before public promotion. This branch does not independently verify those claims. Existing checkout/payment placeholders are outside this change; do not treat a mock order as a paid order.
3. Verify the production domain in Google Search Console, submit the sitemap, inspect representative URLs and run the Rich Results Test. Product structured data reflects the visible price/stock. Questions are visible content; no FAQ-rich-result eligibility is promised.
4. Track product-page traffic, enquiries, conversion and fulfilled orders separately. Consider Merchant Center only after price, stock, shipping and checkout data are accurate and supported.
5. Add useful category/use-case content and genuine preparation demonstrations linked to products. Publish only verified service areas, policies and business contact information. Measure results before scaling.

Google states that the usual SEO fundamentals also apply to AI Overviews/AI Mode, with no special additional requirements and no guarantee of inclusion. No “AI ranking” score or special crawler trick has been added.

References:

- https://developers.google.com/search/docs/appearance/ai-features
- https://developers.google.com/search/docs/appearance/structured-data/product-snippet

## Wishcow MCP: verified endpoint, authorization pending

Endpoint supplied by the owner: `https://team.wishcow.in/api/mcp`. Checks on 1 December 2026 found:

- GET returns 405 and advertises `POST, OPTIONS`.
- A JSON-RPC `initialize` POST with MCP's JSON/SSE Accept header returns 401, with the message `Sign in to WishCow to use this server.` No authenticated initialization or tool discovery has succeeded yet.
- `WWW-Authenticate` points to `https://team.wishcow.in/.well-known/oauth-protected-resource/api/mcp`, which identifies the resource as **WishCow Portal**.
- The advertised authorization-server issuer is `https://yqkzigmngxalfkjzbpfj.supabase.co/auth/v1`. Its standard metadata endpoint is `https://yqkzigmngxalfkjzbpfj.supabase.co/.well-known/oauth-authorization-server/auth/v1`.
- Authorization-server metadata advertises authorization code, refresh tokens, S256 PKCE, a client registration endpoint, and public/confidential client authentication methods. An advertised registration endpoint does not establish that client registration is enabled or that any grant has been approved.

No client has been registered, no access/refresh token has been obtained, and no tools or private account records have been accessed. A successful MCP session and the required tool permissions remain unverified. The website does not yet contain an MCP client or an OAuth callback/token-storage implementation. The existing `/api/products` is a public HTTP JSON feed, **not** an MCP server.

Choose the connection target before OAuth setup: this ChatGPT/Codex workspace, the Chhajed website admin, or both. They are separate clients and do not automatically share sign-in or tool access. A website integration also needs its confirmed production origin and an approved OAuth redirect URI. Use interactive Wishcow consent; never paste passwords, access tokens or client secrets into chat or public source files.

Recommended first integration: a Wishcow tool reads this public catalogue and proposes product-content drafts. Keep publishing behind an authenticated, reviewed admin action. Confirm separate authorization before giving an agent access to private parties or enquiries. Never expose the Supabase service role or admin-session secret to a browser or an MCP client.

For actual connection testing, first verify the MCP initialize/tool-discovery flow supported by that server, confirm its identity and tool scopes, and run a read-only product lookup. Configure server credentials through deployment secrets. Do not send buyer data as a connectivity test.

## Map geometry provenance

`src/data/coverage-geography.json` includes only public state, Maharashtra-district and Pune/PCMC ward geometry reused from the analysis map. Geometry is historical reference data, not a statement of current administrative boundaries or exact buyer locations.

- GeoNames place reference: https://www.geonames.org/
- DataMeet municipal spatial data: https://projects.datameet.org/Municipal_Spatial_Data/
- geoBoundaries / DataMeet India boundaries, CC BY 2.5 India: https://www.geoboundaries.org/ and https://creativecommons.org/licenses/by/2.5/in/

## Validation

Run `npm run type-check`, `node --test tests/*.test.cjs`, and a production build with test configuration and no live database credentials. Check initial HTML for product descriptions/links and matching JSON-LD, current/renamed/unknown product routes, private-route authentication, migration-dependent failure messages, and admin import/enquiry flows in a staging database before release.
