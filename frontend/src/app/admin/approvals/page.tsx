"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, CalendarClock, CheckCircle2, ClipboardCheck } from "lucide-react";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";

type Option = { _id: string; name: string; employeeId?: string };
type PendingEmployee = {
  _id: string;
  name: string;
  email: string;
  phoneNumber?: string;
  accountStatus: string;
  createdAt: string;
};
type Assignment = { department: string; designation: string; reportingManager: string };

function registrationDate(value: string) {
  return `${new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata"
  }).format(new Date(value))} IST`;
}

export default function EmployeeApprovalsPage() {
  const [employees, setEmployees] = useState<PendingEmployee[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);
  const [managers, setManagers] = useState<Option[]>([]);
  const [assignments, setAssignments] = useState<Record<string, Assignment>>({});
  const [identityVerified, setIdentityVerified] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [approvals, departmentResult, employeeResult] = await Promise.all([
        api("/admin/employee-approvals"), api("/departments"), api("/employees?limit=100")
      ]);
      setEmployees(approvals.employees || []);
      setDepartments(departmentResult.departments || []);
      setManagers((employeeResult.employees || []).filter((employee: Option & { active: boolean; accountStatus: string }) => employee.active && employee.accountStatus === "ACTIVE"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load().catch(reason => setError(reason instanceof Error ? reason.message : "Could not load employee approvals."));
  }, []);

  function update(id: string, field: keyof Assignment, value: string) {
    setAssignments(current => {
      const previous = current[id] || { department: "", designation: "", reportingManager: "" };
      return { ...current, [id]: { ...previous, [field]: value } };
    });
  }

  async function approve(employee: PendingEmployee) {
    if (!identityVerified[employee._id]) return;
    setBusy(employee._id);
    setError("");
    setMessage("");
    try {
      await api(`/admin/employee-approvals/${employee._id}/approve`, {
        method: "POST",
        body: JSON.stringify({ ...(assignments[employee._id] || {}), identityVerified: true })
      });
      setMessage(`${employee.name} approved as an Employee. They can now sign in.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not approve employee.");
    } finally {
      setBusy("");
    }
  }

  async function reject(employee: PendingEmployee) {
    const reason = window.prompt(`Reason for rejecting ${employee.name}'s registration:`);
    if (!reason?.trim()) return;
    setBusy(employee._id);
    setError("");
    setMessage("");
    try {
      await api(`/admin/employee-approvals/${employee._id}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
      setMessage(`${employee.name}'s registration was rejected.`);
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not reject employee.");
    } finally {
      setBusy("");
    }
  }

  return <AppShell>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-700">People operations</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Pending approvals</h1>
        <p className="mt-2 text-sm text-slate-600">Review registrations and assign employee details before granting access.</p>
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-amber-100 text-amber-800"><ClipboardCheck size={20} /></span>
        <div><p className="text-2xl font-bold leading-none text-amber-950">{employees.length}</p><p className="mt-1 text-xs font-medium text-amber-900">Awaiting review</p></div>
      </div>
    </div>
    <div className="mb-6 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-950">
      <AlertCircle size={20} className="mt-0.5 shrink-0 text-blue-700" />
      <p><span className="font-semibold">Identity check required.</span> Company email ownership is not verified here. Independently verify each applicant’s identity outside the application before approving.</p>
    </div>
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{error}</p>}
    {message && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm font-medium text-green-800">{message}</p>}
    {loading && <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">Loading pending registrations…</div>}
    {!loading && <div className="space-y-5">{employees.map(employee => {
      const assignment = assignments[employee._id] || { department: "", designation: "", reportingManager: "" };
      return <article key={employee._id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-blue-100 text-lg font-bold text-blue-800">
              {employee.name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-slate-950">{employee.name}</h2>
              <a href={`mailto:${employee.email}`} className="mt-0.5 block truncate text-sm font-medium text-blue-700 hover:underline">{employee.email}</a>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
            <CalendarClock size={16} className="text-slate-500" />
            <span>Registered <span className="text-slate-900">{registrationDate(employee.createdAt)}</span></span>
          </div>
        </div>
        <dl className="grid gap-3 py-5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg bg-slate-50 px-4 py-3"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Phone</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{employee.phoneNumber || "Not provided"}</dd></div>
          <div className="rounded-lg bg-slate-50 px-4 py-3"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Account status</dt><dd className="mt-1 text-sm font-semibold text-amber-800">{employee.accountStatus.replaceAll("_", " ")}</dd></div>
          <div className="rounded-lg bg-slate-50 px-4 py-3"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Role on approval</dt><dd className="mt-1 text-sm font-semibold text-slate-900">Employee</dd></div>
          <div className="rounded-lg bg-slate-50 px-4 py-3"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Registration date</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{registrationDate(employee.createdAt)}</dd></div>
        </dl>
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="mb-4"><h3 className="text-sm font-bold text-slate-900">Employee assignment</h3><p className="mt-1 text-xs text-slate-600">Optional details can be changed later from employee management.</p></div>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="text-sm font-semibold text-slate-800">Department<select className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" value={assignment.department} onChange={event => update(employee._id, "department", event.target.value)}><option value="">Unassigned</option>{departments.map(department => <option key={department._id} value={department._id}>{department.name}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-800">Designation<input className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" value={assignment.designation} onChange={event => update(employee._id, "designation", event.target.value)} placeholder="e.g. Software Engineer" /></label>
            <label className="text-sm font-semibold text-slate-800">Reporting manager<select className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" value={assignment.reportingManager} onChange={event => update(employee._id, "reportingManager", event.target.value)}><option value="">Unassigned</option>{managers.map(manager => <option key={manager._id} value={manager._id}>{manager.name} · {manager.employeeId}</option>)}</select></label>
          </div>
        </div>
        <label className={`mt-4 flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm leading-6 transition ${identityVerified[employee._id] ? "border-green-300 bg-green-50 text-green-950" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
          <input type="checkbox" checked={Boolean(identityVerified[employee._id])} onChange={event => setIdentityVerified(current => ({ ...current, [employee._id]: event.target.checked }))} className="mt-1 h-4 w-4 shrink-0 accent-green-700" />
          <span><span className="block font-semibold">{identityVerified[employee._id] ? "Identity verification confirmed" : "Confirm applicant identity"}</span><span className="block text-xs opacity-80">I independently verified this applicant’s identity. This confirmation is recorded with my administrator account.</span></span>
        </label>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="text-xs text-slate-500">Approval grants the Employee role and enables account sign-in.</p>
          <div className="flex w-full gap-3 sm:w-auto">
            <button disabled={busy === employee._id} onClick={() => reject(employee)} className="flex-1 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50 sm:flex-none">Reject</button>
            <button disabled={busy === employee._id || !identityVerified[employee._id]} onClick={() => approve(employee)} className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-40 sm:flex-none">{busy === employee._id ? "Saving…" : <><CheckCircle2 size={17} /> Approve employee</>}</button>
          </div>
        </div>
      </article>;
    })}</div>}
    {!loading && employees.length === 0 && !error && <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-green-50 text-green-700"><CheckCircle2 size={26} /></span>
      <h2 className="mt-4 text-lg font-bold text-slate-900">You’re all caught up</h2>
      <p className="mt-1 text-sm text-slate-600">There are no employee registrations waiting for review.</p>
      <Link href="/admin/employees" className="mt-4 inline-flex text-sm font-semibold text-blue-700 hover:underline">Go to employee management</Link>
    </div>}
  </AppShell>;
}
