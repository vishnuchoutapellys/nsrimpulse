import { useCallback, useEffect, useRef, useState } from "react";
import { apiBase } from "./api";
import { PageLoading } from "./ApiLoadingOverlay";
import { clearLegacyStudentSession, clearSession, createSession, IDLE_TIMEOUT_MS, readSession, saveSession, sessionDeadline, type SessionRole, type StoredSession, WARNING_DURATION_MS } from "./session";

type SessionState =
  | { status: "checking"; session: StoredSession | null }
  | { status: "unavailable"; session: StoredSession | null; message: string }
  | { status: "signed-out"; session: null }
  | { status: "active"; session: StoredSession };

async function validateSession(session: StoredSession, signal: AbortSignal) {
  const path = session.role === "STUDENT" ? "/auth/session"
    : session.role === "COLLEGE_ADMIN" ? "/admin/session" : "/super-admin/session";
  const response = await fetch(`${apiBase}/api/v1${path}`, {
    headers: { Authorization: `Bearer ${session.token}` },
    cache: "no-store",
    signal,
  });
  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok) throw new Error(response.status === 503 ? "The server is temporarily busy. Please try again shortly." : `Unable to verify your session (HTTP ${response.status}).`);
  const json: unknown = await response.json();
  if (!json || typeof json !== "object" || !("success" in json) || json.success !== true ||
      !("data" in json) || !json.data || typeof json.data !== "object") {
    throw new Error("The session verification response was invalid.");
  }
  if (session.role === "STUDENT") {
    if (!("studentUid" in json.data) || json.data.studentUid !== session.studentUid) throw new Error("The session verification response was invalid.");
  } else {
    if (!("adminId" in json.data) || typeof json.data.adminId !== "string") {
      throw new Error("The session verification response was invalid.");
    }
  }
  return true;
}

export function useRoleSession(role: SessionRole, active = true) {
  const [state, setState] = useState<SessionState>({ status: "checking", session: null });
  const [attempt, setAttempt] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const stateRef = useRef(state);
  const generation = useRef(0);
  stateRef.current = state;

  const signOut = useCallback(() => {
    generation.current += 1;
    try {
      clearSession(window.sessionStorage, role);
      if (role === "STUDENT") clearLegacyStudentSession(window.localStorage);
      setState({ status: "signed-out", session: null });
    } catch (error) {
      console.error("Unable to clear the browser session", error);
      setState({ status: "unavailable", session: null, message: "Unable to clear the stored session. Close this tab and clear this site's browser data." });
    }
  }, [role]);

  useEffect(() => {
    const controller = new AbortController();
    const currentGeneration = generation.current;
    async function restore() {
      let session: StoredSession | null = null;
      try {
        if (role === "STUDENT") clearLegacyStudentSession(window.localStorage);
        session = readSession(window.sessionStorage, role);
        if (!session) {
          setState({ status: "signed-out", session: null });
          return;
        }
        setState({ status: "checking", session });
        const valid = await validateSession(session, controller.signal);
        if (controller.signal.aborted || generation.current !== currentGeneration) return;
        if (!valid || sessionDeadline(session) <= Date.now()) {
          signOut();
          return;
        }
        setState({ status: "active", session });
      } catch (error) {
        if (controller.signal.aborted || generation.current !== currentGeneration) return;
        console.error("Unable to restore session", error);
        setState({ status: "unavailable", session, message: error instanceof Error ? error.message : "Unable to verify your session. Check your connection and try again." });
      }
    }
    void restore();
    return () => controller.abort();
  }, [role, attempt, signOut]);

  const signIn = useCallback((token: string, studentUid?: string) => {
    const session = createSession(role, token, studentUid);
    try {
      if (role === "STUDENT") clearLegacyStudentSession(window.localStorage);
      saveSession(window.sessionStorage, session);
    } catch (error) {
      console.error("Unable to save the browser session", error);
      throw new Error("Unable to save your session in this browser. Check site storage settings and try again.");
    }
    generation.current += 1;
    setState({ status: "active", session });
  }, [role]);

  const activity = useCallback(() => {
    const current = stateRef.current;
    if (current.status !== "active") return;
    const now = Date.now();
    if (sessionDeadline(current.session) <= now) {
      signOut();
      return;
    }
    const updated = { ...current.session, lastActivity: now };
    try {
      saveSession(window.sessionStorage, updated);
      setState({ status: "active", session: updated });
    } catch (error) {
      console.error("Unable to update the browser session", error);
      setState({ status: "unavailable", session: current.session, message: "Unable to update your session. Check site storage settings and retry." });
    }
  }, [signOut]);

  useEffect(() => {
    const session = state.session;
    setSecondsRemaining(null);
    if (!session) return;
    const remaining = sessionDeadline(session) - Date.now();
    if (remaining <= 0) {
      signOut();
      return;
    }
    const expiryTimer = window.setTimeout(signOut, remaining);
    let warningTimer = 0;
    let countdownTimer = 0;
    if (state.status === "active" && active) {
      const showWarning = () => {
        const update = () => setSecondsRemaining(Math.max(0, Math.ceil((session.lastActivity + IDLE_TIMEOUT_MS - Date.now()) / 1000)));
        update();
        countdownTimer = window.setInterval(update, 1000);
      };
      warningTimer = window.setTimeout(showWarning, Math.max(0, session.lastActivity + IDLE_TIMEOUT_MS - WARNING_DURATION_MS - Date.now()));
    }
    const checkDeadline = () => {
      if (sessionDeadline(session) <= Date.now()) signOut();
    };
    document.addEventListener("visibilitychange", checkDeadline);
    return () => {
      window.clearTimeout(expiryTimer);
      window.clearTimeout(warningTimer);
      window.clearInterval(countdownTimer);
      document.removeEventListener("visibilitychange", checkDeadline);
    };
  }, [state, active, signOut]);

  useEffect(() => {
    if (state.status !== "active" || !active) return;
    let lastPointerMove = 0;
    const pointerMove = () => {
      const now = Date.now();
      if (now - lastPointerMove < 1000) return;
      lastPointerMove = now;
      activity();
    };
    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach(event => window.addEventListener(event, activity, { passive: true }));
    window.addEventListener("pointermove", pointerMove, { passive: true });
    return () => {
      events.forEach(event => window.removeEventListener(event, activity));
      window.removeEventListener("pointermove", pointerMove);
    };
  }, [state.status, active, activity]);

  return { ...state, secondsRemaining, signIn, signOut, staySignedIn: activity, retry: () => setAttempt(value => value + 1) };
}

export function SessionRecovery({ message, onRetry, onSignOut }: { message?: string; onRetry: () => void; onSignOut: () => void }) {
  if (!message) return <PageLoading message="Verifying your session..." />;
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-slate-900">Session verification unavailable</h1>
        <p role="alert" className="mt-2 text-sm text-red-700">{message}</p>
        <div className="mt-4 flex gap-3">
          <button type="button" onClick={onRetry} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-white">Retry</button>
          <button type="button" onClick={onSignOut} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-700">Sign out</button>
        </div>
      </section>
    </main>
  );
}
