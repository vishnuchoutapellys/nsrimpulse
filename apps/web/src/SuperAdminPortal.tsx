import {
  ArrowUpRight,
  BookOpen,
  Building2,
  Download,
  Eye,
  EyeOff,
  FileText,
  Home,
  LockKeyhole,
  LogOut,
  Pencil,
  Plus,
  Printer,
  ShieldCheck as SearchIcon,
  ShieldCheck,
  Trash2,
  UserRound as UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import nsrLogo from "../../assets/nsrLogo.png";
import { apiBase } from "./api";
import { IdleSessionTimeout } from "./IdleSessionTimeout";
import { formatINR } from "./money";
import { SuperAdminOverview as SuperAdminAnalyticsOverview } from "./SuperAdminOverview";
import { AuditLogs } from "./AuditLogs";
import { SessionRecovery, useRoleSession } from "./useRoleSession";
import { AdminPasswordRecovery } from "./AdminPasswordRecovery";
import { PageLoading } from "./ApiLoadingOverlay";

type SuperAdminView = "dashboard" | "admins" | "search" | "reports" | "fees" | "audit" | "backup";
type SuperAdminContext = {
  superAdmin: { id: string; email: string; adminId: string };
  colleges: Array<{ id: string; name: string; branches: Array<{ id: string; name: string }> }>;
  locations: Array<{ id: string; name: string; stateName: string }>;
  courses: Array<{ id: string; name: string; programType: string }>;
  admins: Array<{
    id: string;
    adminId: string;
    email: string;
    isActive: boolean;
    accountStatus: "ACTIVE" | "HOLD" | "BLOCKED";
    scopes: Array<{
      college: { id: string; name: string };
      branch: { id: string; name: string } | null;
    }>;
  }>;
};
type SuperAdminOverviewData = {
  totalStudents: number;
  activeStudents: number;
  recentStudents: number;
  branches: Array<{ branchId: string; branchName: string; collegeName: string; studentCount: number }>;
  courses: Array<{ courseId: string; courseName: string; programType: string; studentCount: number }>;
  admissionsByYear: Array<{ year: number; studentCount: number }>;
  studentsByStatus: Array<{ status: string; studentCount: number }>;
};

type FeeReportData = {
  summary: {
    totalStudents: number;
    totalAssignedAmount: number;
    totalBookDhobiFee: number;
    totalDiscountsGiven: number;
    totalNetPayable: number;
  };
  records: Array<{
    id: string;
    studentName: string;
    studentUid: string;
    collegeName: string;
    branchName: string;
    courseName: string;
    academicYear: string;
    baseAmount: number;
    studentDiscountTotal: number;
    netPayable: number;
  }>;
};

export function getFeeReportFilterLabels(
  colleges: SuperAdminContext["colleges"],
  collegeId: string,
  branchId: string,
  academicYear: string,
) {
  const college = colleges.find(item => item.id === collegeId);
  return {
    college: collegeId ? college?.name ?? collegeId : "All",
    branch: branchId ? college?.branches.find(item => item.id === branchId)?.name ?? branchId : "All",
    academicYear: academicYear || "All",
  };
}

export function SuperAdminPortal({
  onBack = () => { },
  onStudentLogin = () => { },
}: {
  onBack?: () => void;
  onStudentLogin?: () => void;
}) {
  const session = useRoleSession("SUPER_ADMIN");
  return session.status === "active" ? (
    <>
      <IdleSessionTimeout secondsRemaining={session.secondsRemaining} onTimeout={session.signOut} onStay={session.staySignedIn} />
      <SuperAdminWorkspace token={session.session.token} onLogout={session.signOut} onBack={onBack} />
    </>
  ) : session.status === "signed-out" ? (
    <SuperAdminLogin onAuthenticated={session.signIn} onBack={onBack} onStudentLogin={onStudentLogin} />
  ) : (
    <SessionRecovery message={session.status === "unavailable" ? session.message : undefined} onRetry={session.retry} onSignOut={session.signOut} />
  );
}

function SuperAdminLogin({
  onAuthenticated,
  onBack,
}: {
  onAuthenticated: (token: string) => void;
  onBack: () => void;
  onStudentLogin: () => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/api/v1/super-admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok || !result.success)
        throw new Error(result.error?.message ?? result.message ?? "Unable to sign in");
      onAuthenticated(result.data.token);
    } catch (reason: any) {
      setError(reason.message || "Unable to sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-800 flex items-center justify-center p-4 font-sans selection:bg-amber-500 selection:text-white">
      <main className="w-full max-w-4xl bg-white border border-slate-200/80 rounded-3xl shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <section className="md:col-span-5 bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-slate-50 p-8 flex flex-col justify-between border-b md:border-b-0 md:border-r border-slate-200/80">
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <img className="h-10 w-auto object-contain" src={nsrLogo} alt="NSR Impulse" />
              <button
                onClick={onBack}
                className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-amber-600 transition"
              >
                <Home size={18} />
              </button>
            </div>
            <div className="space-y-2 pt-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-700 text-xs font-semibold">
                <ShieldCheck size={13} /> Master Governance
              </span>
              <h2 className="text-2xl font-bold text-slate-900 leading-tight">
                Super Admin <span className="text-amber-600 italic font-serif">Control.</span>
              </h2>
            </div>
          </div>
          <p className="text-xs text-slate-500 italic mt-8 border-t border-slate-200/60 pt-4">
            Manage campuses, credentials, and institutional audits across NSR Impulse.
          </p>
        </section>

        <section className="md:col-span-7 p-8 space-y-6 flex flex-col justify-center">
          {recovering ? <AdminPasswordRecovery role="super-admin" onBack={(message) => { setRecovering(false); setError(""); setNotice(message ?? ""); }} /> : <>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Sign in</h1>
            <p className="text-xs text-slate-500 mt-1">Authorized master credentials required.</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Super Admin ID or Email</label>
              <div className="relative flex items-center">
                <UserRound size={17} className="absolute left-3.5 text-slate-400" />
                <input
                  name="adminId"
                  placeholder="superadmin@nsrimpulse.com"
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm focus:bg-white focus:border-amber-500 focus:outline-none transition"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Password</label>
              <div className="relative flex items-center">
                <LockKeyhole size={17} className="absolute left-3.5 text-slate-400" />
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm focus:bg-white focus:border-amber-500 focus:outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
            {error && <p className="text-xs font-medium text-red-600 bg-red-50 p-3 rounded-xl border border-red-200">{error}</p>}

            <button
              disabled={busy}
              className="w-full py-3.5 rounded-xl bg-amber-500 text-white font-bold hover:bg-amber-600 transition shadow-md shadow-amber-500/20 disabled:opacity-50 text-sm"
            >
              Sign in as Super Admin
            </button>
            <button type="button" onClick={() => { setRecovering(true); setNotice(""); setError(""); }} className="text-sm text-amber-700 hover:underline">Forgot Password?</button>
          </form>
          </>}
        </section>
      </main>
    </div>
  );
}

function SuperAdminWorkspace({
  token,
  onLogout,
  onBack,
}: {
  token: string;
  onLogout: () => void;
  onBack: () => void;
}) {
  const [context, setContext] = useState<SuperAdminContext | null>(null);
  const [view, setView] = useState<SuperAdminView>("dashboard");
  const [contextError, setContextError] = useState("");

  const loadContext = async () => {
    setContextError("");
    try {
      const res = await fetch(`${apiBase}/api/v1/super-admin/context`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? `Unable to load Super Admin context (HTTP ${res.status}).`);
      }
      setContext(json.data);
    } catch (reason) {
      setContextError(reason instanceof Error ? reason.message : "Unable to load Super Admin context.");
    }
  };

  useEffect(() => {
    void loadContext();
  }, [token]);

  if (!context && !contextError)
    return <PageLoading message="Loading Super Admin..." />;

  if (!context)
    return (
      <main className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-6">
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Unable to load Super Admin</h1>
          <p role="alert" className="mt-2 text-sm text-red-700">{contextError}</p>
          <p className="mt-3 text-xs text-slate-500">Try again shortly. If the problem persists, check the backend logs and database connection.</p>
          <div className="mt-5 flex gap-3">
            <button onClick={() => void loadContext()} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-white">Retry</button>
            <button onClick={onLogout} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-700">Sign out</button>
          </div>
        </section>
      </main>
    );

  return (
    <div className={`super-admin-workspace ${view === "reports" ? "super-admin-workspace--fee-reports" : ""} min-h-screen bg-[#F8F9FA] text-slate-800 flex flex-col font-sans`}>
      <header className="portal-app-header h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-50">
        <button onClick={() => setView("dashboard")} className="portal-app-brand flex items-center gap-2" aria-label="Go to Super Admin overview">
          <img className="portal-app-logo" src={nsrLogo} alt="NSR Impulse Educational Institutions" />
        </button>
        <div className="portal-app-actions flex items-center gap-3">
          <span className="portal-app-id text-xs font-mono px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 font-semibold">
            {context.superAdmin?.adminId || context.superAdmin?.email}
          </span>
          <button
            onClick={onLogout}
            className="portal-app-logout flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition text-xs font-bold"
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>

      <div className="super-admin-layout flex-1 grid grid-cols-1 lg:grid-cols-12">
        <aside className="super-admin-sidebar lg:col-span-3 bg-white border-r border-slate-200 p-6 space-y-6">
          <div className="super-admin-role p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10">
            <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">Role</span>
            <strong className="text-slate-900 text-sm font-bold">Super Administrator</strong>
          </div>

          <nav className="space-y-1">
            <button
              onClick={() => setView("dashboard")}
              aria-current={view === "dashboard" ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition ${view === "dashboard" ? "bg-amber-500 text-white shadow-md shadow-amber-500/20" : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              <BookOpen size={16} /> Overview
            </button>
            <button
              onClick={() => setView("admins")}
              aria-current={view === "admins" ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition ${view === "admins" ? "bg-amber-500 text-white shadow-md shadow-amber-500/20" : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              <UserPlus size={16} /> Manage College Admins
            </button>
            <button
              onClick={() => setView("search")}
              aria-current={view === "search" ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition ${view === "search" ? "bg-amber-500 text-white shadow-md shadow-amber-500/20" : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              <SearchIcon size={16} /> Global Student Search
            </button>
            <button
              onClick={() => setView("reports")}
              aria-current={view === "reports" ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition ${view === "reports" ? "bg-amber-500 text-white shadow-md shadow-amber-500/20" : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              <FileText size={16} /> System Fee Reports
            </button>
            <button
              onClick={() => setView("fees")}
              aria-current={view === "fees" ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition ${view === "fees" ? "bg-amber-500 text-white shadow-md shadow-amber-500/20" : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              <BookOpen size={16} /> Student Discounts
            </button>
            <button
              onClick={() => setView("audit")}
              aria-current={view === "audit" ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition ${view === "audit" ? "bg-amber-500 text-white shadow-md shadow-amber-500/20" : "text-slate-600 hover:bg-slate-50"}`}
            >
              <ShieldCheck size={16} /> Audit Logs
            </button>
            <button
              onClick={() => setView("backup")}
              aria-current={view === "backup" ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold transition ${view === "backup" ? "bg-amber-500 text-white shadow-md shadow-amber-500/20" : "text-slate-600 hover:bg-slate-50"}`}
            >
              <Download size={16} /> Database Backup
            </button>
          </nav>
        </aside>

        <main className="super-admin-content lg:col-span-9 p-8 bg-[#F8F9FA] space-y-6">
          {view === "dashboard" && <SuperAdminAnalyticsOverview token={token} context={context} />}
          {view === "admins" && <ManageAdmins token={token} context={context} onRefresh={loadContext} />}
          {view === "search" && <GlobalStudentSearch token={token} context={context} />}
          {view === "fees" && <StudentFeeGovernance token={token} context={context} onRefresh={loadContext} />}
          {view === "reports" && <SystemFeeReports token={token} context={context} />}
          {view === "audit" && <AuditLogs token={token} colleges={context.colleges} />}
          {view === "backup" && <DatabaseBackup token={token} />}
        </main>
      </div>
    </div>
  );
}

function DatabaseBackup({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function downloadBackup() {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`${apiBase}/api/v1/super-admin/database-backup`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!response.ok) {
        if (response.headers.get("content-type")?.includes("application/json")) {
          const result = await response.json() as { error?: { message?: string } };
          throw new Error(result.error?.message ?? "Unable to create the database backup.");
        }
        throw new Error(`Unable to create the database backup (HTTP ${response.status}).`);
      }
      const blob = await response.blob();
      if (blob.size < 5 || await blob.slice(0, 5).text() !== "PGDMP") throw new Error("The backup response is invalid. Please try again.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `nsrimpulse-${new Date().toISOString().slice(0, 10)}.backup`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMessage("Backup download started. Store the file securely.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to create the database backup.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-3xl p-6 space-y-3">
      <h2 className="text-lg font-bold text-slate-900">Database Backup</h2>
      <p className="text-sm text-slate-600">Download a PostgreSQL backup of the database configured on this server. The file contains sensitive information; store it securely.</p>
      <p className="text-sm font-semibold text-amber-700">Local use only when configured. Vercel downloads and automatic backups are not configured. Local downloads are limited to 3 MB.</p>
      <button type="button" onClick={() => void downloadBackup()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-50">
        <Download size={16} /> {busy ? "Creating backup..." : "Download backup"}
      </button>
      {message && <p role="status" className="text-sm text-green-700">{message}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <p className="text-xs text-slate-500">Test recovery in a separate database. This download does not include external files or provider configuration.</p>
    </section>
  );
}


function CollegeActions({ token, context, onRefresh }: { token: string; context: SuperAdminContext; onRefresh: () => Promise<void> }) {
  const [mode, setMode] = useState<"add" | "delete" | null>(null);
  const [collegeName, setCollegeName] = useState("");
  const [location, setLocation] = useState("");
  const [selectedDelete, setSelectedDelete] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function checkResponse(response: Response) {
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) throw new Error(result?.error?.message ?? `Request failed (HTTP ${response.status}).`);
  }

  async function addCollege(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = collegeName.trim();
    if (!window.confirm(`Add "${name}" as a new college?`)) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${apiBase}/api/v1/super-admin/colleges`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name, location: location.trim() })
      });
      await checkResponse(response);
      setCollegeName("");
      setLocation("");
      setMode(null);
      setMessage("College added successfully.");
      await onRefresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to add college.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCollege() {
    if (!selectedDelete) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${apiBase}/api/v1/super-admin/colleges/${encodeURIComponent(selectedDelete.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      await checkResponse(response);
      setMessage(`${selectedDelete.name} deleted successfully.`);
      setSelectedDelete(null);
      await onRefresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete college.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Add college" title="Add college" onClick={() => { setError(""); setMode("add"); }} className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700 hover:bg-emerald-100">
          <Plus size={18} />
        </button>
        <button type="button" aria-label="Delete college" title="Delete college" onClick={() => { setError(""); setMode("delete"); }} className="rounded-xl bg-red-50 p-2.5 text-red-600 hover:bg-red-100">
          <Trash2 size={18} />
        </button>
      </div>
      {message && <p role="status" className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3">{message}</p>}
      {mode === "add" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="add-college-title" className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 id="add-college-title" className="text-lg font-bold text-slate-900">Add New College</h4>
              <button type="button" aria-label="Close" onClick={() => setMode(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
            </div>
            {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
            <form onSubmit={addCollege} className="space-y-4">
              <label className="block text-xs font-semibold text-slate-600">College name
                <input value={collegeName} onChange={(event) => setCollegeName(event.target.value)} required minLength={2} maxLength={120} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm" />
              </label>
              <label className="block text-xs font-semibold text-slate-600">Location
                <input value={location} onChange={(event) => setLocation(event.target.value)} required minLength={2} maxLength={120} placeholder="Enter city or area" className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm" />
              </label>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setMode(null)} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
                <button disabled={busy} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? "Adding..." : "Add College"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
      {mode === "delete" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="delete-college-title" className="w-full max-w-2xl space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 id="delete-college-title" className="text-lg font-bold text-slate-900">Delete College</h4>
              <button type="button" aria-label="Close" onClick={() => setMode(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
            </div>
            <p className="text-sm text-slate-500">Colleges with students or assigned College Admins cannot be deleted.</p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">College</th><th className="px-4 py-3">Branches</th><th className="px-4 py-3 text-right">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {context.colleges.map(college => (
                    <tr key={college.id}>
                      <td className="px-4 py-3 font-semibold text-slate-800">{college.name}</td>
                      <td className="px-4 py-3 text-slate-500">{college.branches.length}</td>
                      <td className="px-4 py-3 text-right"><button type="button" aria-label={`Delete ${college.name}`} onClick={() => setSelectedDelete({ id: college.id, name: college.name })} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={16} /></button></td>
                    </tr>
                  ))}
                  {!context.colleges.length && <tr><td className="px-4 py-5 text-center text-slate-400" colSpan={3}>No colleges found.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
      {selectedDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <section role="alertdialog" aria-modal="true" aria-labelledby="confirm-delete-title" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h4 id="confirm-delete-title" className="text-lg font-bold text-slate-900">Confirm college deletion</h4>
            <p className="text-sm text-slate-600">Delete <strong>{selectedDelete.name}</strong>? This cannot be undone.</p>
            {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setSelectedDelete(null)} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
              <button type="button" disabled={busy} onClick={() => void deleteCollege()} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? "Deleting..." : "Delete College"}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function AdminDirectory({ token, admins, onRefresh }: { token: string; admins: SuperAdminContext["admins"]; onRefresh: () => Promise<void> }) {
  const [editingAdmin, setEditingAdmin] = useState<SuperAdminContext["admins"][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function saveAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingAdmin) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${apiBase}/api/v1/super-admin/admins/${encodeURIComponent(editingAdmin.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ adminId: values.get("adminId"), email: values.get("email"), accountStatus: values.get("accountStatus") })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) throw new Error(result?.error?.message ?? `Request failed (HTTP ${response.status}).`);
      setEditingAdmin(null);
      await onRefresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update College Admin.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="super-admin-table-scroll bg-white border border-slate-200 rounded-2xl overflow-x-auto" role="region" aria-label="College Admin accounts" tabIndex={0}>
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-400 uppercase font-bold">
            <tr><th className="px-4 py-3">Admin ID & Email</th><th className="px-4 py-3">College</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {admins.map(admin => (
              <tr key={admin.id}>
                <td className="px-4 py-3"><strong className="text-slate-900">{admin.adminId}</strong><div className="text-[10px] text-slate-400">{admin.email}</div></td>
                <td className="px-4 py-3">{admin.scopes?.[0]?.college?.name || "All Colleges"}{admin.scopes?.[0]?.branch && <div className="text-[10px] text-slate-400">{admin.scopes[0].branch.name}</div>}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${admin.accountStatus === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : admin.accountStatus === "HOLD" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700"}`}>{admin.accountStatus === "HOLD" ? "Hold" : admin.accountStatus === "BLOCKED" ? "Blocked" : "Active"}</span></td>
                <td className="px-4 py-3 text-right"><button type="button" aria-label={`Edit ${admin.adminId}`} title="Edit College Admin" onClick={() => { setError(""); setEditingAdmin(admin); }} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><Pencil size={15} /></button></td>
              </tr>
            ))}
            {!admins.length && <tr><td className="px-4 py-6 text-center text-slate-400" colSpan={4}>No College Admin accounts found.</td></tr>}
          </tbody>
        </table>
      </div>
      {editingAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="edit-admin-title" className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 id="edit-admin-title" className="text-lg font-bold text-slate-900">Edit College Admin</h4>
              <button type="button" aria-label="Close" onClick={() => setEditingAdmin(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
            </div>
            <form onSubmit={saveAdmin} className="space-y-4">
              {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
              <label className="block text-xs font-semibold text-slate-600">Admin ID<input name="adminId" defaultValue={editingAdmin.adminId} required minLength={8} maxLength={40} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm" /></label>
              <label className="block text-xs font-semibold text-slate-600">Email<input name="email" type="email" defaultValue={editingAdmin.email} required maxLength={254} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm" /></label>
              <label className="block text-xs font-semibold text-slate-600">Account status
                <select name="accountStatus" defaultValue={editingAdmin.accountStatus} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
                  <option value="ACTIVE">Active</option><option value="HOLD">Hold</option><option value="BLOCKED">Blocked</option>
                </select>
              </label>
              <p className="text-xs text-slate-500">College: {editingAdmin.scopes[0]?.college.name ?? "No college assigned"}</p>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setEditingAdmin(null)} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
                <button disabled={busy} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving..." : "Save Changes"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

function ManageAdmins({ token, context, onRefresh }: { token: string; context: SuperAdminContext; onRefresh: () => Promise<void> }) {
  const [adminId, setAdminId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedCollegeId, setSelectedCollegeId] = useState(context.colleges[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!context.colleges.some((college) => college.id === selectedCollegeId)) {
      setSelectedCollegeId(context.colleges[0]?.id ?? "");
    }
  }, [context.colleges, selectedCollegeId]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const passwordProblems = [
      password.length < 8 && "at least 8 characters",
      password.length > 128 && "no more than 128 characters",
      !/[A-Z]/.test(password) && "an uppercase letter",
      !/[a-z]/.test(password) && "a lowercase letter",
      !/\d/.test(password) && "a number",
      !/[^A-Za-z0-9]/.test(password) && "a special character"
    ].filter((problem): problem is string => Boolean(problem));
    if (passwordProblems.length) {
      setError(`Password must include ${passwordProblems.join(", ")}.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${apiBase}/api/v1/super-admin/admins`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ adminId, email, password, collegeId: selectedCollegeId }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.success) {
        const detailMessages = Array.isArray(result?.error?.details)
          ? result.error.details.map((detail: { message?: string }) => detail.message).filter(Boolean)
          : [];
        throw new Error(detailMessages.length ? detailMessages.join(". ") : result?.error?.message ?? `Request failed (HTTP ${res.status}).`);
      }
      if (res.ok) {
        setAdminId(""); setEmail(""); setPassword("");
        await onRefresh();
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to create College Admin account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-lg font-bold text-slate-900">Provision College Admin</h3>
          <CollegeActions token={token} context={context} onRefresh={onRefresh} />
        </div>
        {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs focus:bg-white" placeholder="Admin ID" value={adminId} onChange={e => setAdminId(e.target.value)} required />
            <input className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs focus:bg-white" type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
          </div>
          <label className="block text-xs font-semibold text-slate-600">
            Password
            <input className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs focus:bg-white" type="password" placeholder="Create a secure password" value={password} onChange={e => setPassword(e.target.value)} minLength={8} maxLength={128} autoComplete="new-password" required />
            <span className="mt-1 block text-[11px] font-normal text-slate-500">At least 8 characters, with uppercase and lowercase letters, a number, and a special character.</span>
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            College
            <select className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs focus:bg-white" value={selectedCollegeId} onChange={e => setSelectedCollegeId(e.target.value)} required disabled={!context.colleges.length}>
              {context.colleges.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <p className="text-xs text-slate-500">This College Admin can manage the current college branch details only.</p>
          <button disabled={busy || !context.colleges.length} className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 rounded-xl text-xs transition shadow-md shadow-amber-500/20">
            Create Account
          </button>
        </form>
      </div>

      <AdminDirectory token={token} admins={context.admins} onRefresh={onRefresh} />
    </div>
  );
}
function GlobalStudentSearch({ token, context }: { token: string; context: SuperAdminContext }) {
  const [query, setQuery] = useState("");
  const [selectedCollege, setSelectedCollege] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [sessionYear, setSessionYear] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  // Edit Modal State
  const [editingStudent, setEditingStudent] = useState<any | null>(null);

  const activeCollege = context.colleges.find(c => c.id === selectedCollege);

  const search = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSearched(true);
    try {
      const params = new URLSearchParams();
      if (query) params.append("query", query);
      if (selectedCollege) params.append("collegeId", selectedCollege);
      if (selectedBranch) params.append("branchId", selectedBranch);
      if (sessionYear) params.append("session", sessionYear);

      const res = await fetch(`${apiBase}/api/v1/super-admin/students/search?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || "Unable to search the student directory.");
      setResults(json.data);
    } catch (reason) {
      setResults([]);
      setError(reason instanceof Error ? reason.message : "Unable to search the student directory.");
    } finally {
      setBusy(false);
    }
  };

  // Handle Delete Student
  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete student ${name}? This action cannot be undone.`)) return;

    try {
      const res = await fetch(`${apiBase}/api/v1/super-admin/students/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (json.success) {
        setResults(results.filter(st => st.id !== id));
        alert("Student deleted successfully.");
      } else {
        alert(`Error: ${json.error?.message}`);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to delete student record.");
    }
  };

  // Handle Save Edit Student
  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;

    try {
      const res = await fetch(`${apiBase}/api/v1/super-admin/students/${editingStudent.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: editingStudent.name,
          email: editingStudent.email,
          mobile: editingStudent.mobile,
          academicYear: editingStudent.academicYear,
          status: editingStudent.status,
          ...(editingStudent.courseFee !== "" ? { courseFee: Number(editingStudent.courseFee) } : {}),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setResults(results.map(st => st.id === json.data.id ? json.data : st));
        setEditingStudent(null);
        alert("Student record updated successfully!");
      } else {
        alert(`Error: ${json.error?.message}`);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to update student record.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <h3 className="text-lg font-bold text-slate-900">Global Student Directory & Management</h3>
        <form onSubmit={search} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs focus:bg-white focus:outline-none"
              placeholder="ID, Name, or Keywords"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            <select
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs focus:bg-white focus:outline-none"
              value={selectedCollege}
              onChange={e => { setSelectedCollege(e.target.value); setSelectedBranch(""); }}
            >
              <option value="">All Colleges</option>
              {context.colleges.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs focus:bg-white focus:outline-none"
              value={selectedBranch}
              onChange={e => setSelectedBranch(e.target.value)}
              disabled={!selectedCollege}
            >
              <option value="">All Branches</option>
              {activeCollege?.branches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <input
              className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs focus:bg-white focus:outline-none"
              placeholder="Session (e.g. 2026-2027)"
              value={sessionYear}
              onChange={e => setSessionYear(e.target.value)}
            />
          </div>
          <button disabled={busy} className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 rounded-xl text-xs transition shadow-md shadow-amber-500/20">
            Search Student Directory
          </button>
        </form>
      </div>

      {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
      {searched && !busy && !error && results.length === 0 && (
        <p role="status" className="text-sm text-slate-500 bg-white border border-slate-200 rounded-xl p-4">No students matched that search.</p>
      )}
      {results.length > 0 && (
        <div className="super-admin-table-scroll bg-white border border-slate-200 rounded-2xl overflow-x-auto shadow-sm" role="region" aria-label="Student search results" tabIndex={0}>
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase font-bold text-slate-400">
              <tr>
                <th className="px-4 py-3">Student Details</th>
                <th className="px-4 py-3">College & Branch</th>
                <th className="px-4 py-3">Session</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map(st => (
                <tr key={st.id} className="hover:bg-slate-50/80 transition">
                  <td className="px-4 py-3">
                    <strong className="text-slate-900 block text-sm">{st.name}</strong>
                    <span className="student-id-highlight mt-1">{st.studentUid}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div>{st.college?.name || "N/A"}</div>
                    <div className="text-[10px] text-slate-400">{st.branch?.name || "All Branches"}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-700">{st.academicYear || "2026-2027"}</td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                      {st.status || "ACTIVE"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      onClick={() => setEditingStudent({
                        ...st,
                        courseFee: String(st.feeAssignments?.find((assignment: any) => assignment.isCurrent)?.originalAmount ?? "")
                      })}
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(st.id, st.name)}
                      className="px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 font-bold rounded-lg transition"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* EDIT STUDENT MODAL */}
      {editingStudent && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Edit Student Record</h3>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Student Name</label>
                <input
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:bg-white"
                  value={editingStudent.name || `${editingStudent.firstName || ""} ${editingStudent.lastName || ""}`.trim()}
                  onChange={e => setEditingStudent({ ...editingStudent, name: e.target.value, firstName: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Email Address</label>
                <input
                  type="email"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:bg-white"
                  value={editingStudent.email || ""}
                  onChange={e => setEditingStudent({ ...editingStudent, email: e.target.value })}
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Mobile Number</label>
                <input
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:bg-white"
                  value={editingStudent.mobile || ""}
                  onChange={e => setEditingStudent({ ...editingStudent, mobile: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Academic Year</label>
                  <input
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:bg-white"
                    value={editingStudent.academicYear || ""}
                    onChange={e => setEditingStudent({ ...editingStudent, academicYear: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Status</label>
                  <select
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:bg-white"
                    value={editingStudent.status || "ACTIVE"}
                    onChange={e => setEditingStudent({ ...editingStudent, status: e.target.value })}
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                    <option value="GRADUATED">GRADUATED</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Course Fee (₹)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:bg-white"
                  value={editingStudent.courseFee ?? ""}
                  onChange={event => setEditingStudent({ ...editingStudent, courseFee: event.target.value })}
                  placeholder="No fee assignment"
                />
                <small className="text-[10px] text-slate-500">Correcting this amount also updates the unpaid installment schedule.</small>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="w-1/2 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs transition"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
function SystemFeeReports({ token, context }: { token: string; context: SuperAdminContext }) {
  const [collegeId, setCollegeId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [report, setReport] = useState<{
    data: FeeReportData;
    filters: ReturnType<typeof getFeeReportFilterLabels>;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [reportError, setReportError] = useState("");

  const activeCollege = context.colleges.find(c => c.id === collegeId);

  const fetchReport = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const filters = getFeeReportFilterLabels(context.colleges, collegeId, branchId, academicYear);
    setBusy(true);
    setReportError("");
    try {
      const params = new URLSearchParams();
      if (collegeId) params.append("collegeId", collegeId);
      if (branchId) params.append("branchId", branchId);
      if (academicYear) params.append("academicYear", academicYear);

      const res = await fetch(`${apiBase}/api/v1/super-admin/reports/fees?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Unable to load fee report.");
      }
      setReport({ data: json.data, filters });
    } catch (err) {
      console.error("Failed to fetch fee report", err);
      setReportError(err instanceof Error ? err.message : "Unable to load fee report.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, []);
  return (
    <div className="space-y-6">
      <div className="fee-report-controls bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <h3 className="text-lg font-bold text-slate-900">System-Wide Financial & Fee Reports</h3>
        <form onSubmit={fetchReport} className="grid grid-cols-1 md:grid-cols-[repeat(3,minmax(0,1fr))_auto] gap-3">
          <select
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs focus:bg-white focus:outline-none"
            value={collegeId}
            onChange={e => { setCollegeId(e.target.value); setBranchId(""); }}
          >
            <option value="">All Colleges</option>
            {context.colleges.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs focus:bg-white focus:outline-none"
            value={branchId}
            onChange={e => setBranchId(e.target.value)}
            disabled={!collegeId}
          >
            <option value="">All Branches</option>
            {activeCollege?.branches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <input
            className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs focus:bg-white focus:outline-none"
            placeholder="Academic Year (e.g. 2026-2027)"
            value={academicYear}
            onChange={e => setAcademicYear(e.target.value)}
          />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="flex-1 whitespace-nowrap bg-amber-500 hover:bg-amber-600 text-white font-bold px-3 py-2.5 rounded-xl text-xs transition shadow-md shadow-amber-500/20">
              Generate Report
            </button>
            {report && (
              <button type="button" disabled={busy} onClick={() => window.print()} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 transition disabled:opacity-50">
                <Printer size={16} /> Print
              </button>
            )}
          </div>
        </form>
        {reportError && <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{reportError}</p>}
      </div>

      {report && (
        <div className="fee-report-print-area space-y-6">
          <div className="fee-report-print-header">
            <img src={nsrLogo} alt="NSR Impulse Educational Institutions" />
            <div>
              <h1>System-Wide Financial &amp; Fee Report</h1>
              <p><strong>College:</strong> {report.filters.college}</p>
              <p><strong>Branch:</strong> {report.filters.branch}</p>
              <p><strong>Academic Year:</strong> {report.filters.academicYear}</p>
            </div>
          </div>
          {/* Summary Metric Cards */}
          <div className="fee-report-summary grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Assigned Accounts</span>
              <strong className="text-2xl font-bold text-slate-900 block">{report.data.summary.totalStudents}</strong>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Total Fee Value</span>
              <strong className="text-2xl font-bold text-slate-900 block">₹{formatINR(report.data.summary.totalAssignedAmount)}</strong>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Book &amp; Dhobi Fee</span>
              <strong className="text-2xl font-bold text-indigo-600 block">₹{formatINR(report.data.summary.totalBookDhobiFee)}</strong>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Total Waivers / Discounts</span>
              <strong className="text-2xl font-bold text-amber-600 block">₹{formatINR(report.data.summary.totalDiscountsGiven)}</strong>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Net Receivable</span>
              <strong className="text-2xl font-bold text-emerald-600 block">₹{formatINR(report.data.summary.totalNetPayable)}</strong>
            </div>
          </div>

          {/* Detailed Fee Records Table */}
          <div className="fee-report-table-container bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
            <div className="p-6 border-b border-slate-200">
              <h4 className="text-base font-bold text-slate-900">Student Fee Concession & Ledger Breakdown</h4>
            </div>
            <div className="fee-report-table-scroll overflow-x-auto" role="region" aria-label="Fee report results" tabIndex={0}>
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase font-bold text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Campus / Branch</th>
                    <th className="px-4 py-3">Course & Year</th>
                    <th className="px-4 py-3 text-right">Base Fee (₹)</th>
                    <th className="px-4 py-3 text-right">Discount (₹)</th>
                    <th className="px-4 py-3 text-right">Net Payable (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.data.records.map(rec => (
                    <tr key={rec.id} className="hover:bg-slate-50 transition">
                      <td className="px-4 py-3">
                        <strong className="text-slate-900 block">{rec.studentName}</strong>
                        <span className="text-[10px] font-mono text-slate-400">{rec.studentUid}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div>{rec.collegeName}</div>
                        <div className="text-[10px] text-slate-400">{rec.branchName}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{rec.courseName}</div>
                        <div className="text-[10px] font-mono text-slate-400">{rec.academicYear}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">₹{formatINR(rec.baseAmount)}</td>
                      <td className="px-4 py-3 text-right font-mono text-amber-600">-₹{formatINR(rec.studentDiscountTotal)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">₹{formatINR(rec.netPayable)}</td>
                    </tr>
                  ))}
                  {report.data.records.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">No fee records found for the selected filters.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function StudentFeeGovernance({ token, context, onRefresh }: { token: string; context: SuperAdminContext; onRefresh: () => Promise<void> }) {
  const [courseForm, setCourseForm] = useState({ programType: "INTERMEDIATE", name: "" });
  const [courseError, setCourseError] = useState("");
  const [courseMessage, setCourseMessage] = useState("");

  // Student Discount State
  const [filterCollegeId, setFilterCollegeId] = useState("");
  const [filterBranchId, setFilterBranchId] = useState("");
  const [filterAcademicYear, setFilterAcademicYear] = useState("");
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  const [foundStudents, setFoundStudents] = useState<any[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
  const [discountData, setDiscountData] = useState({ name: "Special Concession", type: "FIXED", value: "", reason: "" });
  const [studentSearchError, setStudentSearchError] = useState("");
  const [busySearch, setBusySearch] = useState(false);
  const [discountSuccess, setDiscountSuccess] = useState("");
  const activeFilterCollege = context.colleges.find((c: any) => c.id === filterCollegeId);
  const [busyDisc, setBusyDisc] = useState(false);
  const selectedFeeAssignment = selectedStudent?.feeAssignments?.find((assignment: any) => assignment.isCurrent);
  const assignedDiscountTotal = selectedFeeAssignment?.discounts?.reduce(
    (total: number, discount: any) => total + Number(discount.amount),
    0
  ) ?? 0;
  const remainingFeeForDiscount = selectedFeeAssignment
    ? Math.max(0, Number(selectedFeeAssignment.originalAmount) - assignedDiscountTotal)
    : 0;
  const finalInstallment = selectedFeeAssignment?.installments?.at(-1);
  const paidOnFinalInstallment = finalInstallment?.allocations?.reduce(
    (total: number, allocation: any) => total + Number(allocation.amount), 0
  ) ?? 0;
  const finalInstallmentDiscountCapacity = finalInstallment
    ? Math.max(0, Math.floor(Math.min(remainingFeeForDiscount, Number(finalInstallment.amount) - paidOnFinalInstallment) + Number.EPSILON))
    : 0;

  async function createCourse(event: FormEvent) {
    event.preventDefault();
    setCourseError("");
    setCourseMessage("");
    try {
      const response = await fetch(`${apiBase}/api/v1/super-admin/courses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify(courseForm),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error?.message || "Unable to create course.");
      await onRefresh();
      setCourseForm((current) => ({ ...current, name: "" }));
      setCourseMessage(`${result.data.programType.replaceAll("_", " ")} course ${result.data.name} added.`);
    } catch (reason) {
      setCourseError(reason instanceof Error ? reason.message : "Unable to create course.");
    }
  }

  // 2. Search Students for Discount Assignment with Advanced Filters
  const handleSearchStudents = async (e: FormEvent) => {
    e.preventDefault();
    setStudentSearchError("");
    setBusySearch(true);
    try {
      const params = new URLSearchParams();
      if (studentSearchQuery) params.append("query", studentSearchQuery);
      if (filterCollegeId) params.append("collegeId", filterCollegeId);
      if (filterBranchId) params.append("branchId", filterBranchId);
      if (filterAcademicYear) params.append("session", filterAcademicYear);

      const res = await fetch(`${apiBase}/api/v1/super-admin/students/search?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || "Unable to search students.");
      }
      setFoundStudents(data.data);
    } catch (err) {
      console.error("Failed to search students", err);
      setStudentSearchError(err instanceof Error ? err.message : "Unable to search students.");
    } finally {
      setBusySearch(false);
    }
  };
  // 3. Assign Discount to Selected Student's Active Fee Assignment
  const handleAssignStudentDiscount = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || !selectedFeeAssignment?.id) {
      alert("Please select a student with an active fee assignment.");
      return;
    }

    const enteredValue = Number(discountData.value);
    if (!Number.isFinite(enteredValue) || enteredValue <= 0) {
      alert("Enter a discount value greater than zero.");
      return;
    }
    if (discountData.type === "PERCENTAGE" && enteredValue > 100) {
      alert("Percentage discounts cannot exceed 100%.");
      return;
    }
    const requestedAmount = discountData.type === "PERCENTAGE"
      ? Math.ceil((Number(selectedFeeAssignment.originalAmount) * enteredValue) / 100)
      : enteredValue;
    if (requestedAmount > finalInstallmentDiscountCapacity) {
      alert(`The discount cannot exceed the unpaid final installment amount of ₹${formatINR(finalInstallmentDiscountCapacity)}.`);
      return;
    }

    setBusyDisc(true);
    try {
      const assignRes = await fetch(`${apiBase}/api/v1/super-admin/student-discounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          feeAssignmentId: selectedFeeAssignment.id,
          name: discountData.name,
          type: discountData.type,
          value: enteredValue,
          reason: discountData.reason,
          approvedBy: context.superAdmin?.adminId || "SUPER_ADMIN",
        }),
      });
      const assignJson = await assignRes.json();

      if (!assignRes.ok || !assignJson.success) {
        throw new Error(assignJson.error?.message || "Failed to assign student discount");
      }
      const appliedAmount = Number(assignJson.data.amount);
      setSelectedStudent({
        ...selectedStudent,
        feeAssignments: selectedStudent.feeAssignments.map((assignment: any) =>
          assignment.id === selectedFeeAssignment.id
            ? {
                ...assignment,
                discounts: [...(assignment.discounts || []), { amount: appliedAmount }],
                installments: (assignment.installments || []).map((installment: any, index: number, all: any[]) =>
                  index === all.length - 1 ? { ...installment, amount: Number(installment.amount) - appliedAmount } : installment
                )
              }
            : assignment
        )
      });
      setDiscountSuccess(
        `₹${formatINR(appliedAmount)} waiver saved for ${selectedStudent.name || "student"}.`
      );
      setDiscountData({ name: "Special Concession", type: "FIXED", value: "", reason: "" });
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to assign student discount");
    } finally {
      setBusyDisc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-3xl p-6">
        <h3 className="text-xl font-bold text-slate-900">Student Fee Governance</h3>
        <p className="text-xs text-slate-500 mt-0.5">Review student fee components and grant custom institutional fee waivers.</p>
      </div>

      <div className="bg-white p-6 rounded-3xl border border-slate-200 space-y-4">
        <h4 className="text-lg font-bold text-slate-900">Course Catalog</h4>
        <p className="text-xs text-slate-500">Add courses under Intermediate, IIT-JEE, or NEET. Course fees are recorded per student during admission.</p>
        <form onSubmit={createCourse} className="grid grid-cols-1 md:grid-cols-[1fr_2fr_auto] gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Program
            <select
              value={courseForm.programType}
              onChange={(event) => setCourseForm({ ...courseForm, programType: event.target.value })}
              className="mt-1 w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50"
            >
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="IIT_JEE">IIT-JEE</option>
              <option value="NEET">NEET</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Course name
            <input
              value={courseForm.name}
              onChange={(event) => setCourseForm({ ...courseForm, name: event.target.value })}
              placeholder="e.g., MPC"
              required
              className="mt-1 w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50"
            />
          </label>
          <button type="submit" className="self-end px-5 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold">Add course</button>
        </form>
        {courseError && <p role="alert" className="text-xs text-red-700">{courseError}</p>}
        {courseMessage && <p role="status" className="text-xs text-emerald-700">{courseMessage}</p>}
        <div className="flex flex-wrap gap-2">
          {context.courses.map((course) => (
            <span key={course.id} className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
              {course.programType.replaceAll("_", " ")} · {course.name}
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        <div className="bg-white p-6 rounded-3xl border border-slate-200 space-y-4">
          <h4 className="text-lg font-bold text-slate-900">Grant Student Custom Discount</h4>

          {!selectedStudent ? (
            <div className="space-y-3">
              <form onSubmit={handleSearchStudents} className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={studentSearchQuery}
                    onChange={(e) => setStudentSearchQuery(e.target.value)}
                    placeholder="Name or ID..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={filterAcademicYear}
                    onChange={(e) => setFilterAcademicYear(e.target.value)}
                    placeholder="Session (e.g. 2026-2027)"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <select
                    value={filterCollegeId}
                    onChange={(e) => { setFilterCollegeId(e.target.value); setFilterBranchId(""); }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none"
                  >
                    <option value="">All Colleges</option>
                    {context.colleges.map((c: any) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>

                  <select
                    value={filterBranchId}
                    onChange={(e) => setFilterBranchId(e.target.value)}
                    disabled={!filterCollegeId}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none disabled:opacity-50"
                  >
                    <option value="">All Branches</option>
                    {activeFilterCollege?.branches?.map((b: any) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <button type="submit" disabled={busySearch} className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition disabled:opacity-50">
                  {busySearch ? "Searching..." : "Filter & Search Students"}
                </button>
              </form>

              {studentSearchError && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {studentSearchError}
                </p>
              )}

              <div className="max-h-48 overflow-y-auto space-y-2 border border-slate-100 rounded-xl p-2">
                {foundStudents.map((st) => (
                  <div
                    key={st.id}
                    onClick={() => { setDiscountSuccess(""); setSelectedStudent(st); }}
                    className="p-3 bg-slate-50 hover:bg-amber-50 border border-slate-200 rounded-xl cursor-pointer transition flex justify-between items-center"
                  >
                    <div>
                      <strong className="text-slate-900 text-xs block">{st.name}</strong>
                      <span className="text-[10px] text-slate-500">{st.studentUid} • {st.college?.name} ({st.branch?.name || "General"})</span>
                    </div>
                    <span className="text-xs font-bold text-amber-600">Select</span>
                  </div>
                ))}
                {foundStudents.length === 0 && <p className="text-xs text-slate-400 text-center py-4">{busySearch ? "Searching students..." : "No students found. Use filters above to search."}</p>}
              </div>
            </div>
          ) : (
            <form onSubmit={handleAssignStudentDiscount} className="space-y-3">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-bold text-amber-700 uppercase block">Selected Student</span>
                  <strong className="text-slate-900 text-xs block">
                    {selectedStudent.name || `${selectedStudent.firstName || ""} ${selectedStudent.lastName || ""}`.trim() || "Student"}
                  </strong>
                  <span className="text-[10px] font-mono text-slate-500">{selectedStudent.studentUid || selectedStudent.id}</span>
                </div>
                <button type="button" onClick={() => setSelectedStudent(null)} className="text-xs text-red-600 font-bold hover:underline">Change</button>
              </div>
              {discountSuccess && (
                <p role="status" className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  {discountSuccess}
                </p>
              )}
              {selectedFeeAssignment ? (
                <>
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px]">
                    {[
                      ["Course Fee", selectedFeeAssignment.originalAmount],
                      ["Book Fee", selectedFeeAssignment.bookFee],
                      ["Dhobi Fee", selectedFeeAssignment.dhobiFee],
                      ["Pocket Money", selectedFeeAssignment.pocketMoneyAmount],
                      ["Fixed Deposit", selectedFeeAssignment.fixedDeposit],
                    ].map(([label, amount]) => (
                      <label key={label} className="flex flex-col gap-1 font-semibold text-slate-600">
                        {label} (₹)
                        <input readOnly value={formatINR(Number(amount ?? 0))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-800" />
                      </label>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Maximum discount available from the final installment: ₹{formatINR(finalInstallmentDiscountCapacity)}
                  </p>
                </>
              ) : (
                <p role="alert" className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  This student has no active fee assignment, so a discount cannot be applied.
                </p>
              )}
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Discount Title / Reason</label>
                <input
                  type="text"
                  value={discountData.name}
                  onChange={(e) => setDiscountData({ ...discountData, name: e.target.value })}
                  placeholder="e.g., Merit Scholarship / Management Quota Waiver"
                  required
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Concession Type</label>
                  <select
                    value={discountData.type}
                    onChange={(e) => setDiscountData({ ...discountData, type: e.target.value })}
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none"
                  >
                    <option value="FIXED">Fixed Amount (₹)</option>
                    <option value="PERCENTAGE">Percentage (%)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Discount Value</label>
                  <input
                    type="number"
                    min={discountData.type === "PERCENTAGE" ? "0.01" : "1"}
                    max={discountData.type === "PERCENTAGE" ? Math.min(100, Number(selectedFeeAssignment?.originalAmount ?? 0) > 0 ? finalInstallmentDiscountCapacity / Number(selectedFeeAssignment.originalAmount) * 100 : 0) : finalInstallmentDiscountCapacity}
                    step={discountData.type === "PERCENTAGE" ? "0.01" : "1"}
                    value={discountData.value}
                    onChange={(e) => setDiscountData({ ...discountData, value: e.target.value })}
                    placeholder="e.g., 10000"
                    required
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Approval Notes</label>
                <input
                  type="text"
                  value={discountData.reason}
                  onChange={(e) => setDiscountData({ ...discountData, reason: e.target.value })}
                  placeholder="Approved by Director"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busyDisc || !selectedFeeAssignment || remainingFeeForDiscount <= 0}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition disabled:opacity-50 shadow-md"
              >
                Apply Discount Waiver to Student
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
