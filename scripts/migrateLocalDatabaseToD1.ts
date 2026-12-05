import Database from 'better-sqlite3';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServerDatabase, type ServerDatabase, type SqlQuery } from '../serverDatabase';

try {
  process.loadEnvFile('.env.local');
} catch {}

const rootDirectory = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const localDatabasePath = path.join(rootDirectory, 'data.db');
const tableNames = ['sectors', 'users', 'employees', 'missions', 'notifications'] as const;
const apply = process.argv.includes('--apply');
const resume = process.argv.includes('--resume');

const getD1Counts = async (database: ServerDatabase) => {
  const counts: Record<string, number> = {};
  for (const table of tableNames) {
    const columns = await database.all<{ name: string }>(`PRAGMA table_info(${table})`);
    if (columns.length === 0) {
      counts[table] = 0;
      continue;
    }
    const row = await database.get<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`);
    counts[table] = Number(row?.count || 0);
  }
  return counts;
};

const formatCounts = (counts: Record<string, number>) =>
  tableNames.map((table) => `${table}=${counts[table] || 0}`).join(', ');

const ensureSchema = async (database: ServerDatabase) => {
  const schema = await readFile(path.join(rootDirectory, 'migrations', '0001_initial_schema.sql'), 'utf8');
  await database.exec(schema);

  for (const migration of [
    'ALTER TABLE users ADD COLUMN sectors TEXT',
    "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'",
    'ALTER TABLE missions ADD COLUMN employee_position TEXT',
    'ALTER TABLE missions ADD COLUMN notes TEXT',
    'ALTER TABLE employees ADD COLUMN address TEXT',
    'ALTER TABLE employees ADD COLUMN gender TEXT',
    'ALTER TABLE employees ADD COLUMN blood_group TEXT',
    'ALTER TABLE employees ADD COLUMN phone TEXT',
    'ALTER TABLE employees ADD COLUMN birth_date TEXT',
    'ALTER TABLE employees ADD COLUMN hire_date TEXT',
    'ALTER TABLE employees ADD COLUMN mission_eligible INTEGER NOT NULL DEFAULT 1',
  ]) {
    try {
      await database.run(migration);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/duplicate column name/i.test(message)) throw error;
    }
  }

  const sectorColumns = await database.all<{ name: string }>('PRAGMA table_info(sectors)');
  if (!sectorColumns.some((column) => column.name === 'id')) {
    await database.exec(`
      CREATE TABLE sectors_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE
      );
      INSERT INTO sectors_new (name) SELECT name FROM sectors;
      DROP TABLE sectors;
      ALTER TABLE sectors_new RENAME TO sectors;
    `);
  }

  const employeeColumns = await database.all<{ name: string }>('PRAGMA table_info(employees)');
  if (!employeeColumns.some((column) => column.name === 'sector_id')) {
    await database.exec('ALTER TABLE employees ADD COLUMN sector_id INTEGER REFERENCES sectors(id)');
  }
};

const main = async () => {
  if (!process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || !process.env.CLOUDFLARE_API_TOKEN?.trim()) {
    throw new Error('Configure CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.local first.');
  }

  const database = await createServerDatabase();
  if (database.mode !== 'cloudflare-d1') {
    throw new Error('The migration target must be Cloudflare D1.');
  }

  const source = new Database(localDatabasePath, { readonly: true, fileMustExist: true });
  try {
    const sourceCounts = Object.fromEntries(tableNames.map((table) => [
      table,
      Number((source.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count),
    ]));
    const targetCounts = await getD1Counts(database);
    const targetHasData = Object.values(targetCounts).some((count) => count > 0);

    console.log(`Source data.db: ${formatCounts(sourceCounts)}`);
    console.log(`Target ${process.env.D1_DATABASE_NAME?.trim() || 'missionpro'}: ${formatCounts(targetCounts)}`);

    if (targetHasData && !resume) {
      if (apply) {
        throw new Error('D1 is not empty. No data was imported; use --resume only if merging missing IDs is intended.');
      }
      console.log('Preview only. Target is populated; import will require the explicit --resume option.');
      return;
    }

    if (!apply) {
      console.log('Preview only. Add --apply to import into an empty D1 database.');
      return;
    }

    await ensureSchema(database);

    const queries: SqlQuery[] = [];
    for (const table of tableNames) {
      const sourceColumns = source.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
      const targetColumns = await database.all<{ name: string }>(`PRAGMA table_info(${table})`);
      const targetColumnNames = new Set(targetColumns.map((column) => column.name));
      const columns = sourceColumns.map((column) => column.name).filter((name) => targetColumnNames.has(name));
      if (columns.length === 0) continue;

      const quotedColumns = columns.map((column) => `"${column}"`).join(', ');
      const placeholders = columns.map(() => '?').join(', ');
      const rows = source.prepare(`SELECT ${quotedColumns} FROM ${table}`).all() as Array<Record<string, unknown>>;
      for (const row of rows) {
        const params = columns.map((column) => {
          const value = row[column];
          return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null
            ? value
            : value === undefined ? null : String(value);
        });
        queries.push({
          sql: `INSERT OR IGNORE INTO ${table} (${quotedColumns}) VALUES (${placeholders})`,
          params,
        });
      }
    }

    for (let index = 0; index < queries.length; index += 25) {
      await database.batch(queries.slice(index, index + 25));
    }

    console.log(`Import complete: ${queries.length} rows submitted. Source data.db was not modified.`);
  } finally {
    source.close();
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});