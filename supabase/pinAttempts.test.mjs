// Run: npm test. Runs the pin_attempts section of schema.sql on an in-memory Postgres (PGlite).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
const start = schema.indexOf("-- pin_attempts: per-IP rate limit");
const sql = schema.slice(schema.lastIndexOf("-- ---", start));

const db = new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role;");
await db.exec(sql);
await db.exec(sql); // schema.sql must stay safe to re-run

const begin = async (ip) => (await db.query("select * from public.begin_pin_attempt($1)", [ip])).rows[0];
const one = async (q, p) => (await db.query(q, p)).rows[0];

test("attempts from one IP count up; other IPs are independent", async () => {
  for (let i = 1; i <= 11; i++) assert.equal((await begin("1.1.1.1")).recent_count, i);
  assert.equal((await begin("2.2.2.2")).recent_count, 1);
});

test("a correct PIN's deleted attempt no longer counts", async () => {
  const a = await begin("3.3.3.3");
  await db.query("delete from public.pin_attempts where id = $1", [a.attempt_id]);
  assert.equal((await begin("3.3.3.3")).recent_count, 1);
});

test("only the last 15 minutes count; rows older than 1 day are purged", async () => {
  await db.exec(`insert into public.pin_attempts (ip, created_at) values
    ('4.4.4.4', now() - interval '20 minutes'), ('4.4.4.4', now() - interval '2 days')`);
  assert.equal((await begin("4.4.4.4")).recent_count, 1);
  assert.equal((await one("select count(*)::int c from public.pin_attempts where ip = '4.4.4.4'")).c, 2);
});

test("only service_role can run it; table has RLS and no policies", async () => {
  const can = async (r) => (await one("select has_function_privilege($1, 'public.begin_pin_attempt(text)', 'execute') ok", [r])).ok;
  assert.equal(await can("anon"), false);
  assert.equal(await can("authenticated"), false);
  assert.equal(await can("service_role"), true);
  assert.equal((await one("select relrowsecurity r from pg_class where relname = 'pin_attempts'")).r, true);
  assert.equal((await one("select count(*)::int c from pg_policies where tablename = 'pin_attempts'")).c, 0);
});
