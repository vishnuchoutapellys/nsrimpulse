export type SessionRole = "STUDENT" | "COLLEGE_ADMIN" | "SUPER_ADMIN";
export type StoredSession = {
  role: SessionRole;
  token: string;
  studentUid?: string;
  expiresAt: number;
  lastActivity: number;
};

export const IDLE_TIMEOUT_MS = 2 * 60 * 1000;
export const WARNING_DURATION_MS = 30 * 1000;

function key(role: SessionRole) {
  return `nsr-session-${role}`;
}

export function createSession(role: SessionRole, token: string, studentUid?: string, now = Date.now()): StoredSession {
  let claims: unknown;
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) throw new Error("Invalid token");
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    claims = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")));
  } catch {
    throw new Error("The sign-in response contained an invalid session.");
  }
  if (!claims || typeof claims !== "object" || !("role" in claims) || claims.role !== role ||
      !("exp" in claims) || typeof claims.exp !== "number" || !Number.isFinite(claims.exp) ||
      (role === "STUDENT" && (!studentUid || !("studentUid" in claims) || claims.studentUid !== studentUid))) {
    throw new Error("The sign-in response contained an invalid session.");
  }
  const expiresAt = claims.exp * 1000;
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) throw new Error("The session has expired. Please sign in again.");
  return { role, token, ...(role === "STUDENT" ? { studentUid } : {}), expiresAt, lastActivity: now };
}

export function sessionDeadline(session: StoredSession) {
  return Math.min(session.expiresAt, session.lastActivity + IDLE_TIMEOUT_MS);
}

export function saveSession(storage: Storage, session: StoredSession) {
  storage.setItem(key(session.role), JSON.stringify(session));
}

export function clearSession(storage: Storage, role: SessionRole) {
  storage.removeItem(key(role));
}

export function readSession(storage: Storage, role: SessionRole, now = Date.now()): StoredSession | null {
  const raw = storage.getItem(key(role));
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    clearSession(storage, role);
    return null;
  }
  if (!value || typeof value !== "object" || !("role" in value) || value.role !== role ||
      !("token" in value) || typeof value.token !== "string" ||
      !("lastActivity" in value) || typeof value.lastActivity !== "number" ||
      !Number.isSafeInteger(value.lastActivity) || value.lastActivity <= 0 || value.lastActivity > now) {
    clearSession(storage, role);
    return null;
  }
  const studentUid = "studentUid" in value && typeof value.studentUid === "string" ? value.studentUid : undefined;
  let session: StoredSession;
  try {
    session = createSession(role, value.token, studentUid, value.lastActivity);
  } catch {
    clearSession(storage, role);
    return null;
  }
  if (sessionDeadline(session) <= now) {
    clearSession(storage, role);
    return null;
  }
  return session;
}

export function clearLegacyStudentSession(storage: Storage) {
  storage.removeItem("studentUid");
  storage.removeItem("accessToken");
}
