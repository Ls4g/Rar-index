-- Record of a live data change, applied 14 Dec 2026 at Shamar's request.
-- Two English VIZ covers pointed at shop.viz.com "white-" product images,
-- which are square with white bars either side of the cover, so the book
-- showed white borders. A check of every cover on /browse (691 loaded) found
-- only these two with a non-book shape. Both now use VIZ's own unpadded
-- product image (the source 354 other VIZ covers already use), checked by eye.
update public.manga_editions set cover_image_url = case id
  when 'f17a34c8-043e-4668-b429-07319bfcb135' then 'https://dw9to29mmj727.cloudfront.net/products/1974700526.jpg'
  when '643fe5f5-82f6-4440-a944-ba0f6c656154' then 'https://dw9to29mmj727.cloudfront.net/products/1974747247.jpg' end
where id in ('f17a34c8-043e-4668-b429-07319bfcb135', '643fe5f5-82f6-4440-a944-ba0f6c656154')
  and cover_image_url like 'https://shop.viz.com/cdn/shop/files/white-%';
