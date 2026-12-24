-- Record of a live data change, applied 24 Dec 2026 at Shamar's request.
-- One Piece Japanese vol 1 (Shueisha, 9784088725093, publication record) had
-- edition_statement 'Jump Comics' while vols 2+ of the same edition had none,
-- so collector galleries treated vol 1 as a different edition and split it
-- from vols 2-3. Cleared to match the rest (every other Shueisha Japanese
-- edition on RAR leaves it empty). Sales, holdings and the separate
-- 1997 first-printing print_run record are untouched.
update public.manga_editions set edition_statement = null, updated_at = now()
where id = '9e28c5a9-fe72-47a6-a6fb-b99304885ee3' and edition_statement = 'Jump Comics';
