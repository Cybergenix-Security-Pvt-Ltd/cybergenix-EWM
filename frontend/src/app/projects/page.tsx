"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowRight, BriefcaseBusiness, CalendarDays, Plus, Search, UsersRound } from "lucide-react";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";

type Person = { _id: string; name: string; email?: string; employeeId?: string; role?: string };
type Project = {
  _id: string;
  name: string;
  description?: string;
  creator?: Person | string;
  manager?: Person | string;
  managerAssignmentStatus?: "PENDING" | "ASSIGNED";
  members: Array<Person | string>;
  status: string;
  priority: string;
  progress: number;
  startDate?: string;
  deadline?: string;
};

function personId(person?: Person | string | null) {
  return typeof person === "string" ? person : person?._id || "";
}

function personName(person?: Person | string | null) {
  return typeof person === "string" ? "Employee" : person?.name || "Unassigned";
}

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [discoverable, setDiscoverable] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Person[]>([]);
  const [managerCandidates, setManagerCandidates] = useState<Person[]>([]);
  const [canAssignManager, setCanAssignManager] = useState(false);
  const [user, setUser] = useState<{ id: string; role: string } | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [manager, setManager] = useState("");
  const [managerSearch, setManagerSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [priority, setPriority] = useState("MEDIUM");
  const [startDate, setStartDate] = useState("");
  const [deadline, setDeadline] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [activityProject, setActivityProject] = useState("");
  const [activity, setActivity] = useState<any[]>([]);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPriority, setEditPriority] = useState("MEDIUM");
  const [editDeadline, setEditDeadline] = useState("");
  const [editManager, setEditManager] = useState("");
  const [editMembers, setEditMembers] = useState<string[]>([]);

  async function load() {
    const [projectData, options, me, discovery] = await Promise.all([
      api("/projects"), api("/project-options"), api("/auth/me"), api("/projects/discover")
    ]);
    setProjects(projectData.projects || []);
    setEmployees(options.employees || []);
    setManagerCandidates(options.managerCandidates || []);
    setCanAssignManager(Boolean(options.canAssignManager));
    setUser({ id: me.user._id || me.user.id, role: me.user.role });
    setDiscoverable(discovery.projects || []);
  }

  useEffect(() => {
    load().catch(problem => setError(problem instanceof Error ? problem.message : "Unable to load projects."));
  }, []);

  const filteredManagers = useMemo(() => managerCandidates.filter(person =>
    `${person.name} ${person.email || ""} ${person.employeeId || ""}`.toLowerCase().includes(managerSearch.toLowerCase())
  ), [managerCandidates, managerSearch]);
  const filteredEmployees = useMemo(() => employees.filter(person =>
    `${person.name} ${person.email || ""} ${person.employeeId || ""}`.toLowerCase().includes(memberSearch.toLowerCase())
  ), [employees, memberSearch]);

  function toggleMember(id: string) {
    setMembers(current => current.includes(id) ? current.filter(member => member !== id) : [...current, id]);
  }

  async function createProject(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await api("/projects", {
        method: "POST",
        body: JSON.stringify({ name, description, manager: manager || undefined, members, priority, startDate: startDate || undefined, deadline: deadline || undefined })
      });
      setName("");
      setDescription("");
      setManager("");
      setManagerSearch("");
      setMembers([]);
      setStartDate("");
      setDeadline("");
      setNotice("Project created. The creator remains the project owner; system roles are unchanged.");
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to create project.");
    } finally {
      setBusy(false);
    }
  }

  async function joinProject(projectId: string) {
    setError("");
    try {
      await api(`/projects/${projectId}/join`, { method: "POST" });
      setNotice("You joined the project.");
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to join this project.");
    }
  }

  async function updateProject(project: Project, changes: Record<string, unknown>) {
    setError("");
    try {
      await api(`/projects/${project._id}`, { method: "PATCH", body: JSON.stringify(changes) });
      setNotice("Project updated.");
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to update project.");
    }
  }

  function beginEdit(project: Project) {
    setEditingProject(project);
    setEditName(project.name);
    setEditDescription(project.description || "");
    setEditPriority(project.priority || "MEDIUM");
    setEditDeadline(project.deadline ? project.deadline.slice(0, 10) : "");
    setEditManager(personId(project.manager));
    setEditMembers(project.members.map(personId));
  }

  async function saveProjectDetails(event: FormEvent) {
    event.preventDefault();
    if (!editingProject) return;
    await updateProject(editingProject, {
      name: editName,
      description: editDescription,
      priority: editPriority,
      deadline: editDeadline || null,
      members: editMembers,
      ...(isAdmin ? { manager: editManager || null } : {})
    });
    setEditingProject(null);
  }

  async function showActivity(projectId: string) {
    if (activityProject === projectId) {
      setActivityProject("");
      return;
    }
    setError("");
    try {
      const result = await api(`/projects/${projectId}/activity`);
      setActivity(result.activity || []);
      setActivityProject(projectId);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to load project activity.");
    }
  }

  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN_HR";

  return <AppShell>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-blue-700">Collaboration</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Projects</h1>
        <p className="mt-2 text-sm text-slate-600">Create a project, build its team, and track delivery together.</p>
      </div>
      <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-900">
        <BriefcaseBusiness className="mr-2 inline" size={17} />{projects.length} accessible project{projects.length === 1 ? "" : "s"}
      </div>
    </div>
    {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {notice && <div role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div>}

    <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><Plus size={20} /></span>
        <div><h2 className="text-lg font-bold text-slate-950">Create a project</h2><p className="mt-1 text-sm text-slate-600">You will be recorded as its creator, not promoted to a system role.</p></div>
      </div>
      <form onSubmit={createProject} className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-semibold text-slate-800">Project name
          <input required minLength={2} maxLength={160} value={name} onChange={event => setName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" placeholder="e.g. Employee portal modernization" />
        </label>
        <label className="text-sm font-semibold text-slate-800">Priority
          <select value={priority} onChange={event => setPriority(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
            {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map(value => <option key={value} value={value} className="bg-white text-slate-950">{value}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-800 md:col-span-2">Description
          <textarea maxLength={4000} rows={3} value={description} onChange={event => setDescription(event.target.value)} className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" placeholder="What are we delivering?" />
        </label>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label className="text-sm font-semibold text-slate-800">Project manager</label>
          {canAssignManager ? <>
            <div className="relative mt-1.5"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input value={managerSearch} onChange={event => setManagerSearch(event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" placeholder="Search eligible managers" /></div>
            <select value={manager} onChange={event => setManager(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
              <option value="" className="bg-white text-slate-950">Leave unassigned</option>
              {filteredManagers.map(person => <option key={person._id} value={person._id} className="bg-white text-slate-950">{person.name} · {person.role?.replaceAll("_", " ")}</option>)}
            </select>
          </> : <p className="mt-1.5 text-sm leading-6 text-slate-600">An administrator will assign an eligible Project Manager after creation.</p>}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label className="text-sm font-semibold text-slate-800">Project team</label>
          <div className="relative mt-1.5"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input value={memberSearch} onChange={event => setMemberSearch(event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" placeholder="Search active employees" /></div>
          <div className="mt-2 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
            {filteredEmployees.filter(person => person._id !== user?.id).map(person => <label key={person._id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-800 hover:bg-blue-50">
              <input type="checkbox" checked={members.includes(person._id)} onChange={() => toggleMember(person._id)} className="accent-blue-600" />
              <span>{person.name}</span><span className="ml-auto text-xs text-slate-500">{person.employeeId}</span>
            </label>)}
            {filteredEmployees.length <= 1 && <p className="p-2 text-sm text-slate-500">No other active employees found.</p>}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">{members.length} additional team member{members.length === 1 ? "" : "s"} selected</p>
        </div>

        <label className="text-sm font-semibold text-slate-800">Start date<input type="date" value={startDate} onChange={event => setStartDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" /></label>
        <label className="text-sm font-semibold text-slate-800">Deadline<input type="date" value={deadline} onChange={event => setDeadline(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" /></label>
        <div className="md:col-span-2"><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-[#316fea] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50">{busy ? "Creating…" : "Create project"}<ArrowRight size={16} /></button></div>
      </form>
    </section>

    {discoverable.length > 0 && <section className="mb-7">
      <h2 className="mb-3 text-lg font-bold text-slate-950">Discover projects</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{discoverable.map(project => <article key={project._id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div><h3 className="font-semibold text-slate-900">{project.name}</h3><p className="mt-1 text-xs text-slate-500">Created by {personName(project.creator)}</p></div>
        <button onClick={() => joinProject(project._id)} className="shrink-0 rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">Join</button>
      </article>)}</div>
    </section>}

    <section>
      <h2 className="mb-3 text-lg font-bold text-slate-950">Your projects</h2>
      {projects.length === 0 ? <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">No projects yet. Create one or join a project above.</div> :
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{projects.map(project => {
          const canManage = Boolean(user && (isAdmin || personId(project.creator) === user.id || personId(project.manager) === user.id));
          const isMember = Boolean(user && (personId(project.creator) === user.id || personId(project.manager) === user.id || project.members.some(member => personId(member) === user.id)));
          const managerPending = (project.managerAssignmentStatus || (project.manager ? "ASSIGNED" : "PENDING")) === "PENDING";
          return <article key={project._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div><h3 className="text-base font-bold text-slate-950">{project.name}</h3><p className="mt-1 text-xs text-slate-500">Created by {personName(project.creator)}</p></div>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">{project.status.replaceAll("_", " ")}</span>
            </div>
            <p className="mt-3 min-h-10 text-sm leading-5 text-slate-600">{project.description || "No description provided."}</p>
            <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1"><UsersRound size={14} />{project.members?.length || 0} members</span>
              <span className="inline-flex items-center gap-1"><CalendarDays size={14} />{project.deadline ? new Date(project.deadline).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "No deadline"}</span>
              <span>Manager: {personName(project.manager)}</span>
            </div>
            {managerPending && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">Awaiting Project Manager assignment</div>}
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${project.progress || 0}%` }} /></div>
            <div className="mt-1 text-right text-xs text-slate-500">{project.progress || 0}% complete · {project.priority}</div>
            {canManage && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <select aria-label={`Update status for ${project.name}`} value={project.status} onChange={event => updateProject(project, { status: event.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
                {["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED"].map(status => <option key={status} className="bg-white text-slate-950">{status}</option>)}
              </select>
              <label className="flex items-center gap-2 text-xs text-slate-600">Progress
                <input aria-label={`Progress for ${project.name}`} type="number" min="0" max="100" defaultValue={project.progress || 0} onBlur={event => {
                  const value = Number(event.target.value);
                  if (value !== project.progress) updateProject(project, { progress: value });
                }} className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-950" />
                %
              </label>
              {managerPending && isAdmin && <select aria-label={`Assign manager for ${project.name}`} defaultValue="" onChange={event => {
                if (event.target.value) updateProject(project, { manager: event.target.value });
              }} className="max-w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900">
                <option value="" className="bg-white text-slate-950">Assign manager…</option>
                {managerCandidates.map(person => <option key={person._id} value={person._id} className="bg-white text-slate-950">{person.name}</option>)}
              </select>}
            </div>}
            <div className="mt-3 flex items-center gap-4">
              {!isMember && <button onClick={() => joinProject(project._id)} className="text-sm font-semibold text-blue-700 hover:underline">Join project</button>}
              {canManage && <button onClick={() => beginEdit(project)} className="text-sm font-semibold text-slate-700 hover:text-blue-700">Edit details & team</button>}
              <button onClick={() => showActivity(project._id)} className="text-sm font-semibold text-slate-700 hover:text-blue-700">{activityProject === project._id ? "Hide activity" : "Project activity"}</button>
            </div>
            {activityProject === project._id && <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
              {activity.length ? activity.map(item => <p key={item._id} className="text-xs leading-5 text-slate-600"><span className="font-semibold text-slate-800">{item.actor?.name || "Employee"}</span> {item.description} · {new Date(item.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>) : <p className="text-xs text-slate-500">No activity recorded yet.</p>}
            </div>}
          </article>;
        })}</div>}
    </section>
    {editingProject && <div role="presentation" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4">
      <form onSubmit={saveProjectDetails} className="my-auto w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <h2 className="text-xl font-bold text-slate-950">Edit project and invite teammates</h2>
        <p className="mt-1 text-sm text-slate-600">Changes are recorded in project activity. System roles are not changed here.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-800">Project name<input required minLength={2} maxLength={160} value={editName} onChange={event => setEditName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" /></label>
          <label className="text-sm font-semibold text-slate-800">Priority<select value={editPriority} onChange={event => setEditPriority(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">{["LOW", "MEDIUM", "HIGH", "CRITICAL"].map(value => <option key={value} className="bg-white text-slate-950">{value}</option>)}</select></label>
          <label className="text-sm font-semibold text-slate-800 sm:col-span-2">Description<textarea rows={3} maxLength={4000} value={editDescription} onChange={event => setEditDescription(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" /></label>
          <label className="text-sm font-semibold text-slate-800">Deadline<input type="date" value={editDeadline} onChange={event => setEditDeadline(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" /></label>
          {isAdmin && <label className="text-sm font-semibold text-slate-800">Project manager<select value={editManager} onChange={event => setEditManager(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"><option value="" className="bg-white text-slate-950">Awaiting assignment</option>{managerCandidates.map(person => <option key={person._id} value={person._id} className="bg-white text-slate-950">{person.name} · {person.role?.replaceAll("_", " ")}</option>)}</select></label>}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
            <p className="text-sm font-semibold text-slate-800">Project team invitations</p>
            <div className="mt-2 grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 sm:grid-cols-2">
              {employees.map(person => <label key={person._id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-800 hover:bg-blue-50"><input type="checkbox" checked={editMembers.includes(person._id)} onChange={() => setEditMembers(current => current.includes(person._id) ? current.filter(id => id !== person._id) : [...current, person._id])} className="accent-blue-600" /><span>{person.name}</span><span className="ml-auto text-xs text-slate-500">{person.employeeId}</span></label>)}
            </div>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setEditingProject(null)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">Cancel</button><button className="rounded-lg bg-[#316fea] px-4 py-2.5 text-sm font-semibold text-white">Save project</button></div>
      </form>
    </div>}
  </AppShell>;
}
