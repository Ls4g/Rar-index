// Guards against the Supabase default-privilege gap: a new function in
// `public` gets a direct EXECUTE grant for anon and authenticated, and
// `revoke ... from public` does NOT remove it. Every RPC the app calls through
// the service-role client must be explicitly revoked from anon and
// authenticated in some migration, or anyone holding the public anon key can
// call it directly and skip the staff check in proxy.ts.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const migrationsDir = path.join(root, "supabase/migrations");
const migrations = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()
  .map((f) => fs.readFileSync(path.join(migrationsDir, f), "utf8")).join("\n");

// RPCs that are deliberately callable by public visitors / collectors.
const PUBLIC_RPCS = new Set(["collector_gallery_social_counts"]);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const called = new Map(); // name -> client expression
for (const dir of ["app", "lib", "components"]) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) continue;
  for (const file of walk(abs)) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/(\w+)\s*\.rpc\(\s*["'`](\w+)["'`]/g)) called.set(m[2], `${m[1]} in ${path.relative(root, file)}`);
  }
}
assert.ok(called.size > 10, "expected to find the app's RPC calls");

// Names locked down by the pg_proc DO-block in 20261204_lock_down_staff_rpcs_and_views.sql.
const doBlockNames = new Set();
const arrayMatch = migrations.match(/v_names text\[\] := array\[([\s\S]*?)\];/);
assert.ok(arrayMatch, "lock-down migration DO-block not found");
for (const m of arrayMatch[1].matchAll(/'(\w+)'/g)) doBlockNames.add(m[1]);

function explicitlyRevoked(name) {
  // A single revoke may list several functions: "revoke all on function a(..), b(..) from ...".
  for (const m of migrations.matchAll(/revoke\s+all\s+on\s+function\s+([^;]+?)\s+from\s+([^;]+);/gi)) {
    const targets = [...m[1].matchAll(/public\.(\w+)\s*\(/g)].map((t) => t[1]);
    const roles = m[2].toLowerCase();
    if (targets.includes(name) && roles.includes("anon") && roles.includes("authenticated")) return true;
  }
  return false;
}

const missing = [];
for (const [name, where] of called) {
  if (PUBLIC_RPCS.has(name)) continue;
  if (!doBlockNames.has(name) && !explicitlyRevoked(name)) missing.push(`${name} (${where})`);
}
assert.deepEqual(missing, [], `RPCs callable by anon/authenticated — revoke them explicitly:\n${missing.join("\n")}`);

for (const name of PUBLIC_RPCS) {
  const [, where = ""] = [...called].find(([n]) => n === name) ?? [];
  assert.ok(!where.startsWith("admin "), `${name} is allow-listed as public but is called via the admin client`);
}

// The sale-approval path specifically.
assert.ok(doBlockNames.has("approve_submitted_sale"));
assert.ok(doBlockNames.has("reject_submitted_sale"));

// Staff queue views that read as their owner must not be readable by anon.
for (const view of ["price_review_queue", "edition_readiness"]) {
  assert.match(migrations, new RegExp(`revoke all on public\\.${view} from anon, authenticated;`));
}

console.log(`RPC grant guard passed: ${called.size} RPC call sites checked.`);
