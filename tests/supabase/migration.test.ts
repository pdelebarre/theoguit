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
    expect(sql).toContain('revoke all on public.progress from anon');
    expect(sql).toContain('grant select, insert, update on public.progress to authenticated');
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
    expect(fn).toContain('401');
    expect(fn).toContain('204');
    expect(fn).toContain('405');
  });
});
