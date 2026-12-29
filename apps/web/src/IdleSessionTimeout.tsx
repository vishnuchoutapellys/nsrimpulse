export function IdleSessionTimeout({ secondsRemaining, onTimeout, onStay }: {
  secondsRemaining: number | null;
  onTimeout: () => void;
  onStay: () => void;
}) {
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
            onClick={onTimeout}
          >
            Log out now
          </button>
          <button
            type="button"
            autoFocus
            className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            onClick={onStay}
          >
            Stay signed in
          </button>
        </div>
      </section>
    </div>
  );
}
