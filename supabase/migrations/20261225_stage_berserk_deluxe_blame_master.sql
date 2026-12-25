-- Record of a live data change, applied 25 Dec 2026 at Shamar's request.
-- Staged for human Catalogue review (pending_review):
--   Berserk Deluxe Edition, Dark Horse Comics hardcover, vols 1-14 (complete;
--   each collects three regular volumes, vol 14 collects 40-41 plus the
--   Official Guidebook).
--   BLAME! Master Edition, Vertical, vols 1-6 (complete).
-- ISBN-13 and on-sale date from Penguin Random House's product data for each
-- book (PRH distributes both publishers). PRH's on-sale dates are bookstore
-- dates and can differ from comic-shop dates (e.g. Deluxe vol 1). Check
-- digits verified; no gaps. Series kept as 'Berserk' / 'BLAME!' so the
-- editions sit with their series; publisher and format keep them apart from
-- the regular paperbacks. No covers.
with s as (select id from public.sources where name = 'Penguin Random House' limit 1),
v(series, title, vol, author, publisher, fmt, isbn, rel, url, note) as (values
  ('Berserk', 'Berserk Deluxe Edition, Vol. 1', '1', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506711980', date '2019-03-26', 'https://www.penguinrandomhouse.com/search/site?q=9781506711980', 'Deluxe Edition hardcover (collects vols 1-3).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 2', '2', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506711997', date '2019-07-09', 'https://www.penguinrandomhouse.com/search/site?q=9781506711997', 'Deluxe Edition hardcover (collects vols 4-6).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 3', '3', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506712000', date '2019-11-05', 'https://www.penguinrandomhouse.com/search/site?q=9781506712000', 'Deluxe Edition hardcover (collects vols 7-9).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 4', '4', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506715216', date '2020-03-10', 'https://www.penguinrandomhouse.com/search/site?q=9781506715216', 'Deluxe Edition hardcover (collects vols 10-12).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 5', '5', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506715223', date '2020-07-07', 'https://www.penguinrandomhouse.com/search/site?q=9781506715223', 'Deluxe Edition hardcover (collects vols 13-15).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 6', '6', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506715230', date '2020-11-24', 'https://www.penguinrandomhouse.com/search/site?q=9781506715230', 'Deluxe Edition hardcover (collects vols 16-18).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 7', '7', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506717906', date '2021-03-09', 'https://www.penguinrandomhouse.com/search/site?q=9781506717906', 'Deluxe Edition hardcover (collects vols 19-21).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 8', '8', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506717913', date '2021-08-31', 'https://www.penguinrandomhouse.com/search/site?q=9781506717913', 'Deluxe Edition hardcover (collects vols 22-24).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 9', '9', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506717920', date '2021-11-23', 'https://www.penguinrandomhouse.com/search/site?q=9781506717920', 'Deluxe Edition hardcover (collects vols 25-27).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 10', '10', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506727547', date '2022-03-08', 'https://www.penguinrandomhouse.com/search/site?q=9781506727547', 'Deluxe Edition hardcover (collects vols 28-30).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 11', '11', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506727554', date '2022-07-26', 'https://www.penguinrandomhouse.com/search/site?q=9781506727554', 'Deluxe Edition hardcover (collects vols 31-33).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 12', '12', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506727561', date '2022-12-27', 'https://www.penguinrandomhouse.com/search/site?q=9781506727561', 'Deluxe Edition hardcover (collects vols 34-36).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 13', '13', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506727578', date '2023-03-21', 'https://www.penguinrandomhouse.com/search/site?q=9781506727578', 'Deluxe Edition hardcover (collects vols 37-39).'),
  ('Berserk', 'Berserk Deluxe Edition, Vol. 14', '14', 'Kentaro Miura', 'Dark Horse Comics', 'Hardcover', '9781506741062', date '2023-11-21', 'https://www.penguinrandomhouse.com/search/site?q=9781506741062', 'Deluxe Edition hardcover (collects vols 40-41 and the Berserk Official Guidebook).'),
  ('BLAME!', 'BLAME! Master Edition, Vol. 1', '1', 'Tsutomu Nihei', 'Vertical', 'Paperback', '9781942993773', date '2016-09-13', 'https://www.penguinrandomhouse.com/search/site?q=9781942993773', 'Master Edition (large-format collected edition).'),
  ('BLAME!', 'BLAME! Master Edition, Vol. 2', '2', 'Tsutomu Nihei', 'Vertical', 'Paperback', '9781942993780', date '2016-12-13', 'https://www.penguinrandomhouse.com/search/site?q=9781942993780', 'Master Edition (large-format collected edition).'),
  ('BLAME!', 'BLAME! Master Edition, Vol. 3', '3', 'Tsutomu Nihei', 'Vertical', 'Paperback', '9781942993797', date '2017-03-21', 'https://www.penguinrandomhouse.com/search/site?q=9781942993797', 'Master Edition (large-format collected edition).'),
  ('BLAME!', 'BLAME! Master Edition, Vol. 4', '4', 'Tsutomu Nihei', 'Vertical', 'Paperback', '9781942993803', date '2017-06-27', 'https://www.penguinrandomhouse.com/search/site?q=9781942993803', 'Master Edition (large-format collected edition).'),
  ('BLAME!', 'BLAME! Master Edition, Vol. 5', '5', 'Tsutomu Nihei', 'Vertical', 'Paperback', '9781942993810', date '2017-09-12', 'https://www.penguinrandomhouse.com/search/site?q=9781942993810', 'Master Edition (large-format collected edition).'),
  ('BLAME!', 'BLAME! Master Edition, Vol. 6', '6', 'Tsutomu Nihei', 'Vertical', 'Paperback', '9781942993827', date '2017-12-12', 'https://www.penguinrandomhouse.com/search/site?q=9781942993827', 'Master Edition (large-format collected edition).'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'prh-' || v.isbn, v.url,
  jsonb_build_object('human_readable_url', v.url, 'human_readable_url_label', 'Penguin Random House (exact ISBN)', 'source_note', 'ISBN and on-sale date from Penguin Random House product data, 25 Dec 2026',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', v.note || ' Cover not set.')),
  'edition_candidate', v.title, v.series, v.vol, v.author, v.publisher, 'English', v.isbn, v.rel, v.fmt, 'pending_review'
from v
where not exists (select 1 from public.manga_editions e where e.isbn_13 = v.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = v.isbn);
