-- ============================================================
-- seed.sql — development seed data (safe to re-run)
-- Creates 2 customizable blanks, 3 ready-to-wear products,
-- their colors and S–XXL variants with stock.
-- ============================================================

insert into public.categories (slug, name, description, sort_order)
values
  ('tshirts', 'تيشيرتات', 'تيشيرتات قطنية مريحة، جاهزة أو قابلة للتصميم.', 1),
  ('hoodies', 'هوديات', 'هوديات دافئة بخامة عالية الجودة.', 2)
on conflict (slug) do nothing;

insert into public.products
  (slug, kind, garment_type, category_id, title, description, base_price, compare_at_price, is_featured, tags)
select
  v.slug,
  v.kind::public.product_kind,
  v.garment_type::public.garment_type,
  c.id,
  v.title,
  v.description,
  v.base_price,
  v.compare_at_price,
  v.is_featured,
  v.tags
from (values
  ('classic-tshirt-blank', 'blank', 'tshirt', 'tshirts',
   'تيشيرت كلاسيك — قابل للتصميم',
   'تيشيرت قطني 100% بقصّة كلاسيكية مريحة. اختر اللون والمقاس وابدأ بتصميم قطعتك الخاصة في استوديو التصميم.',
   1500, null::integer, true, array['custom', 'tshirt']),

  ('classic-hoodie-blank', 'blank', 'hoodie', 'hoodies',
   'هودي كلاسيك — قابل للتصميم',
   'هودي دافئ بخامة مبطّنة وقياس مريح. أضف تصميمك على الأمام أو الخلف واطبعه بجودة عالية.',
   3200, null::integer, true, array['custom', 'hoodie']),

  ('aleppo-castle-tee', 'ready_made', 'tshirt', 'tshirts',
   'تيشيرت قلعة حلب',
   'طبعة فنية مستوحاة من قلعة حلب على تيشيرت قطني فاخر. تصميم جاهز للارتداء.',
   2200, 2500, true, array['ready', 'tshirt', 'aleppo']),

  ('arabic-calligraphy-tee', 'ready_made', 'tshirt', 'tshirts',
   'تيشيرت خط عربي',
   'تيشيرت بتصميم خط عربي عصري، مثالي للإطلالات اليومية.',
   2400, null::integer, false, array['ready', 'tshirt']),

  ('stylek-essential-hoodie', 'ready_made', 'hoodie', 'hoodies',
   'هودي ستايلك الأساسي',
   'هودي أساسي بشعار ستايلك الصغير على الصدر. بسيط وأنيق لكل الأوقات.',
   3800, null::integer, false, array['ready', 'hoodie'])
) as v(slug, kind, garment_type, category_slug, title, description, base_price, compare_at_price, is_featured, tags)
join public.categories c on c.slug = v.category_slug
on conflict (slug) do nothing;

-- Colors per garment type (applied to all seeded products)
insert into public.product_colors (product_id, name, hex_code, sort_order)
select p.id, v.name, v.hex_code, v.sort_order
from public.products p
join (values
  ('tshirt', 'أبيض', '#FFFFFF', 1),
  ('tshirt', 'أسود', '#111111', 2),
  ('tshirt', 'رمادي فاتح', '#D4D4D8', 3),
  ('tshirt', 'كحلي', '#1E3A5F', 4),
  ('tshirt', 'أخضر زمردي', '#10B981', 5),
  ('hoodie', 'أبيض', '#FFFFFF', 1),
  ('hoodie', 'أسود', '#111111', 2),
  ('hoodie', 'رمادي فاتح', '#D4D4D8', 3),
  ('hoodie', 'كحلي', '#1E3A5F', 4)
) as v(garment, name, hex_code, sort_order)
  on v.garment = p.garment_type::text
where p.slug in (
  'classic-tshirt-blank',
  'classic-hoodie-blank',
  'aleppo-castle-tee',
  'arabic-calligraphy-tee',
  'stylek-essential-hoodie'
)
on conflict (product_id, name) do nothing;

-- One variant per color × size, with a deterministic SKU
insert into public.product_variants (product_id, color_id, size, sku, stock_quantity)
select
  pc.product_id,
  pc.id,
  s.size::public.apparel_size,
  'STK-' || upper(substr(md5(pc.product_id::text || pc.id::text || s.size), 1, 10)),
  case when s.size in ('XXL', 'XXXL') then 12 else 20 end
from public.product_colors pc
join public.products p on p.id = pc.product_id
cross join (values ('S'), ('M'), ('L'), ('XL'), ('XXL')) as s(size)
where p.slug in (
  'classic-tshirt-blank',
  'classic-hoodie-blank',
  'aleppo-castle-tee',
  'arabic-calligraphy-tee',
  'stylek-essential-hoodie'
)
on conflict (product_id, color_id, size) do nothing;
