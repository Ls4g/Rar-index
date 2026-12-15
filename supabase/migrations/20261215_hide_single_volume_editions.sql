-- Record of a live data change, applied 15 Dec 2026 in the Supabase SQL editor.
--
-- Staff hid 23 single-volume editions (vol 1 only, no verified sales) that were
-- added too early. Hidden = is_verified false: out of browse, search, the
-- homepage and series pages. Nothing is deleted; to bring any back, set
-- is_verified = true for its id.
--   Japanese: 3x3 Eyes, Ace of Diamond, Black Butler, Bloom Into You, Blue Lock,
--   Boys Over Flowers, Chibi Maruko-chan, Cooking Papa, Crest of the Royal Family,
--   Dear Boys, H2, Kosaku Shima, Kyo Kara Ore Wa!!, Major, Minami no Teio,
--   Shura no Mon, Super Radical Gag Family, The Silent Service,
--   Toilet-Bound Hanako-kun, Welcome to Demon School! Iruma-kun
--   English: Black Butler, Toilet-Bound Hanako-kun, Welcome to Demon School! Iruma-kun
--   (Bloom Into You English was kept: it has 3 verified sales.)
update public.manga_editions set is_verified = false, updated_at = now()
where id in (
  '0fcb57c6-9f98-4ec3-8227-cf7b1076674b'::uuid,
  '204151a4-6c51-4f7d-9b15-1ecf6a85f3e3'::uuid,
  '281c7fce-6f88-4a64-9ddf-087c5403d3bf'::uuid,
  '290f3e33-2761-41e4-9094-3176c37eda66'::uuid,
  '29646499-8e43-44b0-a3bd-f3ca81aca06c'::uuid,
  '29d1c2ee-fbf4-410d-adb3-95a5e66ddb3f'::uuid,
  '2a16736a-548e-4005-a720-0c4c01f3114e'::uuid,
  '492338a2-20b3-470b-9bb8-4eb4942cd40a'::uuid,
  '536a05a8-a369-4698-9916-4e88f6d6c736'::uuid,
  '610db903-66a9-49b5-b2c8-6dc38470b090'::uuid,
  '63de45fa-0a4a-4a9e-b0cc-1f32dc052c9f'::uuid,
  '6cbb1ec5-5cef-4b36-b887-87decaa37243'::uuid,
  '852e57bf-730a-49d0-9026-78169306c009'::uuid,
  '88b1c6d9-92c4-4422-b3b4-a67cf94c9551'::uuid,
  '8e43e919-2c20-41ae-a15b-796bc7426d7b'::uuid,
  '92036b2c-a5f4-404d-8b54-8ab7f3f7d445'::uuid,
  '9679c863-7046-4eb9-ae33-0162871522d8'::uuid,
  'ab3e9e5f-0d5e-4dc0-9f91-04669bdf2026'::uuid,
  'bfd9239f-6551-4b91-b637-568051f4ae18'::uuid,
  'cbd063d9-5546-4a58-8b11-e66799d5992a'::uuid,
  'd6a6405e-f257-4526-bdab-9ea77c28116a'::uuid,
  'f6fcda42-32c5-477a-89b4-cd790a66b7ec'::uuid,
  'fde41120-d1d1-4213-b2ed-9a68976cc137'::uuid
);
