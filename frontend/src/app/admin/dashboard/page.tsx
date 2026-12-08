"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, CalendarCheck, ClipboardCheck, FileText, ListTodo, UsersRound } from "lucide-react";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";

const stats = [
  { label: "Employees", key: "employees", Icon: UsersRound, style: "bg-blue-50 text-blue-700" },
  { label: "Present today", key: "present", Icon: CalendarCheck, style: "bg-green-50 text-green-700" },
  { label: "Reports submitted", key: "reports", Icon: FileText, style: "bg-indigo-50 text-indigo-700" },
  { label: "Missing reports", key: "missing", Icon: ClipboardCheck, style: "bg-orange-50 text-orange-700" },
  { label: "Active projects", key: "activeProjects", Icon: BriefcaseBusiness, style: "bg-cyan-50 text-cyan-700" },
  { label: "Overdue tasks", key: "overdue", Icon: ListTodo, style: "bg-red-50 text-red-700" }
];

export default function AdminDashboard() {
  const [data, setData] = useState<any>({});
  const [workLocation, setWorkLocation] = useState("WORK_FROM_HOME");
  const [locationSaved, setLocationSaved] = useState("");

  useEffect(() => {
    api("/admin/dashboard").then(setData).catch(() => {});
    api("/admin/settings/work-location").then(result => setWorkLocation(result.workLocation)).catch(() => {});
  }, []);

  async function saveLocation() {
    try {
      const result = await api("/admin/settings/work-location", { method: "PUT", body: JSON.stringify({ workLocation }) });
      setLocationSaved(`Default work location set to ${result.workLocation.replaceAll("_", " ")}.`);
    } catch (reason) {
      setLocationSaved(reason instanceof Error ? reason.message : "Unable to update location.");
    }
  }

  return <AppShell>
    <div className="mb-7">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-700">Overview</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Administration</h1>
      <p className="mt-2 text-sm text-slate-600">Company-wide operational overview and workforce activity.</p>
    </div>

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Link href="/admin/approvals" className="group relative overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md sm:col-span-2 xl:col-span-1">
        <div className="flex items-start justify-between">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-amber-100 text-amber-800"><ClipboardCheck size={21} /></span>
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-900">Review queue</span>
        </div>
        <div className="mt-5 flex items-end justify-between gap-3">
          <div><p className="text-3xl font-bold leading-none text-slate-950">{data.pendingApprovals ?? 0}</p><p className="mt-2 text-sm font-semibold text-slate-700">Pending approvals</p></div>
          <ArrowRight size={19} className="mb-1 text-amber-800 transition-transform group-hover:translate-x-1" />
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-600">Review registrations and verify applicant identity.</p>
      </Link>

      {stats.map(({ label, key, Icon, style }) => <div key={key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <span className={`grid h-11 w-11 place-items-center rounded-xl ${style}`}><Icon size={20} /></span>
        <div className="mt-5 text-2xl font-bold text-slate-950">{data[key] ?? 0}</div>
        <div className="mt-1 text-sm font-medium text-slate-600">{label}</div>
      </div>)}
      <Link href="/admin/project-work" className="rounded-2xl border border-blue-200 bg-blue-50 p-5 shadow-sm transition hover:border-blue-300 hover:bg-blue-100">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-blue-700"><BriefcaseBusiness size={20} /></span>
        <div className="mt-5 text-sm font-semibold text-slate-900">Projects & tasks</div>
        <div className="mt-1 text-xs text-slate-600">{data.projectsCreatedByEmployees ?? 0} employee-created · {data.pendingManagerAssignments ?? 0} awaiting manager</div>
        <div className="mt-3 text-xs font-bold text-blue-800">Open oversight dashboard →</div>
      </Link>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-violet-50 text-violet-700"><ListTodo size={20} /></span>
        <div className="mt-5 text-2xl font-bold text-slate-950">{data.pendingLeaves ?? 0}</div>
        <div className="mt-1 text-sm font-medium text-slate-600">Pending leaves</div>
      </div>
    </div>

    <section className="mt-7 max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><CalendarCheck size={19} /></span>
        <div><h2 className="font-bold text-slate-950">Work location policy</h2><p className="mt-1 text-sm leading-6 text-slate-600">Choose the configurable default for new attendance check-ins. GPS and office verification are not used.</p></div>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <select aria-label="Default work location" className="min-w-52 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" value={workLocation} onChange={event => setWorkLocation(event.target.value)}>
          <option value="WORK_FROM_HOME">Work From Home</option><option value="HYBRID">Hybrid</option><option value="OFFICE">Office</option>
        </select>
        <button onClick={saveLocation} className="rounded-lg bg-[#316fea] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700">Save default</button>
      </div>
      {locationSaved && <p role="status" className="mt-3 text-sm text-slate-700">{locationSaved}</p>}
    </section>
  </AppShell>;
}
