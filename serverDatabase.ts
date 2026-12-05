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
  readonly mode: 'cloudflare-d1';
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

export const splitSqlStatements = (sql: string) => {
  const statements: string[] = [];
  let current = '';
  let token = '';
  let state: 'normal' | 'single' | 'double' | 'backtick' | 'bracket' | 'line-comment' | 'block-comment' = 'normal';
  let statementTokens: string[] = [];
  let isTrigger = false;
  let triggerDepth = 0;
  let caseDepth = 0;

  const flushToken = () => {
    if (!token) return;
    const word = token.toLowerCase();
    statementTokens.push(word);
    if (statementTokens[0] === 'create' && (
      statementTokens[1] === 'trigger'
      || (['temp', 'temporary'].includes(statementTokens[1]) && statementTokens[2] === 'trigger')
    )) {
      isTrigger = true;
    }
    if (isTrigger) {
      if (word === 'begin') triggerDepth += 1;
      else if (word === 'case') caseDepth += 1;
      else if (word === 'end' && caseDepth > 0) caseDepth -= 1;
      else if (word === 'end' && triggerDepth > 0) triggerDepth -= 1;
    }
    token = '';
  };

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const next = sql[index + 1];

    if (state === 'line-comment') {
      current += character;
      if (character === '\n') state = 'normal';
      continue;
    }
    if (state === 'block-comment') {
      current += character;
      if (character === '*' && next === '/') {
        current += next;
        index += 1;
        state = 'normal';
      }
      continue;
    }
    if (state === 'single' || state === 'double' || state === 'backtick') {
      current += character;
      const delimiter = state === 'single' ? "'" : state === 'double' ? '"' : '`';
      if (character === delimiter && next === delimiter) {
        current += next;
        index += 1;
      } else if (character === delimiter) {
        state = 'normal';
      }
      continue;
    }
    if (state === 'bracket') {
      current += character;
      if (character === ']' && next === ']') {
        current += next;
        index += 1;
      } else if (character === ']') {
        state = 'normal';
      }
      continue;
    }

    if (character === '-' && next === '-') {
      flushToken();
      current += character + next;
      index += 1;
      state = 'line-comment';
      continue;
    }
    if (character === '/' && next === '*') {
      flushToken();
      current += character + next;
      index += 1;
      state = 'block-comment';
      continue;
    }
    if (character === "'" || character === '"' || character === '`' || character === '[') {
      flushToken();
      current += character;
      state = character === "'" ? 'single' : character === '"' ? 'double' : character === '`' ? 'backtick' : 'bracket';
      continue;
    }
    if (/[a-zA-Z0-9_]/.test(character)) {
      token += character;
      current += character;
      continue;
    }

    flushToken();
    if (character === ';' && (!isTrigger || triggerDepth === 0)) {
      if (current.trim()) statements.push(current.trim());
      current = '';
      statementTokens = [];
      isTrigger = false;
      triggerDepth = 0;
      caseDepth = 0;
      continue;
    }
    current += character;
  }

  flushToken();
  if (current.trim()) statements.push(current.trim());
  return statements;
};

const namespaceD1Tables = (sql: string, tablePrefix: string) => {
  if (!tablePrefix) return sql;

  const appTables = '(users|sectors|employees|missions|notifications)';
  return sql
    .replace(new RegExp(`\\b(PRAGMA\\s+table_info\\s*\\(\\s*)${appTables}(\\s*\\))`, 'gi'), (_match, before, table, after) => `${before}${tablePrefix}${table}${after}`)
    .replace(new RegExp(`\\b(FROM|JOIN|INTO|UPDATE|REFERENCES)\\s+${appTables}\\b`, 'gi'), (_match, keyword, table) => `${keyword} ${tablePrefix}${table}`)
    .replace(new RegExp(`\\b(TABLE\\s+(?:(?:IF\\s+(?:NOT\\s+)?EXISTS)\\s+)?)${appTables}\\b`, 'gi'), (_match, before, table) => `${before}${tablePrefix}${table}`)
    .replace(new RegExp(`\\bON\\s+${appTables}(\\s*\\()`, 'gi'), (_match, table, after) => `ON ${tablePrefix}${table}${after}`);
};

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
    for (const statement of splitSqlStatements(sql)) {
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
  options: ServerDatabaseOptions = {},
): Promise<ServerDatabase> => {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  const databaseId = process.env.D1_DATABASE_ID?.trim();
  const databaseName = process.env.D1_DATABASE_NAME?.trim() || 'missionpro';
  if (!accountId || !apiToken) {
    throw new Error('Cloudflare D1 is required. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.local.');
  }

  const resolvedDatabaseId = databaseId || await findD1DatabaseId(accountId, apiToken, databaseName);
  const tablePrefix = options.d1TablePrefix ?? '';
  if (tablePrefix && !/^[a-z][a-z0-9_]*$/i.test(tablePrefix)) {
    throw new Error('D1 table prefix must contain only letters, numbers, and underscores.');
  }
  return new CloudflareD1RestDatabase(accountId, resolvedDatabaseId, apiToken, tablePrefix);
};