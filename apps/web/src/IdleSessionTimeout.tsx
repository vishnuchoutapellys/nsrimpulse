import { useEffect, useRef, useState } from "react";

const IDLE_TIMEOUT_MS = 2 * 60 * 1000;
const WARNING_DURATION_MS = 30 * 1000;

export function IdleSessionTimeout({ onTimeout }: { onTimeout: () => void }) {
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const onTimeoutRef = useRef(onTimeout);
  const resetRef = useRef<() => void>(() => {});

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  useEffect(() => {
    let warningTimer = 0;
    let logoutTimer = 0;
    let countdownTimer = 0;

    const clearTimers = () => {
      window.clearTimeout(warningTimer);
      window.clearTimeout(logoutTimer);
      window.clearInterval(countdownTimer);
    };

    const reset = () => {
      clearTimers();
      setSecondsRemaining(null);
      const logoutAt = Date.now() + IDLE_TIMEOUT_MS;
      warningTimer = window.setTimeout(() => {
        setSecondsRemaining(Math.ceil(WARNING_DURATION_MS / 1000));
        countdownTimer = window.setInterval(() => {
          setSecondsRemaining(Math.max(0, Math.ceil((logoutAt - Date.now()) / 1000)));
        }, 1000);
      }, IDLE_TIMEOUT_MS - WARNING_DURATION_MS);
      logoutTimer = window.setTimeout(() => onTimeoutRef.current(), IDLE_TIMEOUT_MS);
    };

    resetRef.current = reset;
    const handleActivity = () => reset();
    const activityEvents: Array<keyof WindowEventMap> = [
      "pointerdown",
      "pointermove",
      "keydown",
      "touchstart",
      "scroll",
    ];
    let lastPointerMove = 0;
    const handlePointerMove = () => {
      const now = Date.now();
      if (now - lastPointerMove < 1000) return;
      lastPointerMove = now;
      reset();
    };

    reset();
    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, eventName === "pointermove" ? handlePointerMove : handleActivity, { passive: true });
    });

    return () => {
      clearTimers();
      resetRef.current = () => {};
      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, eventName === "pointermove" ? handlePointerMove : handleActivity);
      });
    };
  }, []);

  if (secondsRemaining === null) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4">
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-session-title"
        aria-describedby="idle-session-message"
        className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"
      >
        <h2 id="idle-session-title" className="text-xl font-bold">Are you still there?</h2>
        <p id="idle-session-message" className="text-sm text-slate-600">
          You’ll be signed out in {secondsRemaining} seconds due to inactivity.
        </p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            onClick={() => onTimeoutRef.current()}
          >
            Log out now
          </button>
          <button
            type="button"
            autoFocus
            className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            onClick={() => resetRef.current()}
          >
            Stay signed in
          </button>
        </div>
      </section>
    </div>
  );
}
