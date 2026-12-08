"use client";

import { useCallback, useEffect, useState } from "react";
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

const allRoles = ["SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER", "EMPLOYEE"];
const adminRoles = ["PROJECT_MANAGER", "EMPLOYEE"];

export default function RoleManagementPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [role, setRole] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);

  const load = useCallback(async (pageNumber: number) => {
    const [result, me] = await Promise.all([api(`/employees?limit=100&page=${pageNumber}`), api("/auth/me")]);
    setEmployees(result.employees || []);
    setPage(result.page || pageNumber);
    setPages(result.pages || 1);
    setTotal(result.total || 0);
    setRole(me.user.role);
    setDrafts(Object.fromEntries((result.employees || []).map((employee: Employee) => [employee._id, employee.role])));
  }, []);

  useEffect(() => {
    load(1).catch(problem => setError(problem instanceof Error ? problem.message : "Unable to load role management."));
  }, [load]);

  async function save(employee: Employee) {
    setError("");
    setNotice("");
    setSaving(employee._id);
    try {
      await api(`/employees/${employee._id}`, { method: "PATCH", body: JSON.stringify({ role: drafts[employee._id] }) });
      setNotice(`Role updated for ${employee.name}.`);
      await load(page);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to update the employee role.");
    } finally {
      setSaving("");
    }
  }

  const superAdmin = role === "SUPER_ADMIN";

  return <AppShell>
    <div className="mb-6">
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-blue-700">Access control</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Role management</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">System roles control global permissions. Creating a project never grants a system role; project creator and manager ownership stay separate.</p>
    </div>
    {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {notice && <div role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div>}
    <div className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {[
        ["SUPER_ADMIN", "Full system and role control"],
        ["ADMIN_HR", "Employee management and permitted roles"],
        ["PROJECT_MANAGER", "Assigned project and task management"],
        ["EMPLOYEE", "Create projects/tasks and collaborate"]
      ].map(([name, description]) => <article key={name} className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-bold text-slate-900">{name.replaceAll("_", " ")}</h2><p className="mt-1 text-sm leading-5 text-slate-600">{description}</p>
      </article>)}
    </div>
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[800px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600"><tr><th className="p-4">Employee</th><th>Department</th><th>Account status</th><th>System role</th><th className="pr-4">Action</th></tr></thead>
        <tbody>{employees.map(employee => {
          const canEdit = employee.accountStatus === "ACTIVE" && employee.active && (superAdmin || employee.role !== "SUPER_ADMIN");
          const options = superAdmin ? allRoles : adminRoles;
          const changed = drafts[employee._id] !== employee.role;
          return <tr key={employee._id} className="border-t border-slate-100">
            <td className="p-4 font-semibold text-slate-900">{employee.name}<div className="mt-0.5 text-xs font-normal text-slate-500">{employee.email} · {employee.employeeId}</div></td>
            <td className="text-slate-600">{employee.department?.name || "—"}</td>
            <td><span className={`rounded-full px-2 py-1 text-xs font-semibold ${employee.accountStatus === "ACTIVE" ? "bg-green-50 text-green-800" : "bg-slate-100 text-slate-600"}`}>{employee.accountStatus.replaceAll("_", " ")}</span></td>
            <td><select disabled={!canEdit} value={drafts[employee._id] || employee.role} onChange={event => setDrafts(current => ({ ...current, [employee._id]: event.target.value }))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-950 disabled:bg-slate-100 disabled:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
              {!options.includes(employee.role) && <option value={employee.role} className="bg-white text-slate-950">{employee.role.replaceAll("_", " ")}</option>}
              {options.map(value => <option key={value} value={value} className="bg-white text-slate-950">{value.replaceAll("_", " ")}</option>)}
            </select></td>
            <td className="pr-4"><button disabled={!canEdit || !changed || saving === employee._id} onClick={() => save(employee)} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">{saving === employee._id ? "Saving…" : "Save role"}</button></td>
          </tr>;
        })}</tbody>
      </table>
      {!employees.length && <p className="p-10 text-center text-sm text-slate-500">No employee records found.</p>}
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
      <span>{total ? `Showing ${(page - 1) * 100 + 1}–${Math.min(page * 100, total)} of ${total} employees` : "No employees"}</span>
      <div className="flex gap-2"><button disabled={page <= 1} onClick={() => load(page - 1).catch(problem => setError(problem instanceof Error ? problem.message : "Unable to load employees."))} className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 disabled:opacity-40">Previous</button><span className="px-2 py-1.5">Page {page} of {pages}</span><button disabled={page >= pages} onClick={() => load(page + 1).catch(problem => setError(problem instanceof Error ? problem.message : "Unable to load employees."))} className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 disabled:opacity-40">Next</button></div>
    </div>
    <p className="mt-4 text-xs leading-5 text-slate-500">{superAdmin ? "Super Admin can assign all roles, including administrative roles." : "Admin/HR can assign Employee or Project Manager. Super Admin roles cannot be changed here."} All role changes are validated and audited by the backend.</p>
  </AppShell>;
}
