import { FormEvent, useState } from "react";
import { apiBase } from "./api";

type Props = {
  role: "admin" | "super-admin";
  onBack: (message?: string) => void;
};

export function AdminPasswordRecovery({ role, onBack }: Props) {
  const [step, setStep] = useState<"request" | "verify" | "reset">("request");
  const [challengeId, setChallengeId] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dark = role === "admin";
  const inputClass = dark
    ? "admin-recovery-input w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
    : "admin-recovery-input w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm";
  const labelClass = `flex flex-col gap-2 text-sm font-medium ${dark ? "text-slate-200" : "text-slate-700"}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    if (step === "reset" && form.get("newPassword") !== form.get("confirmPassword")) {
      setError("Passwords do not match.");
      return;
    }
    const endpoint = step === "request" ? "" : `/${step}`;
    const body = step === "request"
      ? { identifier: form.get("identifier") }
      : step === "verify"
        ? { challengeId, otp: form.get("otp") }
        : { resetToken, newPassword: form.get("newPassword") };
    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/api/v1/${role}/auth/forgot-password${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("The recovery service is unavailable. Please try again.");
      const result = await response.json() as { success?: boolean; message?: string; data?: { challengeId?: string; resetToken?: string }; error?: { message?: string } };
      if (!response.ok || !result.success) throw new Error(result.error?.message ?? "Unable to complete the request. Please try again.");
      if (step === "request") {
        if (!result.data?.challengeId) throw new Error("The recovery service returned an invalid response.");
        setChallengeId(result.data.challengeId);
        setMessage(result.message ?? "");
        setStep("verify");
      } else if (step === "verify") {
        if (!result.data?.resetToken) throw new Error("The recovery service returned an invalid response.");
        setResetToken(result.data.resetToken);
        setMessage("");
        setStep("reset");
      } else {
        onBack("Password reset successfully. Sign in with your new password.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The recovery service is unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="auth-recovery-instructions space-y-2">
        <div>
          <h1 className={`text-2xl font-bold ${dark ? "text-white" : "text-slate-900"}`}>Reset password</h1>
          <p className={`mt-2 text-sm ${dark ? "text-slate-400" : "text-slate-500"}`}>
            {step === "request" ? "Enter your Admin ID or registered email." : step === "verify" ? "Enter the six-digit verification code." : "Choose a new password."}
          </p>
        </div>
        {message && <p role="status" className={`text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>{message}</p>}
        {step === "verify" && <p className={`text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>Wait at least one minute before requesting another code.</p>}
      </div>
      <form onSubmit={submit} className="space-y-4">
        {step === "request" && <label className={labelClass}>Admin ID or registered email
          <input className={inputClass} name="identifier" placeholder="Enter your Admin ID or email" autoComplete="username" maxLength={254} required />
        </label>}
        {step === "verify" && <label className={labelClass}>Verification code
          <input className={inputClass} name="otp" placeholder="Enter the 6-digit code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
        </label>}
        {step === "reset" && <>
          <p className={`text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>Use 8–128 characters, including uppercase, lowercase, a number and a special character.</p>
          <label className={labelClass}>New password
            <input className={inputClass} name="newPassword" type="password" placeholder="Enter your new password" autoComplete="new-password" minLength={8} maxLength={128} required />
          </label>
          <label className={labelClass}>Confirm new password
            <input className={inputClass} name="confirmPassword" type="password" placeholder="Re-enter your new password" autoComplete="new-password" minLength={8} maxLength={128} required />
          </label>
        </>}
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-50">
          {busy ? "Please wait…" : step === "request" ? "Send code" : step === "verify" ? "Verify code" : "Reset password"}
        </button>
      </form>
      {step === "verify" && <button type="button" disabled={busy} onClick={() => { setStep("request"); setMessage(""); setError(""); setChallengeId(""); }} className="text-sm text-amber-600 hover:underline disabled:opacity-50">Request a new code</button>}
      <button type="button" disabled={busy} onClick={() => onBack()} className={`block text-sm hover:underline disabled:opacity-50 ${dark ? "text-slate-300" : "text-slate-600"}`}>Back to sign in</button>
    </div>
  );
}
