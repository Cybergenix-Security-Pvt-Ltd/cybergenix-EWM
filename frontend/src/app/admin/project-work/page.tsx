"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";

type Person = { _id: string; name: string; employeeId?: string };
type Project = { _id: string; name: string; status: string; priority: string; creator?: Person; manager?: Person; managerAssignmentStatus?: string };
type Task = { _id: string; title: string; status: string; priority: string; deadline?: string; project?: Project; assignees?: Person[] };

function displayDate(value?: string) {
  return value ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST" : "—";
}

export default function ProjectWorkAdminPage() {
  const [data, setData] = useState<any>({});
  const [employees, setEmployees] = useState<Person[]>([]);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [departments, setDepartments] = useState<Array<{ _id: string; name: string }>>([]);
  const [filters, setFilters] = useState({ creator: "", manager: "", department: "", employee: "", project: "", priority: "", projectStatus: "", taskStatus: "" });
  const [error, setError] = useState("");

  const load = useCallback(async (values: typeof filters) => {
    const params = new URLSearchParams(Object.entries(values).filter(([, value]) => Boolean(value)));
    const [result, options, departmentResult, projectResult] = await Promise.all([
      api(`/admin/project-work${params.size ? `?${params}` : ""}`),
      api("/project-options"),
      api("/departments"),
      api("/projects")
    ]);
    setData(result);
    setEmployees(options.employees || []);
    setDepartments(departmentResult.departments || []);
    setAllProjects(projectResult.projects || []);
  }, []);

  useEffect(() => {
    load({ creator: "", manager: "", department: "", employee: "", project: "", priority: "", projectStatus: "", taskStatus: "" })
      .catch(problem => setError(problem instanceof Error ? problem.message : "Unable to load project oversight."));
  }, [load]);

  async function applyFilters(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await load(filters);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to apply filters.");
    }
  }

  function setFilter(key: keyof typeof filters, value: string) {
    setFilters(current => ({ ...current, [key]: value }));
  }

  return <AppShell>
    <div className="mb-6">
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-blue-700">Administration</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Project & task oversight</h1>
      <p className="mt-2 text-sm text-slate-600">Company-wide work, assignments, employee workload, and recorded activity.</p>
    </div>
    {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ["All projects", data.allProjects ?? 0],
        ["All tasks", data.allTasks ?? 0],
        ["Employee-created projects", data.projectsCreatedByEmployees ?? 0],
        ["Pending manager assignments", data.pendingManagerAssignments ?? 0]
      ].map(([label, count]) => <article key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm font-medium text-slate-600">{label}</p><p className="mt-2 text-2xl font-bold text-slate-950">{count}</p>
      </article>)}
    </div>

    <form onSubmit={applyFilters} className="mb-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7">
      <label className="text-xs font-semibold text-slate-700">Creator<select value={filters.creator} onChange={event => setFilter("creator", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"><option value="" className="bg-white text-slate-950">All creators</option>{employees.map(person => <option key={person._id} value={person._id} className="bg-white text-slate-950">{person.name}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-700">Project manager<select value={filters.manager} onChange={event => setFilter("manager", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"><option value="" className="bg-white text-slate-950">All managers</option>{employees.map(person => <option key={person._id} value={person._id} className="bg-white text-slate-950">{person.name}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-700">Department<select value={filters.department} onChange={event => setFilter("department", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"><option value="" className="bg-white text-slate-950">All departments</option>{departments.map(department => <option key={department._id} value={department._id} className="bg-white text-slate-950">{department.name}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-700">Task employee<select value={filters.employee} onChange={event => setFilter("employee", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"><option value="" className="bg-white text-slate-950">All employees</option>{employees.map(person => <option key={person._id} value={person._id} className="bg-white text-slate-950">{person.name}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-700">Project<select value={filters.project} onChange={event => setFilter("project", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"><option value="" className="bg-white text-slate-950">All projects</option>{allProjects.map(project => <option key={project._id} value={project._id} className="bg-white text-slate-950">{project.name}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-700">Priority<select value={filters.priority} onChange={event => setFilter("priority", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"><option value="" className="bg-white text-slate-950">All priorities</option>{["LOW", "MEDIUM", "HIGH", "CRITICAL"].map(value => <option key={value} className="bg-white text-slate-950">{value}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-700">Project status<select value={filters.projectStatus} onChange={event => setFilter("projectStatus", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"><option value="" className="bg-white text-slate-950">All project statuses</option>{["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED"].map(value => <option key={value} className="bg-white text-slate-950">{value}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-700">Task status<select value={filters.taskStatus} onChange={event => setFilter("taskStatus", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"><option value="" className="bg-white text-slate-950">All task statuses</option>{["PENDING", "IN_PROGRESS", "BLOCKED", "COMPLETED"].map(value => <option key={value} className="bg-white text-slate-950">{value}</option>)}</select></label>
      <div className="sm:col-span-2 lg:col-span-3 xl:col-span-7"><button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Apply filters</button><button type="button" onClick={() => { const clean = { creator: "", manager: "", department: "", employee: "", project: "", priority: "", projectStatus: "", taskStatus: "" }; setFilters(clean); load(clean).catch(problem => setError(problem instanceof Error ? problem.message : "Unable to load work data.")); }} className="ml-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Clear</button></div>
    </form>

    <section className="mb-6">
      <h2 className="mb-3 text-lg font-bold text-slate-950">Projects</h2>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-3">Project</th><th>Creator</th><th>Manager</th><th>Status</th><th>Priority</th><th>Manager assignment</th></tr></thead>
          <tbody>{(data.projects || []).map((project: Project) => <tr key={project._id} className="border-t border-slate-100"><td className="p-3 font-semibold text-slate-900">{project.name}</td><td>{project.creator?.name || "Legacy project"}</td><td>{project.manager?.name || "—"}</td><td>{project.status}</td><td>{project.priority}</td><td>{project.managerAssignmentStatus || (project.manager ? "ASSIGNED" : "PENDING")}</td></tr>)}</tbody>
        </table>
        {!data.projects?.length && <p className="p-8 text-center text-sm text-slate-500">No projects match these filters.</p>}
      </div>
    </section>

    <section className="mb-6">
      <h2 className="mb-3 text-lg font-bold text-slate-950">Tasks</h2>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-3">Task</th><th>Project</th><th>Assignees</th><th>Status</th><th>Priority</th><th>Deadline</th></tr></thead>
          <tbody>{(data.tasks || []).map((task: Task) => <tr key={task._id} className="border-t border-slate-100"><td className="p-3 font-semibold text-slate-900">{task.title}</td><td>{task.project?.name || "—"}</td><td>{task.assignees?.map(person => person.name).join(", ") || "—"}</td><td>{task.status}</td><td>{task.priority}</td><td>{task.deadline ? new Date(task.deadline).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}</td></tr>)}</tbody>
        </table>
        {!data.tasks?.length && <p className="p-8 text-center text-sm text-slate-500">No tasks match these filters.</p>}
      </div>
    </section>

    <div className="grid gap-6 xl:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-950">Employee workload</h2>
        <div className="mt-3 divide-y divide-slate-100">{(data.workload || []).map((item: any) => <div key={item._id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="text-slate-700">{item._id?.name || "Employee"} · {item._id?.employeeId}</span><span className="text-xs text-slate-500">{item.assignedTasks} open · {item.overdueTasks} overdue</span></div>)}</div>
        {!data.workload?.length && <p className="mt-3 text-sm text-slate-500">No active assigned tasks.</p>}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-950">Recent project activity</h2>
        <div className="mt-3 max-h-72 space-y-3 overflow-y-auto">{(data.projectActivity || []).map((item: any) => <div key={item._id} className="border-l-2 border-blue-200 pl-3"><p className="text-sm text-slate-700"><span className="font-semibold">{item.actor?.name || "Employee"}</span> · <span className="font-medium">{item.project?.name || "Project"}</span> · {item.description}</p><time className="text-xs text-slate-500">{displayDate(item.createdAt)}</time></div>)}</div>
        {!data.projectActivity?.length && <p className="mt-3 text-sm text-slate-500">No project activity has been recorded.</p>}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-2">
        <h2 className="font-bold text-slate-950">Recent task activity</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">{(data.taskActivity || []).map((item: any) => <div key={item._id} className="rounded-lg bg-slate-50 p-3"><p className="text-sm font-semibold text-slate-800">{item.actor?.name || "Employee"} · {item.taskTitle} · {item.action.replaceAll("_", " ")}</p><time className="mt-1 block text-xs text-slate-500">{displayDate(item.createdAt)}</time></div>)}</div>
        {!data.taskActivity?.length && <p className="mt-3 text-sm text-slate-500">No task activity has been recorded.</p>}
      </section>
    </div>
  </AppShell>;
}
