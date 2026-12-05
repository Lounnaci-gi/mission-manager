import Database from 'better-sqlite3';

type SqlValue = string | number | boolean | null | undefined;
type SqlParameters = SqlValue[];

export interface SqlQuery {
  sql: string;
  params?: SqlParameters;
}

interface RunResult {
  changes: number;
  lastInsertRowid?: number | bigint;
}

interface QueryResult {
  results?: Record<string, unknown>[];
  success?: boolean;
  meta?: {
    changes?: number;
    last_row_id?: number;
  };
}

interface D1ApiResponse {
  success?: boolean;
  errors?: Array<{ message?: string }>;
  result?: QueryResult[];
}

interface D1DatabaseListResponse {
  success?: boolean;
  errors?: Array<{ message?: string }>;
  result?: Array<{ uuid: string; name: string }>;
  result_info?: { total_pages?: number };
}

export interface ServerDatabase {
  readonly mode: 'sqlite' | 'cloudflare-d1';
  prepare(sql: string): {
    get<T>(...params: SqlParameters): Promise<T | undefined>;
    all<T>(...params: SqlParameters): Promise<T[]>;
    run(...params: SqlParameters): Promise<RunResult>;
  };
  exec(sql: string): Promise<void>;
  get<T>(sql: string, ...params: SqlParameters): Promise<T | undefined>;
  all<T>(sql: string, ...params: SqlParameters): Promise<T[]>;
  run(sql: string, ...params: SqlParameters): Promise<RunResult>;
  batch(queries: SqlQuery[]): Promise<RunResult[]>;
}

export interface ServerDatabaseOptions {
  d1TablePrefix?: string;
}

const normalizeParameters = (params: SqlParameters) => params.map((value) => {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
});

const namespaceD1Tables = (sql: string, tablePrefix: string) => {
  if (!tablePrefix) return sql;

  const appTables = '(users|sectors|employees|missions|notifications)';
  return sql
    .replace(new RegExp(`\\b(PRAGMA\\s+table_info\\s*\\(\\s*)${appTables}(\\s*\\))`, 'gi'), (_match, before, table, after) => `${before}${tablePrefix}${table}${after}`)
    .replace(new RegExp(`\\b(FROM|JOIN|INTO|UPDATE|REFERENCES)\\s+${appTables}\\b`, 'gi'), (_match, keyword, table) => `${keyword} ${tablePrefix}${table}`)
    .replace(new RegExp(`\\b(TABLE\\s+(?:(?:IF\\s+(?:NOT\\s+)?EXISTS)\\s+)?)${appTables}\\b`, 'gi'), (_match, before, table) => `${before}${tablePrefix}${table}`)
    .replace(new RegExp(`\\bON\\s+${appTables}(\\s*\\()`, 'gi'), (_match, table, after) => `ON ${tablePrefix}${table}${after}`);
};

class LocalSqliteDatabase implements ServerDatabase {
  readonly mode = 'sqlite' as const;
  private readonly database: InstanceType<typeof Database>;

  constructor(path: string) {
    this.database = new Database(path);
  }

  prepare(sql: string) {
    return {
      get: <T>(...params: SqlParameters) => this.get<T>(sql, ...params),
      all: <T>(...params: SqlParameters) => this.all<T>(sql, ...params),
      run: (...params: SqlParameters) => this.run(sql, ...params),
    };
  }

  async exec(sql: string) {
    this.database.exec(sql);
  }

  async get<T>(sql: string, ...params: SqlParameters): Promise<T | undefined> {
    return this.database.prepare(sql).get(...normalizeParameters(params)) as T | undefined;
  }

  async all<T>(sql: string, ...params: SqlParameters): Promise<T[]> {
    return this.database.prepare(sql).all(...normalizeParameters(params)) as T[];
  }

  async run(sql: string, ...params: SqlParameters): Promise<RunResult> {
    const result = this.database.prepare(sql).run(...normalizeParameters(params));
    return { changes: result.changes, lastInsertRowid: result.lastInsertRowid };
  }

  async batch(queries: SqlQuery[]): Promise<RunResult[]> {
    const transaction = this.database.transaction(() => queries.map(({ sql, params = [] }) => {
      const result = this.database.prepare(sql).run(...normalizeParameters(params));
      return { changes: result.changes, lastInsertRowid: result.lastInsertRowid };
    }));
    return transaction.immediate();
  }
}

class CloudflareD1RestDatabase implements ServerDatabase {
  readonly mode = 'cloudflare-d1' as const;
  private readonly endpoint: string;

  constructor(accountId: string, databaseId: string, private readonly apiToken: string, private readonly tablePrefix: string) {
    this.endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/d1/database/${encodeURIComponent(databaseId)}/query`;
  }

  prepare(sql: string) {
    return {
      get: <T>(...params: SqlParameters) => this.get<T>(sql, ...params),
      all: <T>(...params: SqlParameters) => this.all<T>(sql, ...params),
      run: (...params: SqlParameters) => this.run(sql, ...params),
    };
  }

  private async request(body: { sql: string; params?: unknown[] } | { batch: Array<{ sql: string; params?: unknown[] }> }) {
    const namespacedBody = 'sql' in body
      ? { ...body, sql: namespaceD1Tables(body.sql, this.tablePrefix) }
      : { batch: body.batch.map((query) => ({ ...query, sql: namespaceD1Tables(query.sql, this.tablePrefix) })) };
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(namespacedBody),
    });
    const data = await response.json() as D1ApiResponse;
    const failedResult = data.result?.find((result) => result.success === false);

    if (!response.ok || !data.success || failedResult) {
      const message = data.errors?.map((error) => error.message).filter(Boolean).join('; ')
        || 'Cloudflare D1 request failed';
      throw new Error(message);
    }
    return data.result || [];
  }

  async exec(sql: string) {
    for (const statement of sql.split(';').map((part) => part.trim()).filter(Boolean)) {
      await this.request({ sql: statement });
    }
  }

  async get<T>(sql: string, ...params: SqlParameters): Promise<T | undefined> {
    const [result] = await this.request({ sql, params: normalizeParameters(params) });
    return result?.results?.[0] as T | undefined;
  }

  async all<T>(sql: string, ...params: SqlParameters): Promise<T[]> {
    const [result] = await this.request({ sql, params: normalizeParameters(params) });
    return (result?.results || []) as T[];
  }

  async run(sql: string, ...params: SqlParameters): Promise<RunResult> {
    const [result] = await this.request({ sql, params: normalizeParameters(params) });
    return {
      changes: result?.meta?.changes || 0,
      lastInsertRowid: result?.meta?.last_row_id,
    };
  }

  async batch(queries: SqlQuery[]): Promise<RunResult[]> {
    const results = await this.request({
      batch: queries.map(({ sql, params = [] }) => ({ sql, params: normalizeParameters(params) })),
    });
    return results.map((result) => ({
      changes: result.meta?.changes || 0,
      lastInsertRowid: result.meta?.last_row_id,
    }));
  }
}

const findD1DatabaseId = async (accountId: string, apiToken: string, databaseName: string) => {
  const databases: Array<{ uuid: string; name: string }> = [];
  let page = 1;
  let totalPages = 1;

  do {
    const url = new URL(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/d1/database`);
    url.searchParams.set('page', String(page));
    url.searchParams.set('per_page', '100');

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${apiToken}` },
    });
    const data = await response.json() as D1DatabaseListResponse;
    if (!response.ok || !data.success) {
      const message = data.errors?.map((error) => error.message).filter(Boolean).join('; ')
        || 'Unable to list Cloudflare D1 databases';
      throw new Error(message);
    }

    databases.push(...(data.result || []));
    totalPages = data.result_info?.total_pages || 1;
    page += 1;
  } while (page <= totalPages);

  const matches = databases.filter((database) => database.name === databaseName);
  if (matches.length !== 1) {
    throw new Error(matches.length === 0
      ? `Cloudflare D1 database "${databaseName}" was not found in this account.`
      : `Multiple Cloudflare D1 databases named "${databaseName}" were found; set D1_DATABASE_ID to select one.`);
  }

  return matches[0].uuid;
};

export const createServerDatabase = async (
  localDatabasePath: string,
  options: ServerDatabaseOptions = {},
): Promise<ServerDatabase> => {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  const databaseId = process.env.D1_DATABASE_ID?.trim();
  const databaseName = process.env.D1_DATABASE_NAME?.trim() || 'missionpro';
  const configuredValues = [accountId, apiToken].filter(Boolean).length;

  if (configuredValues > 0 && configuredValues < 2) {
    throw new Error('D1 requires both CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.');
  }

  if (accountId && apiToken) {
    const resolvedDatabaseId = databaseId || await findD1DatabaseId(accountId, apiToken, databaseName);
    const tablePrefix = options.d1TablePrefix ?? '';
    if (tablePrefix && !/^[a-z][a-z0-9_]*$/i.test(tablePrefix)) {
      throw new Error('D1 table prefix must contain only letters, numbers, and underscores.');
    }
    return new CloudflareD1RestDatabase(accountId, resolvedDatabaseId, apiToken, tablePrefix);
  }

  return new LocalSqliteDatabase(localDatabasePath);
};