-- Nutgold spreads (3 products x 180/360/720 g) from the Nutgold price list as on 01.01.2026.
-- mrp = MRP per jar; selling_price = "Net Amt with GST 18%" per jar. No photos yet (placeholder image).
-- Also sets pieces per case for the matching order SKUs S150-S158, so the packing sheet shows cases.
-- Run in the Supabase project that holds cfp_products and cfp_box_sizes (after 0010).

begin;

insert into public.cfp_products
  (id, name, brand, category, image, alt, mrp, selling_price, description, weight, prep_time, dietary, nutritional, in_stock, featured, label_image, sort_order)
values
  (133, 'Hazelnut Spread with Cocoa', 'Nutgold', 'Dips & Spreads', '/assets/images/no_image.png', 'Nutgold Hazelnut Spread with Cocoa 180 g', 250, 100, 'Hazelnut Spread with Cocoa by Nutgold, 180 g jar. Sold in cases of 48 jars.', '180g', 'Ready to use', array['Vegetarian']::text[], '{"calories": 0, "protein": 0, "carbs": 0, "fat": 0}'::jsonb, true, false, '', 133),
  (134, 'Hazelnut Spread with Cocoa', 'Nutgold', 'Dips & Spreads', '/assets/images/no_image.png', 'Nutgold Hazelnut Spread with Cocoa 360 g', 499, 199.6, 'Hazelnut Spread with Cocoa by Nutgold, 360 g jar. Sold in cases of 24 jars.', '360g', 'Ready to use', array['Vegetarian']::text[], '{"calories": 0, "protein": 0, "carbs": 0, "fat": 0}'::jsonb, true, false, '', 134),
  (135, 'Hazelnut Spread with Cocoa', 'Nutgold', 'Dips & Spreads', '/assets/images/no_image.png', 'Nutgold Hazelnut Spread with Cocoa 720 g', 799, 319.6, 'Hazelnut Spread with Cocoa by Nutgold, 720 g jar. Sold in cases of 12 jars.', '720g', 'Ready to use', array['Vegetarian']::text[], '{"calories": 0, "protein": 0, "carbs": 0, "fat": 0}'::jsonb, true, false, '', 135),
  (136, 'Almond Spread with Cocoa', 'Nutgold', 'Dips & Spreads', '/assets/images/no_image.png', 'Nutgold Almond Spread with Cocoa 180 g', 250, 100, 'Almond Spread with Cocoa by Nutgold, 180 g jar. Sold in cases of 48 jars.', '180g', 'Ready to use', array['Vegetarian']::text[], '{"calories": 0, "protein": 0, "carbs": 0, "fat": 0}'::jsonb, true, false, '', 136),
  (137, 'Almond Spread with Cocoa', 'Nutgold', 'Dips & Spreads', '/assets/images/no_image.png', 'Nutgold Almond Spread with Cocoa 360 g', 499, 199.6, 'Almond Spread with Cocoa by Nutgold, 360 g jar. Sold in cases of 24 jars.', '360g', 'Ready to use', array['Vegetarian']::text[], '{"calories": 0, "protein": 0, "carbs": 0, "fat": 0}'::jsonb, true, false, '', 137),
  (138, 'Almond Spread with Cocoa', 'Nutgold', 'Dips & Spreads', '/assets/images/no_image.png', 'Nutgold Almond Spread with Cocoa 720 g', 799, 319.6, 'Almond Spread with Cocoa by Nutgold, 720 g jar. Sold in cases of 12 jars.', '720g', 'Ready to use', array['Vegetarian']::text[], '{"calories": 0, "protein": 0, "carbs": 0, "fat": 0}'::jsonb, true, false, '', 138),
  (139, 'Cocoa Spread', 'Nutgold', 'Dips & Spreads', '/assets/images/no_image.png', 'Nutgold Cocoa Spread 180 g', 180, 72, 'Cocoa Spread by Nutgold, 180 g jar. Sold in cases of 48 jars.', '180g', 'Ready to use', array['Vegetarian']::text[], '{"calories": 0, "protein": 0, "carbs": 0, "fat": 0}'::jsonb, true, false, '', 139),
  (140, 'Cocoa Spread', 'Nutgold', 'Dips & Spreads', '/assets/images/no_image.png', 'Nutgold Cocoa Spread 360 g', 399, 159.6, 'Cocoa Spread by Nutgold, 360 g jar. Sold in cases of 24 jars.', '360g', 'Ready to use', array['Vegetarian']::text[], '{"calories": 0, "protein": 0, "carbs": 0, "fat": 0}'::jsonb, true, false, '', 140),
  (141, 'Cocoa Spread', 'Nutgold', 'Dips & Spreads', '/assets/images/no_image.png', 'Nutgold Cocoa Spread 720 g', 699, 279.6, 'Cocoa Spread by Nutgold, 720 g jar. Sold in cases of 12 jars.', '720g', 'Ready to use', array['Vegetarian']::text[], '{"calories": 0, "protein": 0, "carbs": 0, "fat": 0}'::jsonb, true, false, '', 141)
on conflict (id) do update set
  name = excluded.name, brand = excluded.brand, category = excluded.category, alt = excluded.alt,
  mrp = excluded.mrp, selling_price = excluded.selling_price, description = excluded.description,
  weight = excluded.weight, sort_order = excluded.sort_order;

select setval(pg_get_serial_sequence('public.cfp_products', 'id'), (select max(id) from public.cfp_products));

insert into public.cfp_box_sizes (sku_code, pieces_per_box) values
  ('S150', 48), ('S151', 24), ('S152', 12),
  ('S153', 48), ('S154', 24), ('S155', 12),
  ('S156', 48), ('S157', 24), ('S158', 12)
on conflict (sku_code) do update set pieces_per_box = excluded.pieces_per_box, updated_at = now();

commit;

-- Check: expect 9 rows each.
-- select id, name, weight, mrp, selling_price from public.cfp_products where brand = 'Nutgold' order by id;
-- select * from public.cfp_box_sizes where sku_code between 'S150' and 'S158' order by sku_code;
