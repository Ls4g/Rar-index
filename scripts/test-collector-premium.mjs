import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { allowedGalleryTheme, galleryTheme } from "../lib/collectorGalleryTheme.ts";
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

assert.equal(galleryTheme("indigo"), "studio");
assert.equal(galleryTheme("saffron"), "walnut");
assert.equal(galleryTheme("unknown"), "studio");
assert.equal(allowedGalleryTheme("walnut", false), "walnut");
assert.equal(allowedGalleryTheme("tokyo", false), "studio");
assert.equal(allowedGalleryTheme("tokyo", true), "tokyo");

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
