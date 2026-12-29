import {
  ArrowUpRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  Home,
  IndianRupee,
  LockKeyhole,
  LogOut,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { FormEvent, InputHTMLAttributes, useEffect, useState } from "react";
import nsrLogo from "../../assets/nsrLogo.png";
import { apiBase } from "./api";
import { IdleSessionTimeout } from "./IdleSessionTimeout";
import { SessionRecovery, useRoleSession } from "./useRoleSession";
import { formatINR } from "./money";
import { getIstGreeting } from "./timeGreeting";
import { AdminPasswordRecovery } from "./AdminPasswordRecovery";
import { PageLoading } from "./ApiLoadingOverlay";

type AdminView =
  | "dashboard"
  | "search"
  | "approvals"
  | "create"
  | "certificates"
  | "reports";
type CertificateType = "TRANSFER" | "BONAFIDE_CONDUCT";
type AdminContext = {
  admin: { adminId: string; email: string };
  scopes: Array<{
    college: { id: string; name: string; branches: Array<{ id: string; name: string }> };
    branch: { id: string; name: string } | null;
  }>;
  courses: Array<{ id: string; name: string; programType: string }>;
};

type OfflinePaymentResult = {
  studentUid: string;
  paymentId: string;
  amount: number;
  mode: "CASH" | "UPI";
  transactionNumber: string;
  receiptNumber: string;
  paidAt: string;
  feeCollectedBy: string;
  outstandingAmount?: number;
};
type StudentDetail = {
  student: {
    studentUid: string;
    name: string;
    fatherName: string | null;
    motherName: string | null;
    dateOfBirth: string | null;
    nationality: string | null;
    religion: string | null;
    casteCommunity: string | null;
    mediumOfInstruction: string | null;
    firstLanguage: string | null;
    secondLanguage: string | null;
    thirdLanguage: string | null;
    gender: string | null;
    age: number | null;
    mobile: string;
    email: string | null;
    address: string | null;
    village: string | null;
    pin: string | null;
    admissionYear: number;
    academicYear: string;
    status: string;
    createdAt: string;
  };
  organization: {
    state: string;
    location: string;
    college: string;
    branch: string;
    course: string;
  };
  fees: {
    totalFee: number;
    paid: number;
    pending: number;
    breakdown: {
      bookFee: number;
      dhobiFee: number;
      advance: number;
      pocketMoney: number;
      pocketMoneyBalance: number;
    };
    installments: Array<{
      id: string;
      amount: number;
      paid: number;
      dueDate: string;
    }>;
    discounts: Array<{ name: string; amount: number; approvedAt: string }>;
  };
  payments: Array<{
    amount: number;
    mode: string;
    reference: string | null;
    receiptNumber: string | null;
    paidAt: string;
  }>;
  statusHistory: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    reason: string | null;
    changedBy: string;
    createdAt: string;
  }>;
};

export function CollegeAdminPortal({
  onBack,
  onStudentLogin,
}: {
  onBack: () => void;
  onStudentLogin: () => void;
}) {
  const session = useRoleSession("COLLEGE_ADMIN");
  return session.status === "active" ? (
    <>
      <IdleSessionTimeout secondsRemaining={session.secondsRemaining} onTimeout={session.signOut} onStay={session.staySignedIn} />
      <AdminWorkspace
        token={session.session.token}
        onLogout={session.signOut}
        onBack={onBack}
      />
    </>
  ) : session.status === "signed-out" ? (
    <AdminLogin
      onAuthenticated={session.signIn}
      onBack={onBack}
      onStudentLogin={onStudentLogin}
    />
  ) : (
    <SessionRecovery message={session.status === "unavailable" ? session.message : undefined} onRetry={session.retry} onSignOut={session.signOut} />
  );
}

function AdminLogin({
  onAuthenticated,
  onBack,
  onStudentLogin,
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
    if (
      !String(data.adminId ?? "").trim() ||
      String(data.password ?? "").length < 8
    )
      return setError("Enter the College Admin ID and password.");
    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/api/v1/admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.headers.get("content-type")?.includes("application/json"))
        throw new Error(
          `Unexpected response from the API (HTTP ${response.status}). Verify that VITE_API_URL points to the backend.`
        );
      const result = (await response.json()) as {
        success?: boolean;
        data?: { accessToken: string };
        error?: { message?: string };
      };
      if (!response.ok || !result.data)
        throw new Error(result.error?.message ?? "Unable to sign in");
      onAuthenticated(result.data.accessToken);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-3 sm:p-6 lg:p-8 font-sans selection:bg-amber-500 selection:text-slate-950 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>

      <main className="auth-card w-full max-w-5xl bg-slate-900/80 backdrop-blur-2xl border border-slate-800 rounded-3xl shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 relative z-10">
        <section className="auth-branding lg:col-span-5 bg-gradient-to-br from-slate-900 via-indigo-950/60 to-slate-950 p-8 lg:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800 relative">
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <div className="app-logo-frame bg-white/95 p-3 rounded-2xl shadow-lg inline-block">
                <img
                  className="app-logo"
                  src={nsrLogo}
                  alt="NSR Impulse Educational Institutions"
                />
              </div>
              <button
                className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-amber-400 transition-colors border border-slate-700/80"
                type="button"
                onClick={onBack}
                aria-label="Go to home"
                title="Home"
              >
                <Home size={18} />
              </button>
            </div>

            <div className="space-y-3 pt-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold">
                <ShieldCheck size={13} /> Admin Portal
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                Institutional{" "}
                <span className="text-amber-400 italic font-normal">
                  management portal.
                </span>
              </h2>
            </div>
          </div>

          <div className="auth-quote mt-12 space-y-2 border-t border-slate-800/80 pt-6">
            <p className="text-slate-300 italic text-base">
              “One campus,{" "}
              <span className="text-amber-400 font-semibold italic">
                clear control.”
              </span>
            </p>
            <span className="text-xs text-slate-400 block font-medium">
              Accurate records and traceable student services.
            </span>
          </div>
        </section>

        <section className="auth-form-panel lg:col-span-7 p-8 lg:p-12 space-y-8 flex flex-col justify-center">
          <div
            className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-950 border border-slate-800/80 max-w-xs"
            role="group"
            aria-label="Choose account type"
          >
            <button
              type="button"
              className="flex-1 py-2 px-4 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition-colors"
              onClick={onStudentLogin}
            >
              Student
            </button>
            <button
              type="button"
              className="flex-1 py-2 px-4 rounded-xl text-xs font-bold transition-all bg-amber-500 text-slate-950 shadow-md"
              aria-pressed="true"
            >
              College Admin
            </button>
          </div>

          {recovering ? <AdminPasswordRecovery role="admin" onBack={(message) => { setRecovering(false); setError(""); setNotice(message ?? ""); }} /> : <>
          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-white tracking-tight">
              College{" "}
              <span className="text-amber-400 italic font-normal">Admin.</span>
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Use the account issued by your organization.
            </p>
          </div>

          <form onSubmit={submit} className="space-y-5">
            <label className="flex flex-col gap-2">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Admin ID
              </span>
              <div className="relative flex items-center">
                <span className="absolute left-4 text-slate-500">
                  <UserRound size={17} />
                </span>
                <input
                  name="adminId"
                  placeholder="NSRADMIN-001"
                  autoComplete="username"
                  required
                  className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors text-sm"
                />
              </div>
            </label>
            <label className="flex flex-col gap-2">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Password
              </span>
              <div className="relative flex items-center">
                <span className="absolute left-4 text-slate-500">
                  <LockKeyhole size={17} />
                </span>
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  className="w-full pl-11 pr-11 py-3.5 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-4 text-slate-500 hover:text-slate-300 transition-colors"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            {notice && <p role="status" className="text-sm text-emerald-400">{notice}</p>}
            {error && (
              <div
                className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-medium"
                role="alert"
              >
                {error}
              </div>
            )}

            <button
              className="w-full py-4 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 disabled:opacity-50"
              disabled={busy}
            >
              Sign in as College Admin
            </button>
            <button type="button" onClick={() => { setRecovering(true); setNotice(""); setError(""); }} className="text-sm text-amber-400 hover:underline">Forgot Password?</button>
          </form>
          </>}

          <p className="text-xs text-slate-400 pt-2 border-t border-slate-800/60">
            Demo ID: <strong className="text-amber-400 font-mono">NSRADMIN-001</strong>
          </p>
          <p className="text-xs text-slate-500 text-center">
            Super Admin?{" "}
            <a style={{color:"green", textDecoration: "underline"}}
              className="font-semibold text-amber-700 hover:underline"
              href="/super-admin"
            >
              Sign in here
            </a>
          </p>
        </section>
      </main>
    </div>
  );
}

function AdminWorkspace({
  token,
  onLogout,
  onBack,
}: {
  token: string;
  onLogout: () => void;
  onBack: () => void;
}) {
  const [context, setContext] = useState<AdminContext | null>(null);
  const [view, setView] = useState<AdminView>("dashboard");
  const [error, setError] = useState("");
  const [contextAttempt, setContextAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError("");
    adminFetch<AdminContext>("/context", token)
      .then((result) => { if (!cancelled) setContext(result); })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Unable to load College Admin context."); });
    return () => { cancelled = true; };
  }, [token, contextAttempt]);
  if (error)
    return (
      <main className="portal-state">
        <h1>Admin portal unavailable</h1>
        <p>{error}</p>
        <button className="primary-button" onClick={() => setContextAttempt(attempt => attempt + 1)}>
          Retry
        </button>
        <button className="primary-button" onClick={onLogout}>
          Sign in again
        </button>
      </main>
    );
  if (!context)
    return <PageLoading message="Loading College Admin..." />;
  return (
    <main
      className={`admin-portal ${view === "dashboard" ? "admin-overview-mode" : ""}`}
    >
      <header className="portal-app-header portal-top">
        <button
          className="brand plain admin-header-brand"
          onClick={() => setView("dashboard")}
          aria-label="Go to College Admin overview"
        >
          <img
            className="portal-app-logo app-logo brand-wordmark"
            src={nsrLogo}
            alt="NSR Impulse Educational Institutions"
          />
        </button>
        <div className="portal-app-actions portal-top-actions">
          <span className="portal-app-id portal-id">{context.admin.adminId}</span>
          <button className="portal-app-logout portal-logout" onClick={onLogout}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </header>
      <div className="admin-layout">
        <aside className="admin-nav">
          <div>
            <strong>{context.scopes[0]?.college.name}</strong>
            <small>College-wide access</small>
          </div>
          <nav>
            <button
              className={view === "dashboard" ? "active" : ""}
              onClick={() => setView("dashboard")}
            >
              <BookOpen size={17} /> Overview
            </button>
            <button
              className={view === "approvals" ? "active" : ""}
              onClick={() => setView("approvals")}
            >
              <CheckCircle2 size={17} /> Pending Approvals
            </button>
            <button
              className={view === "search" ? "active" : ""}
              onClick={() => setView("search")}
            >
              <UserRound size={17} /> Search Student
            </button>
            <button
              className={view === "reports" ? "active" : ""}
              onClick={() => setView("reports")}
            >
              <FileText size={17} /> Fee Reports
            </button>
            <button
              className={view === "create" ? "active" : ""}
              onClick={() => setView("create")}
            >
              <IndianRupee size={17} /> New Admission
            </button>
            <button
              className={view === "certificates" ? "active" : ""}
              onClick={() => setView("certificates")}
            >
              <FileText size={17} /> Certificates
            </button>
          </nav>
        </aside>
        <section className="admin-main">
          {view === "dashboard" && (
            <AdminOverview context={context} onNavigate={setView} />
          )}
          {view === "approvals" && (
            <PendingApprovals token={token} />
          )}
          {view === "search" && (
            <StudentSearch token={token} context={context} />
          )}
          {view === "reports" && (
            <FeeReports token={token} context={context} />
          )}
          {view === "create" && (
            <CreateStudent
              token={token}
              context={context}
              onCreated={() => setView("search")}
            />
          )}
          {view === "certificates" && <CertificateCenter token={token} />}
        </section>
      </div>
    </main>
  );
}

function AdminOverview({
  context,
  onNavigate,
}: {
  context: AdminContext;
  onNavigate: (view: AdminView) => void;
}) {
  const collegeCount = new Set(context.scopes.map((scope) => scope.college.id))
    .size;
  return (
    <div className="admin-overview-page">
      <div className="admin-page-heading admin-welcome">
        <div>
          <p className="eyebrow">CAMPUS OPERATIONS</p>
          <h3>
            {getIstGreeting()},&nbsp;&nbsp;&nbsp;<em>{context.admin.adminId}</em>
          </h3>
          <p>
            Your authorized workspace is ready. Choose an action or review your
            access scope.
          </p>
        </div>
        <div className="admin-date">
          <span>WORKSPACE</span>
          <strong>College administration</strong>
          <small>Secure · Role-scoped access</small>
        </div>
      </div>
      <div className="admin-overview-metrics">
        <article>
          <span>Assigned colleges</span>
          <strong>{collegeCount}</strong>
          <small>Within your authorized scope</small>
        </article>
        <article>
          <span>Access scope</span>
          <strong>College-wide</strong>
          <small>All student branches in this college</small>
        </article>
        <article>
          <span>Available courses</span>
          <strong>{context.courses.length}</strong>
          <small>Courses available for admission</small>
        </article>
      </div>
      <div className="admin-section-title">
        <div>
          <p className="eyebrow">QUICK ACTIONS</p>
          <h2>What would you like to do?</h2>
        </div>
      </div>
      <div className="admin-action-grid">
        <button onClick={() => onNavigate("approvals")}>
          <span>01</span>
          <CheckCircle2 size={24} />
          <h2>Pending Approvals</h2>
          <p>Review new student registrations and activate their accounts.</p>
          <b>
            Review Queue <ArrowUpRight size={15} />
          </b>
        </button>
        <button onClick={() => onNavigate("reports")}>
          <span>02</span>
          <FileText size={24} />
          <h2>Fee Reports</h2>
          <p>
            Filter daily, weekly, monthly fee collection reports and export to
            CSV.
          </p>
          <b>
            View Reports <ArrowUpRight size={15} />
          </b>
        </button>
        <button onClick={() => onNavigate("search")}>
          <span>03</span>
          <BookOpen size={24} />
          <h2>Find Student</h2>
          <p>
            Search students by Name, Course, or Student ID within your branch.
          </p>
          <b>
            Search Records <ArrowUpRight size={15} />
          </b>
        </button>
        <button onClick={() => onNavigate("create")}>
          <span>04</span>
          <UserRound size={24} />
          <h2>Create Student</h2>
          <p>
            Create student master record, fee assignment, and installments.
          </p>
          <b>
            Start Admission <ArrowUpRight size={15} />
          </b>
        </button>
      </div>
    </div>
  );
}

function PendingApprovals({ token }: { token: string }) {
  const [pendingList, setPendingList] = useState<any[]>([]);
  const [feeSelections, setFeeSelections] = useState<Record<string, string>>({});
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [approvedAmounts, setApprovedAmounts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [processingUid, setProcessingUid] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [withdrawalError, setWithdrawalError] = useState("");

  async function loadPendingStudents() {
    setLoading(true);
    setError("");
    try {
      const students = await adminFetch<any[]>("/students/pending", token);
      setPendingList(students);
      setFeeSelections(Object.fromEntries(students.map((student) => [student.studentUid, student.feeOptions?.[0]?.id ?? ""])));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load pending student approvals.");
    } finally {
      setLoading(false);
    }
  }

  async function loadWithdrawals() {
    setWithdrawalError("");
    try {
      const requests = await adminFetch<any[]>("/pocket-money/withdrawals", token);
      setWithdrawals(requests);
      setApprovedAmounts(Object.fromEntries(requests.filter((item) => item.status === "PENDING").map((item) => [item.id, String(item.requestedAmount)])));
    } catch (reason) {
      setWithdrawalError(reason instanceof Error ? reason.message : "Unable to load pocket money requests.");
    }
  }

  useEffect(() => { void loadPendingStudents(); void loadWithdrawals(); }, [token]);

  async function handleApprove(studentUid: string) {
    setProcessingUid(studentUid);
    setError("");
    try {
      const feeStructureId = feeSelections[studentUid];
      if (!feeStructureId) throw new Error("No master fee is configured for this course and academic year.");
      await adminFetch(`/students/${studentUid}/approve`, token, {
        method: "POST",
        body: JSON.stringify({ feeStructureId }),
      });
      setPendingList((current) => current.filter((student) => student.studentUid !== studentUid));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to approve student.");
    } finally {
      setProcessingUid(null);
    }
  }

  async function reviewWithdrawal(id: string, action: "approve" | "reject") {
    setWithdrawalError("");
    setProcessingUid(id);
    try {
      if (action === "approve") {
        await adminFetch(`/pocket-money/withdrawals/${encodeURIComponent(id)}/approve`, token, {
          method: "POST",
          body: JSON.stringify({ approvedAmount: Number(approvedAmounts[id]) })
        });
      } else {
        const reviewerNote = window.prompt("Enter the reason for rejecting this request:")?.trim();
        if (!reviewerNote) return;
        await adminFetch(`/pocket-money/withdrawals/${encodeURIComponent(id)}/reject`, token, {
          method: "POST",
          body: JSON.stringify({ reviewerNote })
        });
      }
      await loadWithdrawals();
    } catch (reason) {
      setWithdrawalError(reason instanceof Error ? reason.message : "Unable to review pocket money request.");
    } finally {
      setProcessingUid(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="admin-page-heading compact">
        <p className="eyebrow">REGISTRATION QUEUE</p>
        <h1>Pending Student Approvals</h1>
        <p>Review registrations and assign the Super Admin-configured fee for the student course and year.</p>
      </div>
      {error && <p role="alert" className="admin-form-error">{error}</p>}
      {loading ? null : pendingList.length === 0 ? (
        <div className="admin-data-card rounded-2xl p-12 text-center">
          <p className="text-slate-600 font-medium">No pending student registrations in your queue.</p>
        </div>
      ) : (
        <div className="admin-data-card rounded-2xl overflow-x-auto">
          <table className="admin-data-table w-full min-w-[700px] text-left text-sm">
            <thead className="uppercase text-xs font-semibold tracking-wider">
              <tr>
                <th className="px-6 py-4">Student ID & Name</th>
                <th className="px-6 py-4">Course / Branch</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Master fee</th>
                <th className="px-6 py-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {pendingList.map((student) => (
                <tr key={student.id}>
                  <td className="px-6 py-4">
                    <div className="font-bold text-slate-900">{student.name}</div>
                    <div className="student-id-highlight mt-1">{student.studentUid}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div>{student.course?.name || "N/A"}</div>
                    <div className="text-xs text-slate-500">{student.branch?.name}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 border border-amber-200 text-amber-800">{student.status}</span>
                  </td>
                  <td className="px-6 py-4">
                    {student.feeOptions?.length ? (
                      <select
                        value={feeSelections[student.studentUid] ?? ""}
                        onChange={(event) => setFeeSelections((current) => ({ ...current, [student.studentUid]: event.target.value }))}
                        className="w-full rounded-lg bg-white border border-slate-300 px-2 py-2 text-xs text-slate-800"
                      >
                        {student.feeOptions.map((fee: any) => <option key={fee.id} value={fee.id}>{fee.academicYear} - INR {formatINR(Number(fee.totalAmount))}</option>)}
                      </select>
                    ) : <span className="text-xs text-rose-700">Master fee not configured</span>}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => handleApprove(student.studentUid)}
                      disabled={processingUid === student.studentUid || !student.feeOptions?.length}
                      className="admin-primary-action px-4 py-2 rounded-xl text-xs font-bold transition disabled:opacity-50"
                    >
                      Approve & Assign Fees
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <section className="space-y-4">
        <div>
          <p className="eyebrow">POCKET MONEY</p>
          <h2 className="text-xl font-bold text-slate-900">Pocket Money Withdrawal Requests</h2>
          <p className="text-sm text-slate-600">Review withdrawal requests for students in your college.</p>
        </div>
        {withdrawalError && <p role="alert" className="admin-form-error">{withdrawalError}</p>}
        {withdrawals.filter((item) => item.status === "PENDING").length === 0 ? (
          <div className="admin-data-card rounded-2xl p-6 text-sm text-slate-600">No pending pocket money requests.</div>
        ) : (
          <div className="admin-data-card overflow-x-auto rounded-2xl">
            <table className="admin-data-table w-full min-w-[700px] text-left text-sm">
              <thead className="text-xs uppercase">
                <tr><th className="px-4 py-3">Student / Request</th><th className="px-4 py-3">Requested</th><th className="px-4 py-3">Remark</th><th className="px-4 py-3">Approved Amount</th><th className="px-4 py-3">Action</th></tr>
              </thead>
              <tbody>
                {withdrawals.filter((item) => item.status === "PENDING").map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3"><strong className="block text-slate-900">{item.student.name}</strong><span className="text-xs text-slate-600">{item.student.studentUid}</span><span className="block text-xs text-slate-500">{new Date(item.requestedAt).toLocaleString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}</span></td>
                    <td className="px-4 py-3">₹{formatINR(Number(item.requestedAmount))}</td>
                    <td className="px-4 py-3">{item.remark}</td>
                    <td className="px-4 py-3"><input type="number" min="1" max={item.requestedAmount} step="1" value={approvedAmounts[item.id] ?? item.requestedAmount} onChange={(event) => setApprovedAmounts((current) => ({ ...current, [item.id]: event.target.value }))} className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-2 text-slate-900" aria-label={`Approved amount for ${item.student.name}`} /></td>
                    <td className="space-x-2 px-4 py-3">
                      <button disabled={processingUid === item.id} onClick={() => void reviewWithdrawal(item.id, "approve")} className="admin-primary-action rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50">Approve & Receipt</button>
                      <button disabled={processingUid === item.id} onClick={() => void reviewWithdrawal(item.id, "reject")} className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Reject</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {withdrawals.filter((item) => item.status === "APPROVED").length > 0 && (
          <div className="space-y-2">
            <h3 className="font-bold text-slate-900">Approved receipts</h3>
            {withdrawals.filter((item) => item.status === "APPROVED").map((item) => (
              <article key={item.id} className="admin-data-card rounded-xl p-4 text-xs text-slate-700">
                <strong className="text-slate-900">{item.student.name} · {item.student.studentUid}</strong>
                <p>{item.remark}</p>
                <p>Receipt: {item.receiptNumber}</p>
                <p>Requested ₹{formatINR(Number(item.requestedAmount))} · Approved ₹{formatINR(Number(item.approvedAmount))}</p>
                <p>Transaction: <span className="uppercase">{item.transactionNumber}</span></p>
                <p>Requested {new Date(item.requestedAt).toLocaleString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })} · Approved {item.approvedAt ? new Date(item.approvedAt).toLocaleString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—"}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function StudentSearch({
  token,
  context,
}: {
  token: string;
  context: AdminContext;
}) {
  const [studentId, setStudentId] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");
  const [detail, setDetail] = useState<StudentDetail | null>(null);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadStudent(id: string) {
    setError("");
    setSearchResults([]);
    setHasSearched(false);
    setBusy(true);
    try {
      setDetail(
        await adminFetch<StudentDetail>(
          `/students/${encodeURIComponent(id.trim().toUpperCase())}`,
          token,
        ),
      );
      setSearchResults([]);
    } catch (reason) {
      setDetail(null);
      setError(reason instanceof Error ? reason.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  async function performFilterSearch(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    setDetail(null);
    setSearchResults([]);
    setHasSearched(false);
    try {
      const queryParams = new URLSearchParams();
      if (studentId) queryParams.set("query", studentId);
      if (selectedCourse) queryParams.set("courseId", selectedCourse);
      const students = await adminFetch<any[]>(
        `/students/search?${queryParams.toString()}`,
        token,
      );
      setSearchResults(students);
      setHasSearched(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to search branch students.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="admin-page-heading compact">
        <p className="eyebrow">STUDENT SEARCH & FILTER</p>
        <h1>Search Campus Records</h1>
        <p>Search student records available to your college by name, course, or Student ID.</p>
      </div>

      <form
        className="admin-data-card p-6 rounded-2xl space-y-4 mb-6"
        onSubmit={performFilterSearch}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Search Term (Name or ID)
            </label>
            <div className="relative">
              <BookOpen
                className="absolute left-3 top-3 text-slate-500"
                size={16}
              />
              <input
                className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-4 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="e.g. Ramesh or 5540464"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Course
            </label>
            <select
              className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl px-4 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
            >
              <option value="">All Courses</option>
              {context.courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="admin-primary-action w-full font-bold py-2.5 px-4 rounded-xl text-sm transition disabled:opacity-50"
              disabled={busy}
            >
              Apply Filters
            </button>
          </div>
        </div>
      </form>

      {error && <p className="admin-form-error mb-4">{error}</p>}

      {hasSearched && searchResults.length === 0 && !error && (
        <p className="admin-search-empty mb-6" role="status">
          No matching student was found in your college. Check the name or Student ID and try again. If you believe this student should be available to you, please contact your Super Admin.
        </p>
      )}

      {searchResults.length > 0 && (
        <div className="admin-data-card rounded-2xl overflow-x-auto mb-6">
          <table className="admin-data-table w-full min-w-[600px] text-left text-sm">
            <thead className="uppercase text-xs font-semibold tracking-wider">
              <tr>
                <th className="px-6 py-4">Student ID & Name</th>
                <th className="px-6 py-4">Course</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {searchResults.map((st) => (
                <tr
                  key={st.id}
                >
                  <td className="px-6 py-4">
                    <div className="font-bold text-slate-900">
                      {st.name}
                    </div>
                    <div className="student-id-highlight mt-1">
                      {st.studentUid}
                    </div>
                  </td>
                  <td className="px-6 py-4">{st.course?.name || "N/A"}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800">
                      {st.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => loadStudent(st.studentUid)}
                      className="admin-secondary-action px-3 py-1.5 rounded-lg text-xs font-medium transition"
                    >
                      View Record
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detail && (
        <StudentDetails
          detail={detail}
          token={token}
          onPaymentRecorded={() => loadStudent(detail.student.studentUid)}
        />
      )}
    </>
  );
}

function FeeReports({
  token,
  context,
}: {
  token: string;
  context: AdminContext;
}) {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [error, setError] = useState("");

  const fetchReports = async () => {
    setLoading(true);
    setError("");
    try {
      setReports(await adminFetch<any[]>("/reports/fee-collections", token));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load branch fee reports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchReports();
  }, [token]);
  const exportCSV = () => {
    if (!reports.length) return alert("No records to export.");
    const headers = [
      "Payment ID,Amount,Date,Mode,Student ID,Student Name,Course",
    ];
    const rows = reports.map((r: any) => {
      const student = r.installment?.feeAssignment?.student;
      return [
        r.paymentId,
        r.amount,
        r.payment?.createdAt ? new Date(r.payment.createdAt).toLocaleDateString() : "",
        r.payment?.mode || "OFFLINE",
        student?.studentUid || "",
        `"${student?.name || ""}"`,
        `"${student?.course?.name || ""}"`,
      ].join(",");
    });

    const csvContent =
      "data:text/csv;charset=utf-8," + [headers, ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Fee_Collection_Report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const sendDueReminders = async () => {
    setReminderBusy(true);
    try {
      const result = await adminFetch<{ message: string }>("/notifications/send-due-reminders", token, {
        method: "POST",
        body: JSON.stringify({ daysThreshold: 7 }),
      });
      alert(result.message);
    } catch (reason) {
      alert(reason instanceof Error ? reason.message : "Unable to send due reminders.");
    } finally {
      setReminderBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="admin-page-heading compact admin-report-heading">
        <div>
          <p className="eyebrow">FINANCIAL INSIGHTS</p>
          <h1>Fee Collection Reports</h1>
          <p>Trace daily, weekly, and course-wise fee transactions.</p>
        </div>
        <div className="admin-report-actions">
          <button
            onClick={sendDueReminders}
            disabled={reminderBusy}
            className="admin-primary-action flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition disabled:opacity-50"
          >
            <Bell size={15} />{" "}
            Send Fee Due Reminders
          </button>
          <button
            onClick={exportCSV}
            className="admin-secondary-action flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition"
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      {error && <p role="alert" className="admin-form-error">{error}</p>}

      {loading || error ? null : reports.length === 0 ? (
        <div className="admin-data-card rounded-2xl p-12 text-center text-slate-600">
          No fee payment allocations recorded yet.
        </div>
      ) : (
        <div className="admin-data-card rounded-2xl overflow-x-auto">
          <table className="admin-data-table w-full min-w-[620px] text-left text-sm">
            <thead className="uppercase text-xs font-semibold tracking-wider">
              <tr>
                <th className="px-6 py-4">Transaction ID</th>
                <th className="px-6 py-4">Student</th>
                <th className="px-6 py-4">Amount</th>
                <th className="px-6 py-4">Date</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((row: any) => {
                const student = row.installment?.feeAssignment?.student;
                return (
                  <tr
                    key={`${row.paymentId}-${row.installmentId}`}
                  >
                    <td className="px-6 py-4 font-mono text-xs text-blue-800 uppercase">
                      {row.paymentId}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">
                        {student?.name}
                      </div>
                      <div className="student-id-highlight mt-1">
                        {student?.studentUid}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-bold text-emerald-700">
                      ₹{formatINR(Number(row.amount))}
                    </td>
                    <td className="px-6 py-4 text-slate-600 text-xs">
                      {row.payment?.createdAt
                        ? new Date(row.payment.createdAt).toLocaleDateString()
                        : "N/A"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type CertificateField = {
  key: string;
  label: string;
  type?: "text" | "date";
  required?: boolean;
};

const transferCertificateFields: CertificateField[] = [
  { key: "certificateNumber", label: "Transfer certificate number" },
  { key: "collegeName", label: "Junior college name", required: true },
  { key: "pupilName", label: "Name of the pupil", required: true },
  { key: "fatherName", label: "Name of the father" },
  { key: "motherName", label: "Name of the mother" },
  { key: "nationality", label: "Nationality" },
  { key: "religion", label: "Religion" },
  { key: "casteCommunity", label: "Caste / community" },
  { key: "dateOfBirth", label: "Date of birth", type: "date" },
  { key: "admissionNumber", label: "Admission number" },
  { key: "dateOfAdmission", label: "Date of admission", type: "date" },
  { key: "classAtAdmission", label: "Class at admission" },
  { key: "mediumOfInstruction", label: "Medium of instruction" },
  { key: "firstLanguage", label: "First language" },
  { key: "secondLanguage", label: "Second language" },
  { key: "thirdLanguage", label: "Third language" },
  { key: "lastClassStudied", label: "Last class studied" },
  { key: "qualifiedForPromotion", label: "Qualified for promotion" },
  { key: "reasonForLeaving", label: "Reason for leaving" },
  { key: "feeConcession", label: "Fee concession / scholarship" },
  { key: "personalMarks", label: "Personal marks of identification" },
  { key: "dateLeft", label: "Date the pupil left", type: "date" },
  { key: "conduct", label: "Conduct", required: true },
  { key: "issueDate", label: "Date of issue", type: "date", required: true },
];

const bonafideCertificateFields: CertificateField[] = [
  { key: "certificateNumber", label: "Certificate number" },
  { key: "admissionNumber", label: "Admission number" },
  { key: "pupilName", label: "Student name", required: true },
  { key: "parentName", label: "Father / parent name" },
  { key: "course", label: "Course studied", required: true },
  { key: "academicYear", label: "Academic year / group", required: true },
  { key: "dateOfBirth", label: "Date of birth", type: "date" },
  { key: "conduct", label: "Conduct and character", required: true },
  { key: "place", label: "Place of issue" },
  { key: "issueDate", label: "Date of issue", type: "date", required: true },
];

function CertificateCenter({ token }: { token: string }) {
  const [studentUid, setStudentUid] = useState("");
  const [detail, setDetail] = useState<StudentDetail | null>(null);
  const [certificateType, setCertificateType] =
    useState<CertificateType>("TRANSFER");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [searching, setSearching] = useState(false);
  const [generating, setGenerating] = useState(false);
  const activeFields =
    certificateType === "TRANSFER"
      ? transferCertificateFields
      : bonafideCertificateFields;

  async function loadStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSearching(true);
    try {
      const result = await adminFetch<StudentDetail>(
        `/students/${encodeURIComponent(studentUid.trim().toUpperCase())}`,
        token,
      );
      setDetail(result);
      setFields(makeCertificateFields(result, certificateType));
    } catch (reason) {
      setDetail(null);
      setFields({});
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to load student record",
      );
    } finally {
      setSearching(false);
    }
  }

  function changeType(nextType: CertificateType) {
    setCertificateType(nextType);
    setNotice("");
    if (detail) setFields(makeCertificateFields(detail, nextType));
  }

  async function generateCertificate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    setError("");
    setNotice("");
    setGenerating(true);
    try {
      const result = await adminFetch<{ outstandingAmount: number }>(
        `/students/${encodeURIComponent(detail.student.studentUid)}/certificates/issue`,
        token,
        {
          method: "POST",
          body: JSON.stringify({ certificateType, fields }),
        },
      );
      if (result.outstandingAmount > 0) {
        const dueAmount = `₹${formatINR(result.outstandingAmount)}`;
        setNotice(
          `Fee due alert: ${dueAmount} remains unpaid. Certificate generation is continuing.`,
        );
        window.alert(
          `Fee due alert: ${dueAmount} remains unpaid. The certificate will still be generated.`,
        );
      } else {
        setNotice("Certificate generated and recorded successfully.");
      }
      await downloadCertificate(
        certificateType,
        fields,
        detail.organization.college,
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to generate certificate",
      );
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="certificate-center">
      <div className="admin-page-heading compact">
        <p className="eyebrow">STUDENT DOCUMENTS</p>
        <h1>Generate a certificate.</h1>
        <p>
          Look up the student record. Available profile details are filled in
          automatically.
        </p>
      </div>
      <form className="admin-search certificate-lookup" onSubmit={loadStudent}>
        <input
          value={studentUid}
          onChange={(event) => setStudentUid(event.target.value)}
          placeholder="Enter Student ID"
          aria-label="Student ID"
          required
        />
        <button className="primary-button" disabled={searching}>
          Load student
        </button>
      </form>
      {error && (
        <p className="admin-form-error" role="alert">
          {error}
        </p>
      )}
      {detail && (
        <>
          {detail.fees.pending > 0 && (
            <div className="certificate-fee-alert" role="status">
              <IndianRupee size={20} />
              <div>
                <strong>Outstanding fees</strong>
                <span>
                ₹{formatINR(detail.fees.pending)} remains unpaid.
                  You may continue, but confirm dues before issuing the
                  certificate.
                </span>
              </div>
            </div>
          )}
          <section className="certificate-student-summary">
            <div>
              <span>STUDENT RECORD</span>
              <strong>{detail.student.name}</strong>
              <small>
                <span className="student-id-highlight">{detail.student.studentUid}</span>{" "}
                · {detail.organization.course} · {detail.organization.branch}
              </small>
            </div>
            <div>
              <span>FEE BALANCE</span>
              <strong
                className={
                  detail.fees.pending > 0 ? "certificate-balance-due" : ""
                }
              >
                ₹{formatINR(detail.fees.pending)}
              </strong>
              <small>{detail.fees.pending > 0 ? "Outstanding" : "Clear"}</small>
            </div>
          </section>
          <div
            className="certificate-type-switch"
            role="group"
            aria-label="Certificate type"
          >
            <button
              type="button"
              className={certificateType === "TRANSFER" ? "active" : ""}
              aria-pressed={certificateType === "TRANSFER"}
              onClick={() => changeType("TRANSFER")}
            >
              Transfer Certificate (TC)
            </button>
            <button
              type="button"
              className={certificateType === "BONAFIDE_CONDUCT" ? "active" : ""}
              aria-pressed={certificateType === "BONAFIDE_CONDUCT"}
              onClick={() => changeType("BONAFIDE_CONDUCT")}
            >
              Bonafide & Conduct (CC)
            </button>
          </div>
          <form className="certificate-fields" onSubmit={generateCertificate}>
            <div className="certificate-fields-heading">
              <div>
                <p className="eyebrow">
                  {certificateType === "TRANSFER"
                    ? "TRANSFER CERTIFICATE"
                    : "BONAFIDE & CONDUCT CERTIFICATE"}
                </p>
                <h2>
                  {certificateType === "TRANSFER"
                    ? "Transfer Certificate"
                    : "Bonafide and Conduct Certificate"}
                </h2>
              </div>
              <span>Prefilled from student record where available</span>
            </div>
            <div className="certificate-field-grid">
              {activeFields.map((field) => (
                <label key={field.key}>
                  <span>
                    {field.label}
                    {field.required ? " *" : ""}
                  </span>
                  <input
                    type={field.type ?? "text"}
                    value={fields[field.key] ?? ""}
                    onChange={(event) =>
                      setFields((current) => ({
                        ...current,
                        [field.key]: event.target.value,
                      }))
                    }
                    required={field.required}
                  />
                </label>
              ))}
            </div>
            <div className="certificate-actions">
              <button className="primary-button" disabled={generating}>
                {generating
                  ? "Generating..."
                  : `Generate ${certificateType === "TRANSFER" ? "TC" : "CC"} PDF`}
              </button>
            </div>
          </form>
          {notice && (
            <p
              className={
                detail.fees.pending > 0
                  ? "certificate-notice due"
                  : "certificate-notice"
              }
              role="status"
            >
              {notice}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function makeCertificateFields(
  detail: StudentDetail,
  type: CertificateType,
): Record<string, string> {
  const date = new Date().toISOString().slice(0, 10);
  const base = {
    pupilName: detail.student.name,
    fatherName: detail.student.fatherName ?? "",
    admissionNumber: detail.student.studentUid,
    course: detail.organization.course,
    academicYear: detail.student.academicYear,
    issueDate: date,
    conduct: "GOOD",
  };
  const profile = detail.student;
  if (type === "TRANSFER")
    return {
      ...base,
      certificateNumber: `NSR/TC/${new Date().getFullYear()}/${profile.studentUid}`,
      collegeName: detail.organization.college,
      qualifiedForPromotion: "",
      dateOfBirth: profile.dateOfBirth ?? "",
      dateOfAdmission: "",
      classAtAdmission: "",
      mediumOfInstruction: profile.mediumOfInstruction ?? "",
      firstLanguage: profile.firstLanguage ?? "",
      secondLanguage: profile.secondLanguage ?? "",
      thirdLanguage: profile.thirdLanguage ?? "",
      lastClassStudied: detail.organization.course,
      reasonForLeaving: "",
      feeConcession: "",
      personalMarks: "",
      motherName: profile.motherName ?? "",
      nationality: profile.nationality ?? "INDIAN",
      religion: profile.religion ?? "",
      casteCommunity: profile.casteCommunity ?? "",
      dateLeft: "",
    };
  return {
    ...base,
    certificateNumber: `NSR/CC/${new Date().getFullYear()}/${profile.studentUid}`,
    parentName: profile.fatherName ?? "",
    dateOfBirth: profile.dateOfBirth ?? "",
    course: detail.organization.course,
    place: detail.organization.location,
  };
}

async function downloadCertificate(
  type: CertificateType,
  fields: Record<string, string>,
  collegeName: string,
) {
  const { jsPDF } = await import("jspdf");
  const isTransfer = type === "TRANSFER";
  const document = new jsPDF({
    orientation: isTransfer ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });
  const pageWidth = document.internal.pageSize.getWidth();
  document.setDrawColor(23, 61, 55);
  document.setLineWidth(0.8);
  document.rect(
    8,
    8,
    pageWidth - 16,
    document.internal.pageSize.getHeight() - 16,
  );
  document.setTextColor(23, 61, 55);
  document.setFont("helvetica", "bold");
  document.setFontSize(isTransfer ? 17 : 18);
  document.text(collegeName.toUpperCase(), pageWidth / 2, 18, {
    align: "center",
  });
  document.setFontSize(isTransfer ? 12 : 15);
  document.text(
    isTransfer ? "TRANSFER CERTIFICATE" : "BONAFIDE AND CONDUCT CERTIFICATE",
    pageWidth / 2,
    27,
    { align: "center" },
  );
  document.setFont("helvetica", "normal");
  document.setFontSize(9);
  document.text(`Certificate No: ${fields.certificateNumber ?? ""}`, 14, 35);
  if (isTransfer) {
    const rows: Array<[string, string]> = transferCertificateFields.map(
      (field) => [field.label, fields[field.key] || "—"],
    );
    const half = Math.ceil(rows.length / 2);
    const drawColumn = (items: Array<[string, string]>, x: number) => {
      let y = 43;
      for (const [label, value] of items) {
        document.setFont("helvetica", "bold");
        document.text(label, x, y);
        document.setFont("helvetica", "normal");
        const valueLines = document.splitTextToSize(value, 67) as string[];
        document.text(valueLines.slice(0, 2), x + 60, y);
        y += 10;
      }
    };
    drawColumn(rows.slice(0, half), 14);
    drawColumn(rows.slice(half), 154);
    document.setFont("helvetica", "bold");
    document.text(
      "Principal signature: ____________________",
      pageWidth - 86,
      194,
    );
  } else {
    const statement = `This is to certify that ${fields.pupilName ?? ""}, son/daughter of ${fields.parentName ?? fields.fatherName ?? ""}, is/was a student of ${collegeName}, studying/studied ${fields.course ?? ""} during the academic year ${fields.academicYear ?? ""}. The date of birth as per college records is ${fields.dateOfBirth || "________________"}. His/Her conduct and character are ${fields.conduct ?? ""}.`;
    document.setFontSize(13);
    const lines = document.splitTextToSize(
      statement,
      pageWidth - 48,
    ) as string[];
    document.text(lines, 24, 85, { lineHeightFactor: 1.8 });
    document.setFontSize(10);
    document.text(`Admission No: ${fields.admissionNumber ?? ""}`, 24, 55);
    document.text(`Course: ${fields.course ?? ""}`, 24, 65);
    document.text(`Academic year: ${fields.academicYear ?? ""}`, 24, 75);
    document.text(`Place: ${fields.place ?? ""}`, 24, 153);
    document.text(`Date: ${fields.issueDate ?? ""}`, 24, 162);
    document.setFont("helvetica", "bold");
    document.text("Principal", pageWidth - 45, 175);
    document.text("________________________", pageWidth - 68, 170);
  }
  document.save(
    `${fields.certificateNumber || detailFileName(fields.pupilName)}.pdf`,
  );
}

function detailFileName(value?: string) {
  return (value || "student-certificate").trim().replace(/[^a-z0-9-]+/gi, "-");
}

function StudentDetails({
  detail,
  token,
  onPaymentRecorded,
}: {
  detail: StudentDetail;
  token: string;
  onPaymentRecorded: () => Promise<void>;
}) {
  const fields = [
    ["Student ID", detail.student.studentUid],
    ["Name", detail.student.name],
    ["Father name", detail.student.fatherName],
    ["Age", detail.student.age],
    ["Gender", detail.student.gender],
    ["Mobile", detail.student.mobile],
    ["Email", detail.student.email],
    ["Address", detail.student.address],
    ["Village", detail.student.village],
    ["PIN", detail.student.pin],
    ["Academic year", detail.student.academicYear],
    ["Status", detail.student.status],
    ["College", detail.organization.college],
    ["Branch", detail.organization.branch],
    ["Course", detail.organization.course],
  ];
  const totalDiscountAmount = detail.fees.discounts.reduce(
    (total, discount) => total + discount.amount,
    0,
  );
  return (
    <div className="admin-student-detail">
      <section className="portal-card">
        <div className="card-heading">
          <div>
            <p className="eyebrow">MASTER RECORD</p>
            <h2>{detail.student.name}</h2>
          </div>
          <span className="immutable-label">ID immutable</span>
        </div>
        <div className="detail-grid">
          {fields.map(([label, value]) => (
            <div className={label === "Student ID" ? "student-id-detail-cell" : ""} key={label}>
              <span>{label}</span>
              <strong className={label === "Student ID" ? "student-id-highlight" : ""}>{value ?? "Not provided"}</strong>
            </div>
          ))}
        </div>
      </section>
      <section className="portal-card fee-summary">
        <div>
          <span>Total fee</span>
          <strong>₹{formatINR(detail.fees.totalFee)}</strong>
        </div>
        <div>
          <span>Paid</span>
          <strong className="green">
            ₹{formatINR(detail.fees.paid)}
          </strong>
        </div>
        <div>
          <span>Pending</span>
          <strong className="coral">
            ₹{formatINR(detail.fees.pending)}
          </strong>
        </div>
      </section>
      <section className="portal-card fee-summary">
        <div>
          <span>Book fee</span>
          <strong>₹{formatINR(detail.fees.breakdown.bookFee)}</strong>
        </div>
        <div>
          <span>Dhobi fee</span>
          <strong>₹{formatINR(detail.fees.breakdown.dhobiFee)}</strong>
        </div>
        <div>
          <span>Advance / fixed deposit</span>
          <strong>₹{formatINR(detail.fees.breakdown.advance)}</strong>
        </div>
        <div>
          <span>Pocket money</span>
          <strong className="green">
            ₹{formatINR(detail.fees.breakdown.pocketMoneyBalance)}
          </strong>
          <small className="block mt-1 text-[10px] text-slate-500">
            Assigned ₹{formatINR(detail.fees.breakdown.pocketMoney)}
          </small>
        </div>
      </section>
      {detail.fees.pending > 0 && (
        <OfflinePaymentCard
          detail={detail}
          token={token}
          onPaymentRecorded={onPaymentRecorded}
        />
      )}
      <section className="portal-card">
        <p className="eyebrow">INSTALLMENTS</p>
        {detail.fees.installments.map((installment, index) => (
          <div className="admin-installment" key={installment.id}>
            <span>
              Year {index + 1}
              <small>Due {formatDate(installment.dueDate)}</small>
            </span>
            <strong>₹{formatINR(installment.amount)}</strong>
            <span className="text-[10px] font-normal text-emerald-700">
              Paid ₹{formatINR(installment.paid)} · <span className="text-[9px] font-normal text-amber-700">[ Remaining ₹{formatINR(Math.max(installment.amount - installment.paid, 0))} ]</span>
            </span>
          </div>
        ))}
      </section>
      <section className="portal-card">
        <p className="eyebrow">PAYMENTS & RECEIPTS</p>
        {detail.payments.length ? (
          detail.payments.map((payment) => (
            <div className="admin-record-row" key={payment.reference}>
              <span>
                <strong>₹{formatINR(payment.amount)}</strong>
                <small>
                  {formatDate(payment.paidAt)} ·{" "}
                  {payment.mode.replaceAll("_", " ")}
                </small>
              </span>
              <span>
                <b className="uppercase">{payment.reference}</b>
                <small>{payment.receiptNumber ?? "Receipt pending"}</small>
              </span>
            </div>
          ))
        ) : (
          <p className="admin-empty-copy">No successful payments recorded.</p>
        )}
      </section>
      <section className="portal-card">
        <div className="card-heading">
          <p className="eyebrow">DISCOUNTS</p>
          <div className="text-right">
            <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Total concession
            </span>
            <strong className="mt-1 block text-base font-bold text-emerald-700">
              ₹{formatINR(totalDiscountAmount)}
            </strong>
          </div>
        </div>
        {detail.fees.discounts.length ? (
          detail.fees.discounts.map((discount) => (
            <div
              className="admin-record-row"
              key={`${discount.name}-${discount.approvedAt}`}
            >
              <span>
                <strong>{discount.name}</strong>
                <small>Approved {formatDate(discount.approvedAt)}</small>
              </span>
              <b>₹{formatINR(discount.amount)}</b>
            </div>
          ))
        ) : (
          <p className="admin-empty-copy">No discounts applied.</p>
        )}
      </section>
      <section className="portal-card">
        <p className="eyebrow">STATUS HISTORY</p>
        {detail.statusHistory.map((history) => (
          <div className="admin-record-row" key={history.id}>
            <span>
              <strong>
                {history.fromStatus ? `${history.fromStatus} → ` : ""}
                {history.toStatus}
              </strong>
              <small>
                {history.reason ?? "Status updated"} ·{" "}
                {formatDate(history.createdAt)}
              </small>
            </span>
            <b>{history.changedBy}</b>
          </div>
        ))}
      </section>
    </div>
  );
}

function OfflinePaymentCard({
  detail,
  token,
  onPaymentRecorded,
}: {
  detail: StudentDetail;
  token: string;
  onPaymentRecorded: () => Promise<void>;
}) {
  const [mode, setMode] = useState<"CASH" | "UPI">("CASH");
  const [amount, setAmount] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [feeCollectedBy, setFeeCollectedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<OfflinePaymentResult | null>(null);
  const [requestId, setRequestId] = useState(createRequestId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult(null);
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0)
      return setError("Enter a positive payment amount.");
    if (numericAmount > detail.fees.pending)
      return setError(
        `Amount cannot exceed ₹${formatINR(detail.fees.pending)}.`,
      );
    if (feeCollectedBy.trim().length < 2)
      return setError("Enter the fee collecting person's name.");
    if (mode === "UPI" && !referenceNumber.trim())
      return setError("UPI reference number is required.");
    setBusy(true);
    try {
      const payment = await adminFetch<OfflinePaymentResult>(
        `/students/${encodeURIComponent(detail.student.studentUid)}/offline-payments`,
        token,
        {
          method: "POST",
          body: JSON.stringify({
            amount: numericAmount,
            mode,
            feeCollectedBy: feeCollectedBy.trim(),
            referenceNumber: referenceNumber.trim() || undefined,
            notes: notes.trim() || undefined,
            paymentDate: new Date().toISOString(),
            idempotencyKey: requestId,
          }),
        },
      );
      setResult(payment);
      setAmount("");
      setReferenceNumber("");
      setFeeCollectedBy("");
      setNotes("");
      await onPaymentRecorded();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to record payment",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="portal-card admin-offline-payment">
      <div className="card-heading">
        <div>
          <p className="eyebrow">OFFLINE COLLECTION</p>
          <h2>Record Cash / UPI payment</h2>
        </div>
        <IndianRupee size={20} />
      </div>
      {result ? (
        <div className="admin-payment-result">
          <CheckCircle2 size={28} />
          <div>
            <strong>₹{formatINR(result.amount)} recorded</strong>
            <p>
              {result.receiptNumber} · <span className="uppercase">{result.transactionNumber}</span>
            </p>
            <p>Fee collected by {result.feeCollectedBy}</p>
          </div>
          <button
            className="primary-button"
            onClick={() => downloadAdminReceipt(detail, result)}
          >
            Download receipt
          </button>
          <button
            className="text-link"
            onClick={() => {
              setResult(null);
              setRequestId(createRequestId());
            }}
          >
            Record another
          </button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <label>
            <span>Amount (₹)</span>
            <input
              type="number"
              min="1"
              max={detail.fees.pending}
              step="1"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </label>
          <label>
            <span>Mode</span>
            <select
              value={mode}
              onChange={(event) =>
                setMode(event.target.value as "CASH" | "UPI")
              }
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
            </select>
          </label>
          {mode === "UPI" && (
            <label>
              <span>UPI reference</span>
              <input
                value={referenceNumber}
                onChange={(event) => setReferenceNumber(event.target.value)}
                maxLength={100}
                required
              />
            </label>
          )}
          <label>
            <span>Fee collected by</span>
            <input
              value={feeCollectedBy}
              onChange={(event) => setFeeCollectedBy(event.target.value)}
              minLength={2}
              maxLength={120}
              autoComplete="name"
              placeholder="Collector's full name"
              required
            />
          </label>
          <label className="admin-notes">
            <span>Notes</span>
            <input
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={500}
              placeholder="Optional collection note"
            />
          </label>
          {error && <p className="admin-form-error">{error}</p>}
          <button className="primary-button" disabled={busy}>
            Record payment & generate receipt
          </button>
        </form>
      )}
    </section>
  );
}

function CreateStudent({
  token,
  context,
  onCreated,
}: {
  token: string;
  context: AdminContext;
  onCreated: () => void;
}) {
  const scope = context.scopes[0];
  const currentYear = new Date().getFullYear();
  const [admissionYear, setAdmissionYear] = useState(currentYear);
  const [academicYear, setAcademicYear] = useState(`${currentYear}-${currentYear + 1}`);
  const [courseId, setCourseId] = useState(context.courses[0]?.id ?? "");
  const [courseFee, setCourseFee] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  function updateAdmissionYear(value: string) {
    const year = Number(value);
    setAdmissionYear(year);
    if (Number.isInteger(year) && year >= 2000 && year <= 2100) setAcademicYear(`${year}-${year + 1}`);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setFieldErrors({});
    setMessage("");
    if (!scope) return setError("No college is assigned to this College Admin account.");
    const formElement = event.currentTarget;
    const validationErrors = validateStudentForm(formElement);
    if (Object.keys(validationErrors).length) {
      setFieldErrors(validationErrors);
      return;
    }
    const form = Object.fromEntries(new FormData(formElement));
    const body = {
      ...form,
      age: Number(form.age),
      admissionYear,
      academicYear,
      courseId,
      courseFee: Number(courseFee),
      bookFee: Number(form.bookFee || 0),
      dhobiFee: Number(form.dhobiFee || 0),
      pocketMoney: Number(form.pocketMoney || 0),
      fixedDeposit: Number(form.fixedDeposit || 0),
      collegeId: scope.college.id,
    };
    setBusy(true);
    try {
      const result = await adminFetch<{ studentUid: string }>("/students", token, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setMessage(`Student ${result.studentUid} created. The temporary password was sent to the registered email.`);
      formElement.reset();
      onCreated();
    } catch (reason) {
      if (reason instanceof AdminRequestError && Object.keys(reason.fieldErrors).length) {
        setFieldErrors(reason.fieldErrors);
      } else {
        setError(reason instanceof Error ? reason.message : "Unable to create student");
      }
    } finally {
      setBusy(false);
    }
  }

  function clearFieldError(name: string) {
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }
  return (
    <>
      <div className="admin-page-heading compact">
        <p className="eyebrow">NEW ADMISSION</p>
        <h1>Create student and assign fees.</h1>
      </div>
      <form className="admin-create-form" onSubmit={submit} noValidate>
        <fieldset>
          <legend>Student identity</legend>
          <FormField name="name" label="Full name" required error={fieldErrors.name} onErrorClear={clearFieldError} />
          <FormField name="fatherName" label="Father name" required error={fieldErrors.fatherName} onErrorClear={clearFieldError} />
          <label>
            <span>Gender</span>
            <select name="gender" required aria-invalid={Boolean(fieldErrors.gender)} onChange={() => clearFieldError("gender")}>
              <option value="">Select</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
            <FieldError message={fieldErrors.gender} />
          </label>
          <FormField name="age" label="Age" type="number" min="14" max="80" required error={fieldErrors.age} onErrorClear={clearFieldError} />
          <FormField name="mobile" label="Mobile" placeholder="10-digit number" required error={fieldErrors.mobile} onErrorClear={clearFieldError} />
          <FormField name="email" label="Email" type="email" required error={fieldErrors.email} onErrorClear={clearFieldError} />
        </fieldset>
        <fieldset>
          <legend>Address & academics</legend>
          <FormField name="address" label="Address" placeholder="Enter your complete address" minLength={5} required error={fieldErrors.address} onErrorClear={clearFieldError} helper="Enter at least 5 characters." />
          <FormField name="village" label="Village / City" required error={fieldErrors.village} onErrorClear={clearFieldError} />
          <FormField name="pin" label="PIN" placeholder="6 digits" required error={fieldErrors.pin} onErrorClear={clearFieldError} />
          <label>
            <span>Admission year</span>
            <input name="admissionYear" type="number" min="2000" max="2100" value={admissionYear} onChange={(event) => { updateAdmissionYear(event.target.value); clearFieldError("admissionYear"); }} required aria-invalid={Boolean(fieldErrors.admissionYear)} />
            <FieldError message={fieldErrors.admissionYear} />
          </label>
          <label>
            <span>Academic year</span>
            <input name="academicYear" value={academicYear} readOnly required aria-invalid={Boolean(fieldErrors.academicYear)} />
            <FieldError message={fieldErrors.academicYear} />
          </label>
          <label>
            <span>Course</span>
            <select name="courseId" value={courseId} onChange={(event) => { setCourseId(event.target.value); clearFieldError("courseId"); }} required aria-invalid={Boolean(fieldErrors.courseId)}>
              {context.courses.map((course) => <option value={course.id} key={course.id}>{course.programType.replaceAll("_", " ")} - {course.name}</option>)}
            </select>
            <FieldError message={fieldErrors.courseId} />
          </label>
          <label>
            <span>College</span>
            <input value={scope?.college.name ?? "No college assigned"} disabled />
          </label>
        </fieldset>
        <fieldset>
          <legend>Certificate profile</legend>
          <FormField name="motherName" label="Mother name" error={fieldErrors.motherName} onErrorClear={clearFieldError} />
          <FormField name="dateOfBirth" label="Date of birth" type="date" error={fieldErrors.dateOfBirth} onErrorClear={clearFieldError} />
          <FormField name="nationality" label="Nationality" defaultValue="INDIAN" error={fieldErrors.nationality} onErrorClear={clearFieldError} />
          <FormField name="religion" label="Religion" error={fieldErrors.religion} onErrorClear={clearFieldError} />
          <FormField name="casteCommunity" label="Caste / community" error={fieldErrors.casteCommunity} onErrorClear={clearFieldError} />
          <FormField name="mediumOfInstruction" label="Medium of instruction" error={fieldErrors.mediumOfInstruction} onErrorClear={clearFieldError} />
          <FormField name="firstLanguage" label="First language" error={fieldErrors.firstLanguage} onErrorClear={clearFieldError} />
          <FormField name="secondLanguage" label="Second language" error={fieldErrors.secondLanguage} onErrorClear={clearFieldError} />
          <FormField name="thirdLanguage" label="Third language" error={fieldErrors.thirdLanguage} onErrorClear={clearFieldError} />
        </fieldset>
        <fieldset className="fee-fieldset">
          <legend>Fee assignment</legend>
          <p>Enter the course fee and fee components. These amounts are locked after admission; only Super Admin can correct the course fee.</p>
          <label className={fieldErrors.courseFee ? "has-field-error" : undefined}>
            <span>Course Fee (₹)</span>
            <input name="courseFee" type="number" min="1" step="1" value={courseFee} onChange={(event) => { setCourseFee(event.target.value); clearFieldError("courseFee"); }} required aria-invalid={Boolean(fieldErrors.courseFee)} />
            <FieldError message={fieldErrors.courseFee} />
          </label>
          <FormField name="bookFee" label="Book Fee (₹)" type="number" min="0" step="1" defaultValue="0" required error={fieldErrors.bookFee} onErrorClear={clearFieldError} />
          <FormField name="dhobiFee" label="Dhobi Fee (₹)" type="number" min="0" step="1" defaultValue="0" required error={fieldErrors.dhobiFee} onErrorClear={clearFieldError} />
          <FormField name="pocketMoney" label="Pocket Money (₹)" type="number" min="0" step="1" defaultValue="0" required error={fieldErrors.pocketMoney} onErrorClear={clearFieldError} />
          <FormField name="fixedDeposit" label="Fixed Deposit (₹)" type="number" min="0" step="1" defaultValue="0" required error={fieldErrors.fixedDeposit} onErrorClear={clearFieldError} />
        </fieldset>
        {error && <p className="admin-form-error">{error}</p>}
        {message && <p role="status" className="admin-form-success">{message}</p>}
        <button className="primary-button" disabled={busy}>{busy ? "Creating student..." : "Create student and lock fee details"}</button>
      </form>
    </>
  );
}

function FormField({
  name,
  label,
  error,
  helper,
  onErrorClear,
  onChange,
  ...props
}: {
  name: string;
  label: string;
  error?: string;
  helper?: string;
  onErrorClear?: (name: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "name">) {
  return (
    <label className={error ? "has-field-error" : undefined}>
      <span>{label}</span>
      <input
        name={name}
        {...props}
        aria-invalid={Boolean(error)}
        onChange={(event) => {
          onChange?.(event);
          onErrorClear?.(name);
        }}
      />
      {helper && !error && <small className="field-helper">{helper}</small>}
      <FieldError message={error} />
    </label>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="field-error" role="alert">{message}</p> : null;
}

function validateStudentForm(form: HTMLFormElement) {
  const errors: Record<string, string> = {};
  for (const control of Array.from(form.elements)) {
    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement)) continue;
    if (!control.name || control.validity.valid) continue;

    const label = control.closest("label")?.querySelector("span")?.textContent?.trim() || control.name;
    const validity = control.validity;
    if (validity.valueMissing) errors[control.name] = `${label} is required.`;
    else if (validity.tooShort && control instanceof HTMLInputElement) errors[control.name] = `${label} must contain at least ${control.minLength} characters.`;
    else if (validity.typeMismatch && control instanceof HTMLInputElement && control.type === "email") errors[control.name] = "Enter a valid email address.";
    else if (validity.rangeUnderflow && control instanceof HTMLInputElement) errors[control.name] = `${label} must be at least ${control.min}.`;
    else if (validity.rangeOverflow && control instanceof HTMLInputElement) errors[control.name] = `${label} must not exceed ${control.max}.`;
    else if (validity.patternMismatch && control.name === "pin") errors[control.name] = "Enter a valid 6-digit PIN code.";
    else if (validity.patternMismatch && control.name === "mobile") errors[control.name] = "Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.";
    else errors[control.name] = `Enter a valid ${label.toLowerCase()}.`;
  }
  return errors;
}

class AdminRequestError extends Error {
  constructor(message: string, readonly fieldErrors: Record<string, string>) {
    super(message);
    this.name = "AdminRequestError";
  }
}

function parseFieldErrors(details: Array<{ path?: unknown[]; message?: string }> | undefined) {
  const errors: Record<string, string> = {};
  for (const detail of details ?? []) {
    const name = detail.path?.[0];
    if (typeof name === "string" && detail.message && !errors[name]) errors[name] = detail.message;
  }
  return errors;
}

function createRequestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function downloadAdminReceipt(
  detail: StudentDetail,
  payment: OfflinePaymentResult,
) {
  const { jsPDF } = await import("jspdf");
  const document = new jsPDF();
  document.setFont("helvetica", "bold");
  document.setFontSize(20);
  document.text("NSR Impulse Educational Institutions", 20, 24);
  document.setTextColor(211, 91, 70);
  document.setFontSize(11);
  document.text("OFFICIAL PAYMENT RECEIPT", 20, 34);
  document.setDrawColor(24, 62, 54);
  document.line(20, 40, 190, 40);
  document.setTextColor(30, 60, 54);
  document.setFont("helvetica", "normal");
  const rows: Array<[string, string]> = [
    ["Receipt number", payment.receiptNumber],
    ["Transaction number", payment.transactionNumber],
    ["Payment date", formatDate(payment.paidAt)],
    ["Payment mode", payment.mode],
    ["Fee collected by", payment.feeCollectedBy],
    ["Student ID", detail.student.studentUid],
    ["Student name", detail.student.name],
    ["Course", detail.organization.course],
    ["College", detail.organization.college],
    ["Branch", detail.organization.branch],
  ];
  let y = 54;
  for (const [label, value] of rows) {
    document.setFont("helvetica", "bold");
    document.text(label, 20, y);
    document.setFont("helvetica", "normal");
    document.text(value, 72, y);
    y += 10;
  }
  document.setFillColor(231, 239, 233);
  document.rect(20, y + 2, 170, 25, "F");
  document.setFont("helvetica", "bold");
  document.setFontSize(13);
  document.text("Amount paid", 27, y + 17);
  document.setFontSize(18);
  document.text(`INR ${formatINR(payment.amount)}`, 135, y + 17);
  document.setFont("helvetica", "normal");
  document.setFontSize(10);
  document.setTextColor(100, 115, 108);
  document.text(
    "Recorded by an authorized College Admin and stored in the central database.",
    20,
    272,
  );
  document.save(`${payment.receiptNumber}.pdf`);
}

async function adminFetch<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${apiBase}/api/v1/admin${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
    cache: "no-store",
  });
  const result = (await response.json()) as {
    success?: boolean;
    data?: T;
    error?: {
      message?: string;
      details?: Array<{ path?: unknown[]; message?: string }>;
    };
  };
  if (!response.ok || !result.success || !result.data) {
    const message = result.error?.message ?? "Admin request failed";
    throw new AdminRequestError(message, parseFieldErrors(result.error?.details));
  }
  return result.data;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(
    new Date(value),
  );
}
