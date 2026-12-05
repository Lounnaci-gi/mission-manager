import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServerDatabase, type ServerDatabase } from '../serverDatabase';

try {
  process.loadEnvFile('.env.local');
} catch {}

const rootDirectory = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const localDatabasePath = path.join(rootDirectory, 'data.db');
const apply = process.argv.includes('--apply');
const legacyEmployeesTable = 'missionpro_legacy_employees';
const legacyMissionsTable = 'missionpro_legacy_missions';

const getColumns = (database: ServerDatabase, table: string) =>
  database.all<{ name: string }>(`PRAGMA table_info(${table})`);

const getCount = async (database: ServerDatabase, table: string) => {
  const columns = await getColumns(database, table);
  if (columns.length === 0) return 0;
  const row = await database.get<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`);
  return Number(row?.count || 0);
};

const main = async () => {
  if (!process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || !process.env.CLOUDFLARE_API_TOKEN?.trim()) {
    throw new Error('Configure CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.local first.');
  }

  const database = await createServerDatabase(localDatabasePath, { d1TablePrefix: '' });
  if (database.mode !== 'cloudflare-d1') {
    throw new Error('The schema migration target must be Cloudflare D1.');
  }

  const tables = [
    'users', 'sectors', 'employees', 'missions', 'notifications',
    'mm_users', 'mm_sectors', 'mm_employees', 'mm_missions', 'mm_notifications',
  ];
  const counts = Object.fromEntries(await Promise.all(
    tables.map(async (table) => [table, await getCount(database, table)] as const),
  ));
  console.log(`missionpro schema: ${tables.map((table) => `${table}=${counts[table]}`).join(', ')}`);

  const employeesColumns = await getColumns(database, 'employees');
  if (employeesColumns.some((column) => column.name === 'name')) {
    console.log('The standard employees table already matches the application schema. No changes made.');
    return;
  }

  const legacyEmployeesExists = (await getColumns(database, legacyEmployeesTable)).length > 0;
  const legacyMissionsExists = (await getColumns(database, legacyMissionsTable)).length > 0;
  if (legacyEmployeesExists || legacyMissionsExists) {
    throw new Error('Legacy archive tables already exist; refusing to run the promotion again.');
  }

  if (counts.employees !== 0 || counts.missions !== 0) {
    throw new Error('The incompatible employees and missions tables must be empty before promotion. No changes made.');
  }
  if (counts.mm_users === 0 || counts.mm_sectors === 0 || counts.mm_employees === 0 || counts.mm_missions === 0) {
    throw new Error('The complete mm_* application dataset is required before promotion. No changes made.');
  }

  const mismatchedSectors = await database.get<{ count: number }>(`
    SELECT COUNT(*) AS count
    FROM mm_sectors AS source
    LEFT JOIN sectors AS target ON target.id = source.id AND target.name = source.name
    WHERE target.id IS NULL
  `);
  const mismatchedUsers = await database.get<{ count: number }>(`
    SELECT COUNT(*) AS count
    FROM mm_users AS source
    LEFT JOIN users AS target
      ON target.id = source.id
      AND target.email = source.email
      AND target.password = source.password
      AND target.sectors = source.sectors
      AND target.role = source.role
    WHERE target.id IS NULL
  `);
  const invalidEmployeeSectors = await database.get<{ count: number }>(`
    SELECT COUNT(*) AS count
    FROM mm_employees AS employee
    LEFT JOIN sectors ON sectors.id = employee.sector_id
    WHERE employee.sector_id IS NOT NULL AND sectors.id IS NULL
  `);
  const invalidMissionEmployees = await database.get<{ count: number }>(`
    SELECT COUNT(*) AS count
    FROM mm_missions AS mission
    LEFT JOIN mm_employees AS employee ON employee.id = mission.employee_id
    WHERE mission.employee_id IS NOT NULL AND employee.id IS NULL
  `);

  if (mismatchedSectors?.count || mismatchedUsers?.count || invalidEmployeeSectors?.count || invalidMissionEmployees?.count) {
    throw new Error('Source rows or foreign-key references do not match. No changes made.');
  }

  if (!apply) {
    console.log(`Preview only. Add --apply to archive the empty legacy tables and promote ${counts.mm_employees} employees and ${counts.mm_missions} missions.`);
    return;
  }

  await database.batch([
    { sql: `ALTER TABLE employees RENAME TO ${legacyEmployeesTable}` },
    { sql: `ALTER TABLE missions RENAME TO ${legacyMissionsTable}` },
    {
      sql: `CREATE TABLE employees (
        id TEXT PRIMARY KEY,
        name TEXT,
        position TEXT,
        sector_id INTEGER,
        email TEXT,
        avatar TEXT,
        address TEXT,
        gender TEXT,
        blood_group TEXT,
        phone TEXT,
        birth_date TEXT,
        hire_date TEXT,
        mission_eligible INTEGER NOT NULL DEFAULT 1,
        status TEXT DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(sector_id) REFERENCES sectors(id)
      )`,
    },
    {
      sql: `CREATE TABLE missions (
        id TEXT PRIMARY KEY,
        employee_id TEXT,
        employee_name TEXT,
        employee_position TEXT,
        type TEXT,
        nature TEXT,
        locations TEXT,
        transport_mode TEXT,
        start_date TEXT,
        end_date TEXT,
        is_indefinite INTEGER DEFAULT 0,
        status TEXT,
        reference TEXT,
        notes TEXT,
        created_at TEXT,
        FOREIGN KEY(employee_id) REFERENCES employees(id)
      )`,
    },
    {
      sql: `INSERT INTO employees (
        id, name, position, sector_id, email, avatar, address, gender, blood_group,
        phone, birth_date, hire_date, mission_eligible, status, created_at
      ) SELECT
        id, name, position, sector_id, email, avatar, address, gender, blood_group,
        phone, birth_date, hire_date, mission_eligible, status, created_at
      FROM mm_employees`,
    },
    {
      sql: `INSERT INTO missions (
        id, employee_id, employee_name, employee_position, type, nature, locations,
        transport_mode, start_date, end_date, is_indefinite, status, reference, notes, created_at
      ) SELECT
        id, employee_id, employee_name, employee_position, type, nature, locations,
        transport_mode, start_date, end_date, is_indefinite, status, reference, notes, created_at
      FROM mm_missions`,
    },
    {
      sql: `INSERT OR IGNORE INTO notifications (id, user_id, title, message, type, is_read, created_at, mission_id)
        SELECT id, user_id, title, message, type, is_read, created_at, mission_id FROM mm_notifications`,
    },
    { sql: "CREATE UNIQUE INDEX IF NOT EXISTS users_single_admin_idx ON users(role) WHERE role = 'admin'" },
  ]);

  const finalEmployees = await getCount(database, 'employees');
  const finalMissions = await getCount(database, 'missions');
  if (finalEmployees !== counts.mm_employees || finalMissions !== counts.mm_missions) {
    throw new Error(`Promotion count mismatch: employees=${finalEmployees}, missions=${finalMissions}.`);
  }

  console.log(`Schema promoted. Active tables now contain employees=${finalEmployees}, missions=${finalMissions}. Legacy tables and mm_* copies remain as rollback backups.`);
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});