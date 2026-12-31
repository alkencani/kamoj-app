import fs from 'fs';
import http from 'http';
import path from 'path';
import { createApp } from './app.ts';
import { hashPassword } from './auth.ts';
import { loadConfig, logError, logInfo } from './config.ts';
import { MemoryRepository } from './repositories/memoryRepository.ts';
import { PostgresRepository } from './repositories/postgresRepository.ts';
import { DataRepository } from './repositories/types.ts';
import { OrderEventHub } from './sse.ts';
import { attachRealtimeWebSocket } from './ws.ts';

async function ensureInitialAdminFromEnv(repo: DataRepository): Promise<void> {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const fullName = (process.env.ADMIN_NAME || 'Admin KamOjek').trim() || 'Admin KamOjek';

  if (!email || !password) return;
  if (password.length < 8) {
    logError('ADMIN_PASSWORD di env terlalu pendek (minimal 8 karakter); akun admin awal tidak dibuat.');
    return;
  }

  const existing = await repo.findUserByEmail(email);
  if (existing) {
    if (existing.role !== 'admin') {
      await repo.adminUpdateUser(existing.id, { role: 'admin', isActive: true });
    }
    return;
  }

  const passwordHash = await hashPassword(password);
  const { user } = await repo.createUser({
    email,
    fullName,
    passwordHash,
    role: 'admin',
  });
  logInfo('Akun Admin awal dibuat dari environment variable.', {
    userId: user.id,
    email: user.email,
  });
}

async function start() {
  const config = loadConfig();

  let repo: DataRepository;
  let storageMode: 'postgres' | 'file' | 'memory';
  let databaseConfigured = false;
  const fallbackStorePath = path.join(config.dataDir, 'store.json');

  if (config.databaseUrl) {
    const pgRepo = new PostgresRepository(config.databaseUrl);
    const ok = await pgRepo.ping();
    if (ok) {
      repo = pgRepo;
      storageMode = 'postgres';
      databaseConfigured = true;
    } else {
      await pgRepo.close().catch(() => {});
      logError(
        'Gagal terhubung ke DATABASE_URL — server beralih ke database lokal berbasis file di DATA_DIR.'
      );
      repo = new MemoryRepository({ persistFilePath: fallbackStorePath });
      storageMode = 'file';
      databaseConfigured = false;
    }
  } else {
    logInfo(
      'DATABASE_URL belum diatur — server berjalan dengan penyimpanan lokal persisten berbasis file di DATA_DIR.'
    );
    repo = new MemoryRepository({ persistFilePath: fallbackStorePath });
    storageMode = 'file';
    databaseConfigured = false;
  }

  await ensureInitialAdminFromEnv(repo);

  if (config.usingEphemeralJwtSecret) {
    logInfo('JWT_SECRET kosong — memakai secret sementara khusus sesi lokal/dev.');
  }

  const staticDir = path.resolve(process.cwd(), 'dist');
  const webDistAvailable = fs.existsSync(path.join(staticDir, 'index.html'));
  const hub = new OrderEventHub();

  const app = createApp({
    config,
    repo,
    storageMode,
    databaseConfigured,
    staticDir,
    hub,
  });

  const httpServer = http.createServer(app);
  const closeWs = attachRealtimeWebSocket(httpServer, { config, repo, hub });

  httpServer.listen(config.port, config.host, () => {
    logInfo('KamOjek server aktif', {
      host: config.host,
      port: config.port,
      nodeEnv: config.nodeEnv,
      storageMode,
      database: databaseConfigured ? 'terhubung' : 'lokal_file',
      storageDriver: config.storage?.s3Configured ? 's3' : 'local',
      webDistAvailable,
      corsOrigins: config.corsOrigins,
    });
  });

  const shutdown = async () => {
    logInfo('Mematikan KamOjek server...');
    closeWs();
    httpServer.close(async () => {
      await repo.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  logError('Server gagal dijalankan', {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
