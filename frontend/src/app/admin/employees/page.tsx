"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";

type Employee = {
  _id: string;
  name: string;
  email: string;
  employeeId: string;
  role: string;
  accountStatus: string;
  active: boolean;
  department?: { name: string };
};

export default function AdminEmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [role, setRole] = useState("");
  const [resetEmployee, setResetEmployee] = useState<Employee | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const [result, me] = await Promise.all([api("/employees?limit=100"), api("/auth/me")]);
    setEmployees(result.employees || []);
    setRole(me.user.role);
  }

  useEffect(() => {
    load().catch(reason => setError(reason instanceof Error ? reason.message : "Could not load employee records."));
  }, []);

  async function adminAction(employee: Employee, action: "force-password-change" | "suspend" | "reactivate") {
    const prompt = action === "force-password-change" ? "Require this employee to change their password at next sign-in and revoke active sessions?"
      : action === "suspend" ? "Suspend this account and revoke active sessions?"
      : "Reactivate this account?";
    if (!window.confirm(prompt)) return;
    const reason = action === "suspend" ? window.prompt("Enter a reason for suspension:") : null;
    if (action === "suspend" && !reason?.trim()) return;
    setError("");
    setNotice("");
    const route = action === "suspend" || action === "reactivate"
      ? `/admin/employees/${employee._id}/${action}`
      : `/employees/${employee._id}/${action}`;
    try {
      const result = await api(route, { method: "POST", ...(reason ? { body: JSON.stringify({ reason }) } : {}) });
      setNotice(result.message || "Account updated.");
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to update the employee account.");
    }
  }

  async function resetPassword(event: FormEvent) {
    event.preventDefault();
    if (!resetEmployee) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const result = await api(`/employees/${resetEmployee._id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword, confirmPassword })
      });
      setNotice(`${result.message} Share the temporary password with the employee using an approved secure channel.`);
      setResetEmployee(null);
      setNewPassword("");
      setConfirmPassword("");
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to reset the password.");
    } finally {
      setSaving(false);
    }
  }

  return <AppShell>
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Employees</h1>
        <p className="mt-1 text-sm text-slate-600">View employee accounts and manage access. New employees register themselves.</p>
      </div>
      {role === "SUPER_ADMIN" && <Link href="/admin/approvals" className="rounded-lg bg-[#316fea] px-4 py-2.5 text-sm font-semibold text-white">Review pending registrations</Link>}
    </div>
    {error && <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {notice && <div role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</div>}

    {role !== "SUPER_ADMIN" && <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Employee self-registrations are reviewed by Super Admin. No passwords are created from this page.</div>}
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[900px] text-left text-sm">
        <thead className="bg-slate-50 text-slate-600"><tr><th className="p-4">Employee</th><th>ID</th><th>Role</th><th>Department</th><th>Status</th><th>Account security</th></tr></thead>
        <tbody>{employees.map(employee => <tr key={employee._id} className="border-t border-slate-100">
          <td className="p-4 font-semibold text-slate-900">{employee.name}<div className="text-xs font-normal text-slate-500">{employee.email}</div></td>
          <td>{employee.employeeId}</td><td>{employee.role.replaceAll("_", " ")}</td><td>{employee.department?.name || "—"}</td>
          <td><span className={`rounded-full px-2 py-1 text-xs ${employee.accountStatus === "ACTIVE" && employee.active ? "bg-green-100 text-green-700" : employee.accountStatus === "PENDING_APPROVAL" ? "bg-amber-100 text-amber-900" : "bg-red-100 text-red-700"}`}>{employee.accountStatus.replaceAll("_", " ")}</span></td>
          <td>{role === "SUPER_ADMIN" ? <div className="flex flex-wrap gap-2">
            {employee.accountStatus === "ACTIVE" && <><button onClick={() => setResetEmployee(employee)} className="rounded-md border px-2.5 py-1.5 text-xs hover:border-[#316fea]">Set temporary password</button><button onClick={() => adminAction(employee, "force-password-change")} className="rounded-md border px-2.5 py-1.5 text-xs hover:border-[#316fea]">Force change</button></>}
            {(employee.accountStatus === "SUSPENDED" || employee.accountStatus === "DEACTIVATED") ? <button onClick={() => adminAction(employee, "reactivate")} className="rounded-md border border-green-300 px-2.5 py-1.5 text-xs text-green-800">Reactivate</button> : employee.role !== "SUPER_ADMIN" && employee.accountStatus === "ACTIVE" ? <button onClick={() => adminAction(employee, "suspend")} className="rounded-md border border-red-300 px-2.5 py-1.5 text-xs text-red-800">Suspend</button> : null}
          </div> : <span className="text-xs text-slate-500">Super Admin only</span>}</td>
        </tr>)}</tbody>
      </table>
      {employees.length === 0 && <div className="p-10 text-center text-slate-500">No employees found.</div>}
    </div>

    {resetEmployee && <div role="presentation" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
      <form onSubmit={resetPassword} className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-slate-900">Set a temporary password</h2>
        <p className="mt-2 text-sm text-slate-600">For {resetEmployee.name}. The employee must change it at next sign-in. Provide it only through a secure channel.</p>
        <label className="mt-4 block text-sm font-semibold text-slate-800">Temporary password<input required type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 p-3" /></label>
        <label className="mt-4 block text-sm font-semibold text-slate-800">Confirm temporary password<input required type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 p-3" /></label>
        <p className="mt-2 text-xs text-slate-500">At least 12 characters with uppercase and lowercase letters, a number, and a symbol.</p>
        <div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setResetEmployee(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button><button disabled={saving} className="rounded-lg bg-[#316fea] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Set password"}</button></div>
      </form>
    </div>}
  </AppShell>;
}
