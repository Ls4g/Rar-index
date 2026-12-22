import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { allowedGalleryTheme, cabinetGoal, galleryTheme } from "../lib/collectorGalleryTheme.ts";
import { arrangeCabinet } from "../lib/galleryCabinet.ts";

const root = new URL("../", import.meta.url);
const sql = readFileSync(fileURLToPath(new URL("supabase/migrations/20261102_collector_premium_preview.sql", root)), "utf8");
const db = new PGlite();
await db.exec(`
  create schema auth;
  create role anon;
  create role authenticated;
  create table auth.users (id uuid primary key);
  create table public.collector_profiles (user_id uuid primary key references auth.users(id), username_key text not null);
  create table public.collector_gallery_layouts (user_id uuid primary key references public.collector_profiles(user_id), edition_ids uuid[] not null);
  insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
  insert into public.collector_profiles (user_id, username_key) values
    ('00000000-0000-0000-0000-000000000001', 'shamar'),
    ('00000000-0000-0000-0000-000000000002', 'another');
`);
await db.exec(sql);
await db.exec(sql); // Re-applying the saved migration must not fail or duplicate access.

const access = await db.query("select user_id from public.collector_premium_access");
assert.deepEqual(access.rows.map((row) => row.user_id), ["00000000-0000-0000-0000-000000000001"]);
await db.exec("set role authenticated");
await assert.rejects(db.exec("insert into public.collector_premium_access (user_id) values ('00000000-0000-0000-0000-000000000002')"), /permission denied/);
await db.exec("reset role");
await db.exec(`insert into public.collector_gallery_layouts (user_id, edition_ids) values
  ('00000000-0000-0000-0000-000000000001', '{}'),
  ('00000000-0000-0000-0000-000000000002', '{}');`);
await db.exec("update public.collector_gallery_layouts set gallery_theme='saffron', show_premium_badge=true where user_id='00000000-0000-0000-0000-000000000001'");
await assert.rejects(db.exec("update public.collector_gallery_layouts set gallery_theme='indigo' where user_id='00000000-0000-0000-0000-000000000002'"), /Premium gallery options require preview access/);
await assert.rejects(db.exec("update public.collector_gallery_layouts set show_premium_badge=true where user_id='00000000-0000-0000-0000-000000000002'"), /Premium gallery options require preview access/);
await assert.rejects(db.exec("update public.collector_gallery_layouts set gallery_theme='unknown' where user_id='00000000-0000-0000-0000-000000000001'"), /collector_gallery_theme_choice/);

// 22 Dec 2026: three free finishes, three unlockable ones.
const themes = readFileSync(fileURLToPath(new URL("supabase/migrations/20261222_gallery_free_and_unlockable_themes.sql", root)), "utf8");
await db.exec("update public.collector_gallery_layouts set gallery_theme='studio'"); // 20261218 retired saffron and indigo
await db.exec(themes);
await db.exec(themes);
const setTheme = (user, theme) => db.exec(`update public.collector_gallery_layouts set gallery_theme='${theme}' where user_id='00000000-0000-0000-0000-00000000000${user}'`);
for (const theme of ["studio", "walnut", "museum"]) await setTheme(2, theme);
for (const theme of ["vault", "lacquer", "tokyo"]) {
  await setTheme(1, theme);
  await assert.rejects(setTheme(2, theme), /Premium gallery options require preview access/);
}
await assert.rejects(setTheme(1, "unknown"), /collector_gallery_theme_choice/);
await assert.rejects(db.exec("update public.collector_gallery_layouts set show_premium_badge=true where user_id='00000000-0000-0000-0000-000000000002'"), /Premium gallery options require preview access/);

// 22 Dec 2026: earning Vault, Lacquer and Tokyo from the books on a shelf.
await db.exec(`
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  alter table public.collector_profiles add column shelf_is_public boolean not null default false;
  grant select on public.collector_profiles to anon, authenticated;
  create table public.manga_editions (id uuid primary key default gen_random_uuid(), series text, volume_number text, language text,
    is_verified boolean not null default true, record_kind text not null default 'publication', printing_number integer, printing_of_edition_id uuid);
  create table public.portfolio_holdings (user_id uuid not null, edition_id uuid not null, quantity integer not null default 1, unique (user_id, edition_id));
`);
const unlocks = readFileSync(fileURLToPath(new URL("supabase/migrations/20261223_cabinet_unlocks.sql", root)), "utf8");
await db.exec(unlocks);
await db.exec(unlocks);
const member = "00000000-0000-0000-0000-000000000002";
const list = (series, language, count) => db.exec(`insert into public.manga_editions (series, volume_number, language) select '${series}', n::text, '${language}' from generate_series(1, ${count}) n`);
const own = (series, language, upTo) => db.exec(`insert into public.portfolio_holdings (user_id, edition_id, quantity)
  select '${member}', id, 5 from public.manga_editions where series='${series}' and language='${language}' and volume_number::int <= ${upTo} on conflict do nothing`);
const progress = async () => {
  await db.exec(`set test.uid='${member}'; set role authenticated`);
  try { return (await db.query("select public.my_cabinet_progress() as p")).rows[0].p; } finally { await db.exec("reset role"); }
};
await list("Alpha", "English", 8); await list("Beta", "English", 6); await list("Gamma", "English", 7);
await list("ALPHA!", "Japanese", 3); // RAR lists only part of this run: never "complete"
await list("Short", "English", 5); // under the minimum
await list("Delta", "Japanese", 9);
await own("Alpha", "English", 8); await own("Beta", "English", 5); await own("ALPHA!", "Japanese", 3); await own("Short", "English", 5);
let now = await progress();
assert.deepEqual(now, { books: 21, completeSeries: 1, japanese: 3, japaneseFirstPrints: 0, unlocked: ["vault"] }); // quantity 5 still counts once
await setTheme(2, "vault");
await assert.rejects(setTheme(2, "lacquer"), /has not been unlocked yet/);
await assert.rejects(db.exec(`update public.collector_gallery_layouts set show_premium_badge=true where user_id='${member}'`), /Premium gallery options require preview access/);
await own("Beta", "English", 6); await own("Gamma", "English", 7); await own("Delta", "Japanese", 7);
now = await progress();
assert.deepEqual([now.completeSeries, now.japanese, now.unlocked], [3, 10, ["lacquer", "vault"]]);
await db.exec(`update public.portfolio_holdings set is_first_print=true where edition_id=(select id from public.manga_editions where series='Beta' and volume_number='1')`);
assert.equal((await progress()).unlocked.includes("tokyo"), false); // an English first print does not count
await db.exec(`update public.portfolio_holdings set is_first_print=true where edition_id=(select id from public.manga_editions where series='Delta' and volume_number='1')`);
assert.deepEqual((await progress()).unlocked, ["lacquer", "tokyo", "vault"]);
await db.exec("delete from public.portfolio_holdings");
now = await progress();
assert.deepEqual([now.books, now.unlocked], [0, ["lacquer", "tokyo", "vault"]]); // earned is kept
for (const theme of ["vault", "lacquer", "tokyo"]) await setTheme(2, theme);
await db.exec("set role authenticated");
await assert.rejects(db.exec(`insert into public.collector_cabinet_unlocks (user_id, theme) values ('${member}', 'vault')`), /permission denied/);
await db.exec("reset role; set test.uid=''; set role anon");
await assert.rejects(db.query("select public.my_cabinet_progress()"), /permission denied/);
assert.equal((await db.query("select * from public.collector_cabinet_unlocks")).rows.length, 0); // private shelf
await db.exec("reset role; update public.collector_profiles set shelf_is_public=true; set role anon");
assert.equal((await db.query("select * from public.collector_cabinet_unlocks")).rows.length, 3);
await db.exec("reset role");
const none = { books: 25, completeSeries: 0, japanese: 4, japaneseFirstPrints: 0, unlocked: [] };
assert.equal(cabinetGoal("vault", none).label, "20 of 20 books");
assert.equal(cabinetGoal("tokyo", none).label, "4 of 10 Japanese editions · first print needed");
assert.equal(cabinetGoal("studio", none), null);

assert.equal(galleryTheme("indigo"), "studio");
assert.equal(galleryTheme("saffron"), "walnut");
assert.equal(galleryTheme("unknown"), "studio");
assert.equal(allowedGalleryTheme("walnut", false, []), "walnut");
assert.equal(allowedGalleryTheme("tokyo", false, ["vault"]), "studio");
assert.equal(allowedGalleryTheme("tokyo", true, []), "tokyo");
assert.equal(allowedGalleryTheme("tokyo", false, ["tokyo"]), "tokyo");

// The cabinet must show every chosen book exactly once, and no shelf may overflow.
const single = (id) => ({ kind: "single", id });
const run = (id, volumes) => ({ kind: "run", id, run: { slots: Array.from({ length: volumes }, (_, n) => String(n + 1)) } });
const width = (piece) => piece.kind === "single" ? 1 : piece.run.slots.length > 6 ? 3 : 2;
for (const places of [6, 3]) for (let count = 0; count <= 16; count++) for (const runs of [[], [run("a", 4)], [run("a", 4), run("b", 30), run("c", 2)]]) {
  const pieces = [...Array.from({ length: count }, (_, n) => single(n)), ...runs];
  const { main, sides, shelves } = arrangeCabinet(pieces, places);
  const shown = [main, ...sides, ...shelves.flat()].filter(Boolean);
  assert.equal(shown.length, pieces.length);
  assert.equal(new Set(shown).size, pieces.length);
  if (runs.length) assert.equal(main, runs[0]);
  for (const shelf of shelves) assert.ok(shelf.length && shelf.reduce((sum, piece) => sum + width(piece), 0) <= places);
}
await db.close();
console.log("Collector gallery finish, access and cabinet checks passed.");
