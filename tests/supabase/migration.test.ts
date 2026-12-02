import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(resolve(__dirname, '../../supabase/migrations/0001_progress.sql'), 'utf8');
const fn = readFileSync(resolve(__dirname, '../../supabase/functions/delete-account/index.ts'), 'utf8');

describe('0001_progress.sql', () => {
  it('enables RLS and cascades from auth.users', () => {
    expect(sql).toContain('enable row level security');
    expect(sql).toContain('on delete cascade');
  });

  it.each(['progress_select_own', 'progress_insert_own', 'progress_update_own'])('defines policy %s', (name) => {
    const m = new RegExp(`create policy ${name}[\\s\\S]*?;`).exec(sql);
    expect(m).not.toBeNull();
    expect(m![0]).toContain('auth.uid() = user_id');
    expect(m![0]).toContain('to authenticated');
  });

  it('has no delete policy and no anon access', () => {
    expect(sql).not.toContain('for delete');
    expect(sql).not.toMatch(/for all/i);
    expect(sql).not.toMatch(/grant[^;]*delete/i);
    const revoke = sql.indexOf('revoke all on public.progress from public, anon, authenticated');
    const grant = sql.indexOf('grant select, insert, update on public.progress to authenticated');
    expect(revoke).toBeGreaterThanOrEqual(0);
    expect(grant).toBeGreaterThan(revoke);
  });

  it('constrains state and version and touches updated_at', () => {
    expect(sql).toContain('check (pg_column_size(state) < 1000000)');
    expect(sql).toContain('check (version = 1)');
    expect(sql).toMatch(/before update on public\.progress/);
  });
});

describe('delete-account function', () => {
  it('reads the service role key only via Deno.env.get', () => {
    const uses = fn.match(/SUPABASE_SERVICE_ROLE_KEY/g) ?? [];
    expect(uses.length).toBeGreaterThan(0);
    expect(fn.match(/Deno\.env\.get\('SUPABASE_SERVICE_ROLE_KEY'\)/g)?.length).toBe(uses.length);
  });

  it('handles CORS preflight and returns 204 and 401', () => {
    expect(fn).toContain("'OPTIONS'");
    expect(fn).toContain('ALLOWED_ORIGINS');
    expect(fn).toContain('status: 401');
    expect(fn).toContain('status: 204');
    expect(fn).toContain('status: 405');
    expect(fn).toContain('status: 500');
    expect(fn).toContain('Access-Control-Max-Age');
  });

  it('verifies the user before touching the service role key', () => {
    expect(fn.indexOf('auth.getUser')).toBeGreaterThan(-1);
    expect(fn.indexOf('auth.getUser')).toBeLessThan(fn.indexOf('SUPABASE_SERVICE_ROLE_KEY'));
  });
});
