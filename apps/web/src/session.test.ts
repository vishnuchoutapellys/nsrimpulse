import { describe, expect, it } from "vitest";
import { clearLegacyStudentSession, clearSession, createSession, IDLE_TIMEOUT_MS, readSession, saveSession, sessionDeadline, type SessionRole } from "./session";

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() { return this.items.size; }
  clear() { this.items.clear(); }
  getItem(key: string) { return this.items.get(key) ?? null; }
  key(index: number) { return Array.from(this.items.keys())[index] ?? null; }
  removeItem(key: string) { this.items.delete(key); }
  setItem(key: string, value: string) { this.items.set(key, value); }
}

const now = 1800000000000;
function token(role: SessionRole, exp = (now + 600000) / 1000, studentUid = "5540463") {
  return `header.${btoa(JSON.stringify({ role, exp, ...(role === "STUDENT" ? { studentUid } : {}) }))}.signature`;
}

describe("role sessions", () => {
  it.each<SessionRole>(["STUDENT", "COLLEGE_ADMIN", "SUPER_ADMIN"])("restores %s without changing its idle deadline", role => {
    const storage = new MemoryStorage();
    const session = createSession(role, token(role), role === "STUDENT" ? "5540463" : undefined, now);
    saveSession(storage, session);
    expect(readSession(storage, role, now + 60000)).toEqual(session);
    expect(sessionDeadline(readSession(storage, role, now + 60000)!)).toBe(now + IDLE_TIMEOUT_MS);
    expect(readSession(storage, role, now + IDLE_TIMEOUT_MS)).toBeNull();
    expect(storage.length).toBe(0);
  });

  it("isolates roles and clears only the signed-out role", () => {
    const storage = new MemoryStorage();
    saveSession(storage, createSession("COLLEGE_ADMIN", token("COLLEGE_ADMIN"), undefined, now));
    saveSession(storage, createSession("SUPER_ADMIN", token("SUPER_ADMIN"), undefined, now));
    clearSession(storage, "COLLEGE_ADMIN");
    expect(readSession(storage, "COLLEGE_ADMIN", now)).toBeNull();
    expect(readSession(storage, "SUPER_ADMIN", now)?.role).toBe("SUPER_ADMIN");
  });

  it("rejects expired, malformed, mismatched and future-dated sessions", () => {
    const storage = new MemoryStorage();
    expect(() => createSession("STUDENT", token("COLLEGE_ADMIN"), "5540463", now)).toThrow();
    expect(() => createSession("STUDENT", token("STUDENT"), "5540464", now)).toThrow();
    expect(() => createSession("STUDENT", token("STUDENT", now / 1000), "5540463", now)).toThrow();
    saveSession(storage, createSession("STUDENT", token("STUDENT", (now + 30000) / 1000), "5540463", now));
    expect(readSession(storage, "STUDENT", now + 30000)).toBeNull();
    storage.setItem("nsr-session-STUDENT", "{");
    expect(readSession(storage, "STUDENT", now)).toBeNull();
    saveSession(storage, createSession("STUDENT", token("STUDENT"), "5540463", now + 1000));
    expect(readSession(storage, "STUDENT", now)).toBeNull();
  });

  it("removes the previous long-lived student local-storage entries", () => {
    const storage = new MemoryStorage();
    storage.setItem("studentUid", "5540463");
    storage.setItem("accessToken", "old-token");
    storage.setItem("other", "preserved");
    clearLegacyStudentSession(storage);
    expect(storage.getItem("studentUid")).toBeNull();
    expect(storage.getItem("accessToken")).toBeNull();
    expect(storage.getItem("other")).toBe("preserved");
  });
});
