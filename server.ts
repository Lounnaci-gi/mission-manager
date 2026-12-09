import express from 'express';
import { createServer as createViteServer } from 'vite';
import { readFile } from 'node:fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createServerDatabase } from './serverDatabase';

try {
  process.loadEnvFile('.env.local');
} catch {}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sessionCookieName = 'mission_manager_session';
const sessionTtlSeconds = 8 * 60 * 60;
const sessions = new Map<string, { user: AuthUser; expiresAt: number }>();
const sessionCookieSecure = process.env.SESSION_COOKIE_SECURE === 'true';
const missionStatuses = ['planned', 'active', 'completed', 'cancelled'] as const;
const employeeStatuses = ['available', 'on_mission', 'on_leave', 'inactive'] as const;
const builtInMissionNatures = [
  'توصيل وثائق إدارية',
  'حضور اجتماع عمل',
  'معاينة ميدانية',
  'استلام معدات',
  'تكوين / تدريب',
] as const;
const builtInTransportModes = ['service_car', 'train', 'plane'] as const;
const employeeOptionalFieldLimits = {
  email: 320,
  avatar: 10 * 1024 * 1024,
  address: 2000,
  gender: 32,
  blood_group: 32,
  phone: 50,
  birth_date: 32,
  hire_date: 32,
} as const;

const parseEmployeeBody = (body: unknown) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;

  const data = body as Record<string, unknown>;
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const position = typeof data.position === 'string' ? data.position.trim() : '';
  const department = typeof data.department === 'string' ? data.department.trim() : '';

  if (!name || name.length > 200 || !position || position.length > 200 || !department || department.length > 128) {
    return null;
  }

  for (const [field, maxLength] of Object.entries(employeeOptionalFieldLimits)) {
    const value = data[field];
    if (value !== undefined && (typeof value !== 'string' || value.length > maxLength)) return null;
  }
  if (data.status !== undefined && (
    typeof data.status !== 'string' || !employeeStatuses.includes(data.status as typeof employeeStatuses[number])
  )) {
    return null;
  }

  return {
    name,
    position,
    department,
    email: data.email as string | undefined,
    avatar: data.avatar as string | undefined,
    address: data.address as string | undefined,
    gender: data.gender as string | undefined,
    blood_group: data.blood_group as string | undefined,
    phone: data.phone as string | undefined,
    birth_date: data.birth_date as string | undefined,
    hire_date: data.hire_date as string | undefined,
    status: data.status as typeof employeeStatuses[number] | undefined,
    missionEligible: data.missionEligible === false ? false : true,
  };
};

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: 'Too many login attempts. Please try again later.' }),
});

interface AuthUser {
  id: string;
  email: string;
  sectors: string[];
  role: 'admin' | 'user';
}

const getSessionToken = (req: Request) =>
  req.headers.cookie
    ?.split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${sessionCookieName}=`))
    ?.slice(sessionCookieName.length + 1);

const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const token = getSessionToken(req);
  const session = token ? sessions.get(token) : undefined;

  if (!token || !session || session.expiresAt <= Date.now()) {
    if (token) sessions.delete(token);
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  res.locals.authUser = session.user;
  next();
};

const setSessionCookie = (res: Response, user: AuthUser) => {
  const token = randomBytes(32).toString('hex');
  sessions.set(token, { user, expiresAt: Date.now() + sessionTtlSeconds * 1000 });
  const secure = sessionCookieSecure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${sessionCookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionTtlSeconds}${secure}`,
  );
};

const clearSessionCookie = (res: Response) => {
  res.setHeader(
    'Set-Cookie',
    `${sessionCookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${sessionCookieSecure ? '; Secure' : ''}`,
  );
};

const getAuthenticatedUser = (res: Response): AuthUser =>
  res.locals.authUser as AuthUser;

const requireAdmin = (_req: Request, res: Response, next: NextFunction) => {
  if (getAuthenticatedUser(res).role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  next();
};

const getUserSectors = (user: any): string[] => {
  try {
    const sectors = JSON.parse(user.sectors || '[]');
    return Array.isArray(sectors)
      ? sectors.filter((sector: unknown): sector is string => typeof sector === 'string')
      : [];
  } catch {
    return [];
  }
};

async function startServer() {

  const app = express();
  if (process.env.TRUST_PROXY !== undefined) {
    app.set('trust proxy', Number(process.env.TRUST_PROXY));
  }
  const PORT = Number(process.env.PORT) || 3001;
  const HOST = process.env.APP_HOST || '127.0.0.1';

  const db = await createServerDatabase();
  await db.get('SELECT 1 AS connected');
  console.log(`Using Cloudflare D1 database (${process.env.D1_DATABASE_NAME || 'missionpro'})`);

  try {
    const schema = await readFile(path.join(__dirname, 'migrations', '0001_initial_schema.sql'), 'utf8');
    await db.exec(schema);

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
        await db.run(migration);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!/duplicate column name/i.test(message)) throw error;
      }
    }

    const existingAdmins: any[] = await db.all("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC, rowid ASC");
    const firstUser: any = await db.get('SELECT id FROM users ORDER BY created_at ASC, rowid ASC LIMIT 1');
    const adminId = existingAdmins[0]?.id || firstUser?.id;
    if (adminId) {
      await db.run("UPDATE users SET role = CASE WHEN id = ? THEN 'admin' ELSE 'user' END", adminId);
    }
    await db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_single_admin_idx ON users(role) WHERE role = 'admin'");
    const sectorColumns = await db.all('PRAGMA table_info(sectors)');
    if (!sectorColumns.some((column: any) => column.name === 'id')) {
      await db.exec(`
          CREATE TABLE sectors_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE
          );
          INSERT INTO sectors_new (name) SELECT name FROM sectors;
          DROP TABLE sectors;
          ALTER TABLE sectors_new RENAME TO sectors;
        `);
    }
    const employeeColumns = await db.all('PRAGMA table_info(employees)');
    if (!employeeColumns.some((column: any) => column.name === 'sector_id')) {
      await db.exec('ALTER TABLE employees ADD COLUMN sector_id INTEGER REFERENCES sectors(id)');
    }

    if (employeeColumns.some((column: any) => column.name === 'department')) {
      try {
        const uniqueDepts: any[] = await db.all("SELECT DISTINCT department FROM employees WHERE department IS NOT NULL AND department != ''");
        for (const department of uniqueDepts) {
          if (department.department) {
            await db.run('INSERT OR IGNORE INTO sectors (name) VALUES (?)', department.department.trim());
          }
        }
        await db.run(`
          UPDATE employees 
          SET sector_id = (SELECT id FROM sectors WHERE name = employees.department)
          WHERE sector_id IS NULL AND department IS NOT NULL
        `);

        console.log("Migration: sectors linked to employees successfully");
      } catch (error) {
        console.error("Migration error:", error);
      }
    }

    console.log("Database initialized successfully");

    const users: any[] = await db.all('SELECT * FROM users');
    for (const user of users) {
      if (user.password && !user.password.startsWith('$2a$') && !user.password.startsWith('$2b$')) {
        const hashedPassword = bcrypt.hashSync(user.password, 10);
        await db.run('UPDATE users SET password = ? WHERE id = ?', hashedPassword, user.id);
        console.log(`Hashed password for user: ${user.email}`);
      }
    }
    
    const admin: any = await db.get("SELECT id FROM users WHERE role = 'admin'");
    if (admin) {
      const allSectors = (await db.all('SELECT name FROM sectors ORDER BY name ASC')).map((sector: any) => sector.name);
      await db.run('UPDATE users SET sectors = ? WHERE id = ?', JSON.stringify(allSectors), admin.id);
    }

  } catch (error) {
    console.error("Database initialization failed:", error);
    throw error;
  }

  app.use(express.json({ limit: '10mb' }));
  app.use('/api', (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      next();
      return;
    }

    const origin = req.get('origin');
    if (origin) {
      try {
        if (new URL(origin).host !== req.get('host')) {
          res.status(403).json({ error: 'Cross-origin request rejected' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid request origin' });
        return;
      }
    }

    next();
  });

  const hasRegisteredUsers = async () =>
    Boolean(await db.prepare('SELECT 1 FROM users LIMIT 1').get());

  app.get('/api/auth/registration-status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ enabled: !(await hasRegisteredUsers()) });
  });

  app.get('/api/sectors', async (req, res, next) => {
    try {
      if (await hasRegisteredUsers()) {
        requireAuth(req, res, next);
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  }, async (_req, res) => {
    try {
      const currentUser = await hasRegisteredUsers() ? getAuthenticatedUser(res) : undefined;
      const sectors = currentUser && currentUser.role !== 'admin'
        ? currentUser.sectors
        : (await db.prepare('SELECT name FROM sectors ORDER BY name ASC').all()).map((sector: any) => sector.name);
      res.json(sectors);
    } catch (error) {
      console.error("Error fetching sectors:", error);
      res.status(500).json({ error: "Failed to fetch sectors" });
    }
  });

  // Helper to create notifications
  const createNotification = async (userId: string, title: string, message: string, type: string, missionId?: string) => {
    const id = randomBytes(16).toString('hex');
    await db.prepare(`
      INSERT INTO notifications (id, user_id, title, message, type, mission_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, userId, title, message, type, missionId || null);
  };

  const syncUserSessions = async () => {
    const userSectors = new Map<string, string[]>();
    (await db.prepare('SELECT id, sectors FROM users').all()).forEach((account: any) => {
      userSectors.set(account.id, getUserSectors(account));
    });
    for (const [token, session] of sessions) {
      const sectors = userSectors.get(session.user.id);
      if (sectors) {
        sessions.set(token, { ...session, user: { ...session.user, sectors } });
      }
    }
  };

  app.post('/api/auth/register', async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
    const password = req.body.password;

    if (!email || typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      res.status(400).json({ error: 'Invalid registration data' });
      return;
    }

    const id = randomBytes(16).toString('hex');
    const sectors = (await db.prepare('SELECT name FROM sectors ORDER BY name ASC').all()).map((sector: any) => sector.name);
    const hashedPassword = bcrypt.hashSync(password, 12);

    try {
      const created = await db.prepare(`
        INSERT INTO users (id, email, password, sectors, role)
        SELECT ?, ?, ?, ?, 'admin'
        WHERE NOT EXISTS (SELECT 1 FROM users)
      `).run(id, email, hashedPassword, JSON.stringify(sectors));

      if (created.changes === 0) {
        res.status(403).json({ error: 'Registration is closed' });
        return;
      }

      const user = { id, email, sectors, role: 'admin' as const };
      setSessionCookie(res, user);
      res.status(201).json(user);
    } catch (error: any) {
      if (error.message.includes('UNIQUE constraint failed')) {
        res.status(400).json({ error: 'Username already exists' });
        return;
      }
      console.error('Registration failed:', error);
      res.status(500).json({ error: 'Registration failed' });
    }
  });

  app.get('/api/admin/users', requireAuth, requireAdmin, async (_req, res) => {
    const users = (await db.prepare(`
      SELECT id, email, sectors, role, created_at
      FROM users
      ORDER BY email COLLATE NOCASE ASC
    `).all()).map((user: any) => ({
      id: user.id,
      email: user.email,
      sectors: getUserSectors(user),
      role: user.role,
      createdAt: user.created_at,
    }));
    res.json(users);
  });

  app.get('/api/admin/sectors', requireAuth, requireAdmin, async (_req, res) => {
    const sectors = await db.prepare('SELECT id, name FROM sectors ORDER BY name COLLATE NOCASE ASC').all();
    res.json(sectors);
  });

  app.post('/api/admin/sectors', requireAuth, requireAdmin, async (req, res) => {
    const admin = getAuthenticatedUser(res);
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 128) {
      res.status(400).json({ error: 'Invalid center name' });
      return;
    }

    try {
      if (await db.prepare('SELECT 1 FROM sectors WHERE LOWER(name) = LOWER(?)').get(name)) {
        res.status(409).json({ error: 'Center already exists' });
        return;
      }
      const inserted = await db.prepare('INSERT INTO sectors (name) VALUES (?)').run(name);
      const sectors = (await db.prepare('SELECT name FROM sectors ORDER BY name ASC').all()).map((sector: any) => sector.name);
      await db.prepare('UPDATE users SET sectors = ? WHERE id = ? AND role = ?').run(JSON.stringify(sectors), admin.id, 'admin');
      await syncUserSessions();
      const centers = await db.prepare('SELECT id, name FROM sectors ORDER BY name COLLATE NOCASE ASC').all();
      const created = { id: Number(inserted.lastInsertRowid), centers, sectors };
      res.status(201).json({ name, ...created });
    } catch (error) {
      console.error('Center creation failed:', error);
      res.status(500).json({ error: 'Center creation failed' });
    }
  });

  app.put('/api/admin/sectors/:id', requireAuth, requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!Number.isSafeInteger(id) || id < 1 || !name || name.length > 128) {
      res.status(400).json({ error: 'Invalid center data' });
      return;
    }

    try {
      const existing: any = await db.prepare('SELECT id, name FROM sectors WHERE id = ?').get(id);
      if (!existing) {
        res.status(404).json({ error: 'المركز غير موجود' });
        return;
      }
      if (await db.prepare('SELECT 1 FROM sectors WHERE LOWER(name) = LOWER(?) AND id != ?').get(name, id)) {
        res.status(409).json({ error: 'يوجد مركز بهذا الاسم بالفعل' });
        return;
      }

      const sectors = (await db.prepare('SELECT name FROM sectors ORDER BY name ASC').all())
        .map((sector: any) => sector.name === existing.name ? name : sector.name);
      const accounts = await db.prepare('SELECT id, sectors, role FROM users').all();
      const updates = accounts.map((account: any) => ({
        sql: 'UPDATE users SET sectors = ? WHERE id = ?',
        params: [JSON.stringify(account.role === 'admin'
          ? sectors
          : [...new Set(getUserSectors(account).map((sector) => sector === existing.name ? name : sector))]), account.id],
      }));
      await db.batch([
        { sql: 'UPDATE sectors SET name = ? WHERE id = ?', params: [name, id] },
        ...updates,
      ]);
      await syncUserSessions();
      const centers = await db.prepare('SELECT id, name FROM sectors ORDER BY name COLLATE NOCASE ASC').all();
      const result = { id, name, sectors, centers };
      res.json(result);
    } catch (error) {
      console.error('Center update failed:', error);
      res.status(500).json({ error: 'Center update failed' });
    }
  });

  app.delete('/api/admin/sectors/:id', requireAuth, requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      res.status(400).json({ error: 'Invalid center id' });
      return;
    }

    try {
      const existing: any = await db.prepare('SELECT id, name FROM sectors WHERE id = ?').get(id);
      if (!existing) {
        res.status(404).json({ error: 'المركز غير موجود' });
        return;
      }
      const employeeCount: any = await db.prepare('SELECT COUNT(*) AS count FROM employees WHERE sector_id = ?').get(id);
      if (employeeCount.count > 0) {
        res.status(409).json({ error: 'لا يمكن حذف مركز مرتبط بموظفين. انقل الموظفين إلى مركز آخر أولاً.' });
        return;
      }

      const sectors = (await db.prepare('SELECT name FROM sectors WHERE id != ? ORDER BY name ASC').all(id))
        .map((sector: any) => sector.name);
      const accounts = await db.prepare('SELECT id, sectors, role FROM users').all();
      const updates = accounts.map((account: any) => ({
        sql: 'UPDATE users SET sectors = ? WHERE id = ?',
        params: [JSON.stringify(account.role === 'admin'
          ? sectors
          : getUserSectors(account).filter((sector) => sector !== existing.name)), account.id],
      }));
      await db.batch([
        { sql: 'DELETE FROM sectors WHERE id = ?', params: [id] },
        ...updates,
      ]);
      await syncUserSessions();
      const centers = await db.prepare('SELECT id, name FROM sectors ORDER BY name COLLATE NOCASE ASC').all();
      const result = { id, sectors, centers };
      res.json(result);
    } catch (error) {
      console.error('Center deletion failed:', error);
      res.status(500).json({ error: 'Center deletion failed' });
    }
  });

  app.post('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
    const admin = getAuthenticatedUser(res);
    const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
    const password = req.body.password;
    const requestedSectors = req.body.sectors;

    if (
      !email ||
      email.length > 128 ||
      typeof password !== 'string' ||
      password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > 72 ||
      !Array.isArray(requestedSectors) ||
      requestedSectors.length === 0 ||
      requestedSectors.some((sector: unknown) => typeof sector !== 'string')
    ) {
      res.status(400).json({ error: 'Invalid user data' });
      return;
    }

    const sectors = [...new Set(requestedSectors as string[])];
    const availableSectors = new Set((await db.prepare('SELECT name FROM sectors').all()).map((sector: any) => sector.name));
    if (sectors.some((sector) => !admin.sectors.includes(sector) || !availableSectors.has(sector))) {
      res.status(403).json({ error: 'One or more selected centers are not available to this administrator' });
      return;
    }

    const id = randomBytes(16).toString('hex');
    const hashedPassword = bcrypt.hashSync(password, 12);
    try {
      await db.prepare('INSERT INTO users (id, email, password, sectors, role) VALUES (?, ?, ?, ?, ?)')
        .run(id, email, hashedPassword, JSON.stringify(sectors), 'user');
      res.status(201).json({ id, email, sectors, role: 'user' });
    } catch (error: any) {
      if (error.message.includes('UNIQUE constraint failed')) {
        res.status(409).json({ error: 'Username already exists' });
        return;
      }
      console.error('User creation failed:', error);
      res.status(500).json({ error: 'User creation failed' });
    }
  });

  app.post('/api/auth/login', loginRateLimit, async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
    const password = req.body.password;
    const user: any = email
      ? await db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email)
      : undefined;

    if (user && typeof password === 'string' && bcrypt.compareSync(password, user.password)) {
      const authenticatedUser: AuthUser = {
        id: user.id,
        email: user.email,
        sectors: getUserSectors(user),
        role: user.role === 'admin' ? 'admin' : 'user',
      };
      setSessionCookie(res, authenticatedUser);
      res.setHeader('Cache-Control', 'no-store');
      res.json(authenticatedUser);
      return;
    }

    res.status(401).json({ error: 'Invalid credentials' });
  });

  app.get('/api/auth/me', requireAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAuthenticatedUser(res));
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = getSessionToken(req);
    if (token) sessions.delete(token);
    clearSessionCookie(res);
    res.json({ success: true });
  });

  app.get('/api/security-health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
      host: HOST,
    });
  });

  app.use('/api', requireAuth);

  app.put('/api/account', async (req, res) => {
    const authenticatedUser = getAuthenticatedUser(res);
    const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
    const currentPassword = req.body.currentPassword;
    const newPassword = req.body.newPassword;

    if (
      !email ||
      email.length > 128 ||
      typeof currentPassword !== 'string' ||
      !currentPassword ||
      (newPassword !== undefined && typeof newPassword !== 'string') ||
      (typeof newPassword === 'string' && newPassword.length > 0 && (newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 72))
    ) {
      res.status(400).json({ error: 'Invalid account data' });
      return;
    }

    try {
      const account: any = await db.prepare('SELECT * FROM users WHERE id = ?').get(authenticatedUser.id);
      if (!account || !bcrypt.compareSync(currentPassword, account.password)) {
        res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة' });
        return;
      }
      if (await db.prepare('SELECT 1 FROM users WHERE LOWER(email) = LOWER(?) AND id != ?').get(email, account.id)) {
        res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل' });
        return;
      }

      const hasNewPassword = typeof newPassword === 'string' && newPassword.length > 0;
      if (hasNewPassword) {
        const hashedPassword = bcrypt.hashSync(newPassword, 12);
        await db.prepare('UPDATE users SET email = ?, password = ? WHERE id = ?').run(email, hashedPassword, account.id);
      } else {
        await db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, account.id);
      }

      const updated: any = await db.prepare('SELECT * FROM users WHERE id = ?').get(account.id);
      const result = {
        id: updated.id,
        email: updated.email,
        sectors: getUserSectors(updated),
        role: updated.role === 'admin' ? 'admin' : 'user',
      };
      await syncUserSessions();
      res.json(result);
    } catch (error: any) {
      if (error.message.includes('UNIQUE constraint failed')) {
        res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل' });
        return;
      }
      console.error('Account update failed:', error);
      res.status(500).json({ error: 'Account update failed' });
    }
  });

  const canAccessEmployee = async (employeeId: string, user: AuthUser) => {
    const employee: any = await db.prepare(`
      SELECT s.name AS department
      FROM employees e
      JOIN sectors s ON e.sector_id = s.id
      WHERE e.id = ?
    `).get(employeeId);
    return Boolean(employee && user.sectors.includes(employee.department));
  };

  // --- Employee Routes ---
  app.get('/api/employees', async (req, res) => {
    const sectors = getAuthenticatedUser(res).sectors;
    if (sectors.length === 0) {
      res.json([]);
      return;
    }

    const placeholders = sectors.map(() => '?').join(', ');
    const employees = (await db.prepare(`
      SELECT e.*, s.name as department, e.blood_group AS bloodGroup, e.birth_date AS birthDate, e.hire_date AS hireDate,
        COALESCE(e.mission_eligible, 1) AS missionEligible
      FROM employees e
      LEFT JOIN sectors s ON e.sector_id = s.id
      WHERE s.name IN (${placeholders})
      ORDER BY e.created_at DESC
    `).all(...sectors)).map((employee: any) => ({
      ...employee,
      missionEligible: employee.missionEligible !== 0
    }));
    res.json(employees);
  });

  app.post('/api/employees', async (req, res) => {
    const employee = parseEmployeeBody(req.body);
    if (!employee) {
      res.status(400).json({ error: 'Invalid employee data' });
      return;
    }

    const { name, position, department, email, avatar, address, gender, blood_group, phone, birth_date, hire_date, missionEligible, status } = employee;

    const user = getAuthenticatedUser(res);
    const sector: any = await db.prepare('SELECT id FROM sectors WHERE name = ?').get(department);
    if (!sector || !user.sectors.includes(department)) {
      res.status(403).json({ error: 'You do not have access to this sector' });
      return;
    }

    const id = randomBytes(16).toString('hex');
    await db.prepare(`
      INSERT INTO employees (id, name, position, sector_id, email, avatar, address, gender, blood_group, phone, birth_date, hire_date, mission_eligible, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name, position, sector.id, email, avatar, address, gender, blood_group, phone, birth_date, hire_date, missionEligible ? 1 : 0, status ?? 'available');
    res.json({ id, name });
  });

  app.put('/api/employees/:id', async (req, res) => {
    const employee = parseEmployeeBody(req.body);
    if (!employee) {
      res.status(400).json({ error: 'Invalid employee data' });
      return;
    }

    const { name, position, department, email, status, avatar, address, gender, blood_group, phone, birth_date, hire_date, missionEligible } = employee;

    const user = getAuthenticatedUser(res);
    if (!await canAccessEmployee(req.params.id, user)) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }

    const sector: any = typeof department === 'string'
      ? await db.prepare('SELECT id FROM sectors WHERE name = ?').get(department)
      : undefined;
    if (!sector || !user.sectors.includes(department)) {
      res.status(403).json({ error: 'You do not have access to this sector' });
      return;
    }

    await db.prepare(`
      UPDATE employees 
      SET name = ?, position = ?, sector_id = ?, email = ?, status = COALESCE(?, status), avatar = ?,
          address = ?, gender = ?, blood_group = ?, phone = ?, birth_date = ?, hire_date = ?, mission_eligible = ? 
      WHERE id = ?
    `).run(name, position, sector.id, email, status ?? null, avatar, address, gender, blood_group, phone, birth_date, hire_date, missionEligible ? 1 : 0, req.params.id);
    res.json({ success: true });
  });

  app.delete('/api/employees/:id', async (req, res) => {
    if (!await canAccessEmployee(req.params.id, getAuthenticatedUser(res))) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }
    await db.prepare('DELETE FROM employees WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  // --- Mission Routes ---
  app.get('/api/missions/natures', async (_req, res) => {
    const natures = await db.prepare(
      'SELECT name FROM mission_natures ORDER BY name COLLATE NOCASE ASC'
    ).all();
    res.json(natures.map((nature: any) => nature.name));
  });

  app.get('/api/missions/transports', async (_req, res) => {
    const transports = await db.prepare(
      'SELECT name FROM mission_transports ORDER BY name COLLATE NOCASE ASC'
    ).all();
    res.json(transports.map((transport: any) => transport.name));
  });

  app.post('/api/missions/transports', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 300) {
      res.status(400).json({ error: 'Invalid mission transport' });
      return;
    }

    const existing = await db.prepare(
      'SELECT 1 FROM mission_transports WHERE LOWER(name) = LOWER(?)'
    ).get(name);
    if (existing) {
      res.status(409).json({ error: 'Mission transport already exists' });
      return;
    }

    await db.prepare('INSERT INTO mission_transports (name) VALUES (?)').run(name);
    const transports = await db.prepare(
      'SELECT name FROM mission_transports ORDER BY name COLLATE NOCASE ASC'
    ).all();
    res.status(201).json(transports.map((transport: any) => transport.name));
  });

  app.post('/api/missions/natures', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 300) {
      res.status(400).json({ error: 'Invalid mission nature' });
      return;
    }

    const existing = await db.prepare(
      'SELECT 1 FROM mission_natures WHERE LOWER(name) = LOWER(?)'
    ).get(name);
    if (existing) {
      res.status(409).json({ error: 'Mission nature already exists' });
      return;
    }

    await db.prepare('INSERT INTO mission_natures (name) VALUES (?)').run(name);
    const natures = await db.prepare(
      'SELECT name FROM mission_natures ORDER BY name COLLATE NOCASE ASC'
    ).all();
    res.status(201).json(natures.map((nature: any) => nature.name));
  });

  app.get('/api/missions', async (req, res) => {
    const sectors = getAuthenticatedUser(res).sectors;
    if (sectors.length === 0) {
      res.json([]);
      return;
    }

    const placeholders = sectors.map(() => '?').join(', ');
    const missions = (await db.prepare(`
      SELECT m.*, s.name AS employee_department
      FROM missions m
      JOIN employees e ON e.id = m.employee_id
      JOIN sectors s ON s.id = e.sector_id
      WHERE s.name IN (${placeholders})
      ORDER BY m.created_at DESC
    `).all(...sectors)).map((m: any) => ({
      ...m,
      employeeId: m.employee_id,
      employeeName: m.employee_name,
      employeePosition: m.employee_position,
      employeeDepartment: m.employee_department,
      transportMode: m.transport_mode,
      startDate: m.start_date,
      endDate: m.end_date,
      locations: JSON.parse(m.locations || '[]'),
      isIndefinite: !!m.is_indefinite,
      notes: m.notes,
      createdAt: m.created_at
    }));
    res.json(missions);
  });

  app.post('/api/missions', async (req, res) => {
    const body = req.body;
    const { employeeId, type, nature, locations, transportMode, startDate, endDate, isIndefinite, status, reference, notes } = body || {};
    const user = getAuthenticatedUser(res);
    const normalizedNature = typeof nature === 'string' ? nature.trim() : '';
    const normalizedTransportMode = typeof transportMode === 'string' ? transportMode.trim() : '';
    const normalizedReference = typeof reference === 'string' ? reference.trim() : '';
    const isValidDate = (value: unknown): value is string => {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    };

    if (
      (typeof type !== 'string' || !['monthly', 'special'].includes(type)) ||
      typeof employeeId !== 'string' || !employeeId ||
      !normalizedNature || normalizedNature.length > 300 ||
      !normalizedTransportMode || normalizedTransportMode.length > 300 ||
      !normalizedReference || normalizedReference.length > 100 ||
      (notes !== undefined && (typeof notes !== 'string' || notes.length > 10000)) ||
      !Array.isArray(locations) || locations.length > 20 ||
      !locations.every((location: unknown) => typeof location === 'string' && location.length <= 300) ||
      (isIndefinite !== undefined && typeof isIndefinite !== 'boolean') ||
      (status !== undefined && (typeof status !== 'string' || !missionStatuses.includes(status as typeof missionStatuses[number]))) ||
      !isValidDate(startDate) ||
      (!isIndefinite && !isValidDate(endDate)) ||
      (!isIndefinite && startDate > endDate)
    ) {
      return res.status(400).json({ error: 'بيانات نوع المهمة أو تواريخها غير صالحة.' });
    }

    const isBuiltInNature = builtInMissionNatures.some((value) => value.toLowerCase() === normalizedNature.toLowerCase());
    if (!isBuiltInNature) {
      const savedNature = await db.prepare(
        'SELECT 1 FROM mission_natures WHERE LOWER(name) = LOWER(?)'
      ).get(normalizedNature);
      if (!savedNature) {
        return res.status(400).json({ error: 'بيانات نوع المهمة أو تواريخها غير صالحة.' });
      }
    }

    const isBuiltInTransport = builtInTransportModes.some((value) => value.toLowerCase() === normalizedTransportMode.toLowerCase());
    if (!isBuiltInTransport) {
      const savedTransport = await db.prepare(
        'SELECT 1 FROM mission_transports WHERE LOWER(name) = LOWER(?)'
      ).get(normalizedTransportMode);
      if (!savedTransport) {
        return res.status(400).json({ error: 'بيانات نوع المهمة أو تواريخها غير صالحة.' });
      }
    }

    const employee: any = await db.prepare(`
      SELECT e.name, e.position, COALESCE(e.mission_eligible, 1) AS missionEligible, s.name AS department
        FROM employees e
        LEFT JOIN sectors s ON e.sector_id = s.id
        WHERE e.id = ?
      `).get(employeeId);
    if (!employee) {
      res.status(404).json({ error: 'الموظف غير موجود.' });
      return;
    }
    if (!user.sectors.includes(employee.department)) {
      res.status(403).json({ error: 'You do not have access to this employee' });
      return;
    }
    if (employee.missionEligible === 0) {
      res.status(403).json({ error: 'هذا الموظف غير مؤهل لاستلام مهمة.' });
      return;
    }

    const overlappingMission: any = await db.prepare(`
        SELECT reference, employee_name
        FROM missions
        WHERE type = ?
          AND employee_id = ?
          AND start_date <= ?
          AND CASE
            WHEN is_indefinite = 1 THEN '9999-12-31'
            ELSE COALESCE(NULLIF(end_date, ''), '9999-12-31')
          END >= ?
        LIMIT 1
      `).get(type, employeeId, isIndefinite ? '9999-12-31' : endDate, startDate);

    if (overlappingMission) {
      res.status(409).json({
        error: `لا يمكن للموظف نفسه الحصول على مهمتين من النوع نفسه خلال فترات متداخلة: ${overlappingMission.employee_name} (${overlappingMission.reference}).`,
      });
      return;
    }

    const missionId = randomBytes(16).toString('hex');
    const created = await db.prepare(`
      INSERT INTO missions (id, employee_id, employee_name, employee_position, type, nature, locations, transport_mode, start_date, end_date, is_indefinite, status, reference, notes, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM missions
        WHERE type = ? AND employee_id = ? AND start_date <= ?
          AND CASE WHEN is_indefinite = 1 THEN '9999-12-31'
                   ELSE COALESCE(NULLIF(end_date, ''), '9999-12-31') END >= ?
      )
    `).run(
      missionId, employeeId, employee.name, employee.position, type, normalizedNature, JSON.stringify(locations), normalizedTransportMode,
      startDate, endDate, isIndefinite ? 1 : 0, status || 'planned', normalizedReference, notes, new Date().toISOString(),
      type, employeeId, isIndefinite ? '9999-12-31' : endDate, startDate,
    );

    if (created.changes === 0) {
      res.status(409).json({ error: 'توجد مهمة أخرى للموظف نفسه خلال الفترة المحددة.' });
      return;
    }
    
    await createNotification(user.id, 'مهمة جديدة', `تم تعيين مهمة جديدة لـ ${employee.name}`, 'system', missionId);
    res.json({ id: missionId });
  });

  app.put('/api/missions/:id', async (req, res) => {
    const body = req.body || {};
    const { status, notes } = body;
    if (
      (status !== undefined && (typeof status !== 'string' || !missionStatuses.includes(status as typeof missionStatuses[number]))) ||
      (notes !== undefined && (typeof notes !== 'string' || notes.length > 10000)) ||
      (status === undefined && notes === undefined)
    ) {
      res.status(400).json({ error: 'Invalid mission update' });
      return;
    }
    const user = getAuthenticatedUser(res);
    const mission: any = await db.prepare(`
      SELECT m.*
      FROM missions m
      JOIN employees e ON e.id = m.employee_id
      JOIN sectors s ON s.id = e.sector_id
      WHERE m.id = ? AND s.name IN (${user.sectors.map(() => '?').join(', ') || "''"})
    `).get(req.params.id, ...user.sectors);

    if (!mission) {
      res.status(404).json({ error: 'Mission not found' });
      return;
    }
    
    if (status) {
      await db.prepare('UPDATE missions SET status = ? WHERE id = ?').run(status, req.params.id);
    }
    
    if (notes !== undefined) {
      await db.prepare('UPDATE missions SET notes = ? WHERE id = ?').run(notes, req.params.id);
    }
    
    if (status && mission.status !== status) {
      await createNotification(user.id, 'تغيير حالة المهمة', `تغيرت حالة المهمة ${mission.reference} إلى ${status}`, 'status_change', req.params.id);
    }
    
    res.json({ success: true });
  });

  app.delete('/api/missions/:id', async (req, res) => {
    const user = getAuthenticatedUser(res);
    const mission = await db.prepare(`
      SELECT m.id
      FROM missions m
      JOIN employees e ON e.id = m.employee_id
      JOIN sectors s ON s.id = e.sector_id
      WHERE m.id = ? AND s.name IN (${user.sectors.map(() => '?').join(', ') || "''"})
    `).get(req.params.id, ...user.sectors);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found' });
      return;
    }
    await db.prepare('DELETE FROM missions WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  // --- Notification Routes ---
  app.get('/api/notifications/:userId', async (req, res) => {
    const user = getAuthenticatedUser(res);
    if (req.params.userId !== user.id) {
      res.status(404).json({ error: 'Notifications not found' });
      return;
    }

    const notifications = (await db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC').all(user.id)).map((n: any) => ({
      ...n,
      userId: n.user_id,
      isRead: !!n.is_read,
      createdAt: n.created_at,
      missionId: n.mission_id
    }));
    res.json(notifications);
  });

  app.put('/api/notifications/:id/read', async (req, res) => {
    const user = getAuthenticatedUser(res);
    const result = await db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, user.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }
    res.json({ success: true });
  });

  app.post('/api/notifications/mark-all-read', async (req, res) => {
    const user = getAuthenticatedUser(res);
    await db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(user.id);
    res.json({ success: true });
  });

  app.delete('/api/notifications/:userId', async (req, res) => {
    const user = getAuthenticatedUser(res);
    if (req.params.userId !== user.id) {
      res.status(404).json({ error: 'Notifications not found' });
      return;
    }
    await db.prepare('DELETE FROM notifications WHERE user_id = ?').run(user.id);
    res.json({ success: true });
  });

  // Check for upcoming deadlines and notify
  app.post('/api/notifications/check-deadlines', async (req, res) => {
    const user = getAuthenticatedUser(res);
    const sectors = user.sectors;
    if (sectors.length === 0) {
      res.json({ success: true });
      return;
    }
    const placeholders = sectors.map(() => '?').join(', ');
    const missions: any[] = await db.prepare(`
      SELECT m.*
      FROM missions m
      JOIN employees e ON e.id = m.employee_id
      JOIN sectors s ON s.id = e.sector_id
      WHERE m.status IN ('planned', 'active')
        AND m.end_date IS NOT NULL
        AND m.is_indefinite = 0
        AND s.name IN (${placeholders})
    `).all(...sectors);
    const today = new Date();
    const twoDaysFromNow = new Date();
    twoDaysFromNow.setDate(today.getDate() + 2);

    for (const m of missions) {
      const endDate = new Date(m.end_date);
      if (endDate <= twoDaysFromNow && endDate >= today) {
        // Check if notification already exists for this mission and deadline
        const existing = await db.prepare("SELECT * FROM notifications WHERE mission_id = ? AND type = 'deadline' AND user_id = ?").get(m.id, user.id);
        if (!existing) {
          await createNotification(user.id, 'اقتراب موعد التسليم', `المهمة ${m.reference} ستنتهي قريباً (${m.end_date})`, 'deadline', m.id);
        }
      }
    }

    res.json({ success: true });
  });

  app.use('/api', (error: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const status = typeof error === 'object' && error !== null && 'status' in error
      && typeof error.status === 'number' && error.status >= 400 && error.status < 500
      ? error.status
      : 500;
    if (status >= 500) {
      console.error(`API request failed (${req.method} ${req.path}):`, error instanceof Error ? error.stack : 'Unknown error');
    } else {
      console.warn(`Rejected API request (${req.method} ${req.path}, ${status})`);
    }
    res.status(status).json({ error: status === 400 ? 'Invalid request body' : 'Internal server error' });
  });

  app.use((req, res, next) => {
    const requestedFile = req.path.toLowerCase().split('/').pop() || '';
    if (/^data\.db(?:-(?:journal|wal|shm))?$/.test(requestedFile)) {
      res.sendStatus(404);
      return;
    }
    next();
  });

  console.log("Setting up Vite middleware...");
  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        fs: { deny: ['**/data.db', '**/data.db-*'] },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log("Vite middleware attached");
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server is initializing...`);
    console.log(`Server running on http://${HOST}:${PORT}`);
    console.log(`Node Environment: ${process.env.NODE_ENV}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
