#!/usr/bin/env node
/**
 * CreateMind — database & RLS test harness.
 *
 * Boots an in-memory PGlite (WASM PostgreSQL) instance, installs lightweight
 * shims for the Supabase-managed pieces (auth schema, API roles, extensions),
 * applies every file in supabase/migrations/ in order, mirrors Supabase's
 * default table grants, then executes supabase/tests/rls_tests.sql.
 *
 * The suite fails (non-zero exit) if ANY assertion fails — the same gate that
 * protects the live project. Run with:  npm run test:db
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = join(root, 'supabase', 'migrations');
const testsFile = join(root, 'supabase', 'tests', 'rls_tests.sql');

const info = (msg) => console.log(`\x1b[36m[db-tests]\x1b[0m ${msg}`);
const pass = (msg) => console.log(`\x1b[32m[db-tests]\x1b[0m ${msg}`);
const fail = (msg) => console.error(`\x1b[31m[db-tests]\x1b[0m ${msg}`);

async function exec(db, sql, label) {
  try {
    await db.exec(sql);
  } catch (err) {
    fail(`${label} failed: ${err.message}`);
    throw err;
  }
}

const db = new PGlite();

try {
  /* ------------------------------------------------------------------ *
   * 1. Supabase-equivalent shims
   * ------------------------------------------------------------------ */
  info('booting PGlite…');

  await exec(
    db,
    `
    -- API roles (Supabase provisions these; service_role bypasses RLS)
    do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;

    -- extensions schema (+ pgcrypto when available, otherwise stubs used by
    -- the test fixtures only)
    create schema if not exists extensions;
    `,
    'roles/shims',
  );

  try {
    await db.exec('create extension if not exists pgcrypto with schema extensions;');
    info('pgcrypto available');
  } catch {
    info('pgcrypto unavailable — installing test stubs for crypt()/gen_salt()');
    await exec(
      db,
      `
      create or replace function extensions.gen_salt(p text) returns text
      language sql immutable as $$ select 'test-salt' $$;
      create or replace function extensions.crypt(p text, s text) returns text
      language sql immutable as $$ select p || s $$;
      `,
      'pgcrypto stubs',
    );
  }

  await exec(
    db,
    `
    -- Minimal auth schema (Supabase Auth manages this in the cloud project)
    create schema if not exists auth;

    create table if not exists auth.users (
      instance_id           uuid default '00000000-0000-0000-0000-000000000000',
      id                    uuid primary key,
      aud                   varchar(255) default 'authenticated',
      role                  varchar(255) default 'authenticated',
      email                 varchar(255),
      encrypted_password    varchar(255) default '',
      email_confirmed_at    timestamptz,
      created_at            timestamptz default now(),
      updated_at            timestamptz default now(),
      raw_app_meta_data     jsonb default '{}'::jsonb,
      raw_user_meta_data    jsonb default '{}'::jsonb,
      is_sso_user           boolean not null default false,
      is_anonymous          boolean not null default false
    );

    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(coalesce(
        nullif(current_setting('request.jwt.claim.sub', true), ''),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
      ), '')::uuid;
    $$;

    grant usage on schema auth to public;
    grant execute on all functions in schema auth to public;
    grant select, insert, update, delete on auth.users to postgres;
    `,
    'auth shim',
  );

  /* ------------------------------------------------------------------ *
   * 2. Apply migrations in filename order
   * ------------------------------------------------------------------ */
  const migrations = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  if (migrations.length === 0) throw new Error('no migration files found');

  for (const file of migrations) {
    info(`applying ${file}…`);
    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    await exec(db, sql, file);
    pass(`${file} applied`);
  }

  /* ------------------------------------------------------------------ *
   * 3. Mirror Supabase's default table grants for API roles
   *    (RLS still gates every row; grants only satisfy table-level ACLs)
   * ------------------------------------------------------------------ */
  await exec(
    db,
    `
    grant usage on schema public to anon, authenticated, service_role;
    grant all on all tables in schema public to anon, authenticated, service_role;
    grant all on all sequences in schema public to anon, authenticated, service_role;
    alter default privileges in schema public
      grant all on tables to anon, authenticated, service_role;
    `,
    'grants',
  );
  pass('API-role grants mirrored');

  /* ------------------------------------------------------------------ *
   * 4. Run the RLS / security test suite (hard gate: raises on any FAIL)
   * ------------------------------------------------------------------ */
  info('running supabase/tests/rls_tests.sql…');
  const testSql = readFileSync(testsFile, 'utf8');
  await db.exec(testSql);
  pass('RLS suite executed without assertion failures');

  const results = await db.query(
    'select test_name, status, details from pg_temp._results order by id',
  );
  const rows = results.rows ?? [];
  const failed = rows.filter((r) => r.status === 'FAIL');

  console.log('\n─'.repeat(72));
  for (const r of rows) {
    const mark = r.status === 'PASS' ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m';
    console.log(`${mark}  ${r.test_name}${r.details ? `  — ${r.details}` : ''}`);
  }
  console.log('─'.repeat(72));
  console.log(`passed=${rows.length - failed.length} failed=${failed.length} total=${rows.length}`);

  /* ------------------------------------------------------------------ *
   * 5. Schema/RLS inventory for the audit report
   * ------------------------------------------------------------------ */
  const tables = await db.query(`
    select c.relname as table_name, c.relrowsecurity as rls
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by 1
  `);
  const policies = await db.query(`
    select tablename, policyname, cmd from pg_policies
    where schemaname = 'public' order by tablename, policyname
  `);
  const indexes = await db.query(`
    select tablename, indexname from pg_indexes
    where schemaname = 'public' order by tablename, indexname
  `);

  console.log(`\ntables (${tables.rows.length}):`);
  for (const t of tables.rows) console.log(`  - ${t.table_name}  rls=${t.rls}`);
  console.log(`\npolicies (${policies.rows.length}):`);
  for (const p of policies.rows) console.log(`  - ${p.tablename}: ${p.policyname} [${p.cmd}]`);
  console.log(`\nindexes (${indexes.rows.length}):`);
  for (const i of indexes.rows) console.log(`  - ${i.tablename}.${i.indexname}`);

  if (failed.length > 0) {
    fail(`${failed.length} database test(s) failed`);
    process.exitCode = 1;
  } else {
    pass(`all ${rows.length} database tests passed`);
  }
} catch (err) {
  fail(err.message);
  process.exitCode = 1;
} finally {
  await db.close().catch(() => {});
}
