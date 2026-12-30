import { spawn } from 'node:child_process';

const maxBackupBytes = 3 * 1024 * 1024;
const backupTimeoutMs = 120_000;

export class DatabaseBackupError extends Error {
  constructor(readonly code: 'CONFIGURATION' | 'UNAVAILABLE' | 'TOO_LARGE' | 'FAILED' | 'CANCELLED') {
    super(code);
  }
}

export function createDatabaseBackup(databaseUrl: string | undefined, executable: string | undefined, signal: AbortSignal): Promise<Buffer> {
  if (!databaseUrl || !executable) return Promise.reject(new DatabaseBackupError('CONFIGURATION'));
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    return Promise.reject(new DatabaseBackupError('CONFIGURATION'));
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) {
    return Promise.reject(new DatabaseBackupError('CONFIGURATION'));
  }
  const allowedOptions = new Set(['connection_limit', 'pool_timeout', 'schema', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey']);
  if ([...url.searchParams.keys()].some(key => !allowedOptions.has(key))) return Promise.reject(new DatabaseBackupError('CONFIGURATION'));

  let env: NodeJS.ProcessEnv;
  try {
    env = {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      WINDIR: process.env.WINDIR,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      HOME: process.env.HOME,
      SSL_CERT_FILE: process.env.SSL_CERT_FILE,
      SSL_CERT_DIR: process.env.SSL_CERT_DIR,
      PGHOST: url.hostname.replace(/^\[|\]$/g, ''),
      PGPORT: url.port || '5432',
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
      PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
      PGSSLMODE: url.searchParams.get('sslmode') ?? undefined,
      PGSSLROOTCERT: url.searchParams.get('sslrootcert') ?? undefined,
      PGSSLCERT: url.searchParams.get('sslcert') ?? undefined,
      PGSSLKEY: url.searchParams.get('sslkey') ?? undefined,
      PGCONNECT_TIMEOUT: '15',
    };
  } catch {
    return Promise.reject(new DatabaseBackupError('CONFIGURATION'));
  }

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DatabaseBackupError('CANCELLED'));
      return;
    }
    const child = spawn(executable, ['--format=custom', '--no-password'], {
      env, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
    });
    const chunks: Buffer[] = [];
    let bytes = 0;
    let failure: DatabaseBackupError | undefined;
    const stop = (error: DatabaseBackupError) => {
      failure ??= error;
      child.kill();
    };
    const cancel = () => stop(new DatabaseBackupError('CANCELLED'));
    const timer = setTimeout(() => stop(new DatabaseBackupError('FAILED')), backupTimeoutMs);
    signal.addEventListener('abort', cancel, { once: true });

    child.stdout.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > maxBackupBytes) {
        stop(new DatabaseBackupError('TOO_LARGE'));
      } else {
        chunks.push(chunk);
      }
    });
    child.on('error', () => { failure ??= new DatabaseBackupError('UNAVAILABLE'); });
    child.on('close', (code) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      if (failure) return reject(failure);
      if (code !== 0 || bytes < 5) return reject(new DatabaseBackupError('FAILED'));
      const backup = Buffer.concat(chunks, bytes);
      if (backup.subarray(0, 5).toString('ascii') !== 'PGDMP') return reject(new DatabaseBackupError('FAILED'));
      return resolve(backup);
    });
  });
}
