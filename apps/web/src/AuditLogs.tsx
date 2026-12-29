import { FormEvent, useEffect, useState } from "react";
import { apiBase } from "./api";

type College = { id: string; name: string; branches: Array<{ id: string; name: string }> };
type Filters = {
  studentUid: string;
  adminId: string;
  collegeId: string;
  branchId: string;
  from: string;
  to: string;
  action: string;
};
type AuditReport = {
  records: Array<{
    id: string;
    createdAt: string;
    action: string;
    entity: string;
    actor: { type: "ADMIN" | "STUDENT"; id: string } | null;
    student: { studentUid: string; name: string | null } | null;
    collegeName: string | null;
    branchName: string | null;
    details: {
      amount: string | null;
      requestedAmount: string | null;
      approvedAmount: string | null;
      totalFee: string | null;
      totalAmount: string | null;
      previousCourseFee: string | null;
      courseFee: string | null;
      mode: string | null;
      transactionNumber: string | null;
      receiptNumber: string | null;
    };
  }>;
  pagination: { page: number; totalItems: number; totalPages: number };
};

const initialFilters: Filters = { studentUid: "", adminId: "", collegeId: "", branchId: "", from: "", to: "", action: "" };
const inputClass = "mt-1.5 block w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:bg-white";

export function AuditLogs({ token, colleges }: { token: string; colleges: College[] }) {
  const [filters, setFilters] = useState(initialFilters);
  const [request, setRequest] = useState({ filters: initialFilters, page: 1 });
  const [report, setReport] = useState<AuditReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const selectedCollege = colleges.find(college => college.id === filters.collegeId);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setBusy(true);
      setError("");
      setReport(null);
      try {
        const params = new URLSearchParams({ page: String(request.page) });
        for (const [key, value] of Object.entries(request.filters)) {
          if (value) params.set(key, value);
        }
        const response = await fetch(`${apiBase}/api/v1/super-admin/audit-logs?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        const json: { success: boolean; data: AuditReport; error?: { message?: string } } = await response.json();
        if (!response.ok || !json.success) throw new Error(json.error?.message ?? "Unable to load audit logs.");
        setReport(json.data);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Unable to load audit logs.");
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [request, token]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequest({ filters: { ...filters }, page: 1 });
  }

  return (
    <section className="super-admin-audit space-y-5">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Audit Logs</h2>
          <p className="text-xs text-slate-500 mt-1">Only recorded events are shown. Missing historical actors are marked Unknown; college, branch and admin IDs reflect current records when available. Filter activity by its exact event name, using underscores.</p>
        </div>
        <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <label className="text-xs font-bold text-slate-600">Student ID
            <input className={inputClass} value={filters.studentUid} onChange={event => setFilters({ ...filters, studentUid: event.target.value })} placeholder="Scholar Number" />
          </label>
          <label className="text-xs font-bold text-slate-600">College Admin ID
            <input className={inputClass} value={filters.adminId} onChange={event => setFilters({ ...filters, adminId: event.target.value })} placeholder="Admin ID" />
          </label>
          <label className="text-xs font-bold text-slate-600">College
            <select className={inputClass} value={filters.collegeId} onChange={event => setFilters({ ...filters, collegeId: event.target.value, branchId: "" })}>
              <option value="">All colleges</option>
              {colleges.map(college => <option key={college.id} value={college.id}>{college.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">Branch
            <select className={inputClass} value={filters.branchId} disabled={!filters.collegeId} onChange={event => setFilters({ ...filters, branchId: event.target.value })}>
              <option value="">All branches</option>
              {selectedCollege?.branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">From date (UTC)
            <input type="date" className={inputClass} value={filters.from} onChange={event => setFilters({ ...filters, from: event.target.value })} />
          </label>
          <label className="text-xs font-bold text-slate-600">To date (UTC)
            <input type="date" className={inputClass} value={filters.to} onChange={event => setFilters({ ...filters, to: event.target.value })} />
          </label>
          <label className="text-xs font-bold text-slate-600">Activity type
            <input className={inputClass} value={filters.action} onChange={event => setFilters({ ...filters, action: event.target.value })} placeholder="e.g. STUDENT_LOGIN" />
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={busy} className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold px-4 py-2.5 rounded-xl text-sm disabled:opacity-50">Search logs</button>
          </div>
        </form>
      </div>

      {busy && <p role="status" className="text-sm text-slate-600">Loading audit logs...</p>}
      {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
      {report && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="super-admin-table-scroll overflow-x-auto" role="region" aria-label="Audit log results" tabIndex={0}>
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr><th className="p-3">Date &amp; time (UTC)</th><th className="p-3">Activity</th><th className="p-3">Actor</th><th className="p-3">Student</th><th className="p-3">College / branch</th><th className="p-3">Details</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.records.map(record => (
                  <tr key={record.id}>
                    <td className="p-3 whitespace-nowrap">{new Date(record.createdAt).toISOString().replace("T", " ").slice(0, 19)}</td>
                    <td className="p-3">{record.action.replaceAll("_", " ")}<div className="text-slate-400">{record.entity}</div></td>
                    <td className="p-3">{record.actor ? `${record.actor.type === "STUDENT" ? "Student" : "Admin"}: ${record.actor.id}` : "Unknown"}</td>
                    <td className="p-3">{record.student ? <>{record.student.name && <div>{record.student.name}</div>}{record.student.studentUid}</> : "Unknown"}</td>
                    <td className="p-3">{record.collegeName ?? "Unknown"}<div>{record.branchName ?? "Unknown"}</div></td>
                    <td className="p-3"><AuditDetails details={record.details} /></td>
                  </tr>
                ))}
                {report.records.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-500">No recorded events match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 text-xs text-slate-600">
            <span>{report.pagination.totalItems} recorded events · Page {report.pagination.page} of {Math.max(1, report.pagination.totalPages)}</span>
            <div className="flex gap-2">
              <button type="button" disabled={busy || request.page <= 1} onClick={() => setRequest({ ...request, page: request.page - 1 })} className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40">Previous</button>
              <button type="button" disabled={busy || request.page >= report.pagination.totalPages} onClick={() => setRequest({ ...request, page: request.page + 1 })} className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function AuditDetails({ details }: { details: AuditReport["records"][number]["details"] }) {
  const amounts = [
    ["Amount", details.amount], ["Requested", details.requestedAmount], ["Approved", details.approvedAmount],
    ["Total fee", details.totalFee], ["Master fee", details.totalAmount],
    ["Previous course fee", details.previousCourseFee], ["Course fee", details.courseFee],
  ].filter((entry): entry is [string, string] => typeof entry[1] === "string");
  if (!amounts.length && !details.mode && !details.transactionNumber && !details.receiptNumber) return <>—</>;
  return (
    <div className="space-y-1">
      {amounts.map(([label, value]) => <div key={label}>{label}: ₹{Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</div>)}
      {details.mode && <div>Mode: {details.mode}</div>}
      {details.transactionNumber && <div>Transaction: <span className="uppercase">{details.transactionNumber}</span></div>}
      {details.receiptNumber && <div>Receipt: {details.receiptNumber}</div>}
    </div>
  );
}
