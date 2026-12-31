import fs from 'fs';
import path from 'path';
export async function runMigrations(pool: any) {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const dir = [path.join(process.cwd(), 'database/migrations'), path.join(process.cwd(), '../database/migrations')].find((d) => fs.existsSync(d));
  if (dir === undefined) { console.error('Folder migrasi tidak ditemukan'); return; }
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql') && f.includes('supabase') === false).sort();
  for (const file of files) {
    const done = await pool.query('SELECT name FROM schema_migrations WHERE name = $1', [file]);
    if (done.rows.length) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    const client = await pool.connect();
    try { await client.query('BEGIN'); await client.query(sql); await client.query('INSERT INTO schema_migrations(name) VALUES($1)', [file]); await client.query('COMMIT'); console.log('Migrasi diterapkan:', file); }
    catch (e:any) { await client.query('ROLLBACK'); console.error('Migrasi gagal:', file, e?.message); } finally { client.release(); }
  }
}
