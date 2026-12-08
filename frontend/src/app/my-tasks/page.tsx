"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CheckCircle2, MessageSquare, Plus, Send } from "lucide-react";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";

type Person = { _id: string; name: string; employeeId?: string; role?: string };
type Project = { _id: string; name: string; creator?: Person | string; manager?: Person | string; members: Array<Person | string> };
type Task = {
  _id: string;
  project: Project | string;
  creator?: Person | string;
  parentTask?: Task | string;
  title: string;
  description?: string;
  assignees: Array<Person | string>;
  status: string;
  priority: string;
  completionPercentage: number;
  startDate?: string;
  deadline?: string;
  attachments?: string[];
};
type Comment = { _id: string; body: string; author?: Person; createdAt: string };

function idOf(person?: Person | string | null) {
  return typeof person === "string" ? person : person?._id || "";
}

function nameOf(person?: Person | string | null) {
  return typeof person === "string" ? "Employee" : person?.name || "Unassigned";
}

export default function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [userId, setUserId] = useState("");
  const [userRole, setUserRole] = useState("");
  const [projectId, setProjectId] = useState("");
  const [parentTask, setParentTask] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignees, setAssignees] = useState<string[]>([]);
  const [priority, setPriority] = useState("MEDIUM");
  const [startDate, setStartDate] = useState("");
  const [deadline, setDeadline] = useState("");
  const [attachmentText, setAttachmentText] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [openComments, setOpenComments] = useState("");
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [assigningTask, setAssigningTask] = useState("");
  const [assignmentDraft, setAssignmentDraft] = useState<string[]>([]);

  async function load() {
    const [taskData, projectData, options, me] = await Promise.all([
      api("/tasks"), api("/projects"), api("/project-options"), api("/auth/me")
    ]);
    setTasks(taskData.tasks || []);
    setProjects(projectData.projects || []);
    setPeople(options.employees || []);
    setUserId(me.user._id || me.user.id);
    setUserRole(me.user.role);
  }

  useEffect(() => {
    load().catch(problem => setError(problem instanceof Error ? problem.message : "Unable to load tasks."));
  }, []);

  const selectedProject = projects.find(project => project._id === projectId);
  const projectPeople = useMemo(() => {
    if (!selectedProject) return [];
    const allowed = new Set([
      idOf(selectedProject.creator),
      idOf(selectedProject.manager),
      ...selectedProject.members.map(idOf)
    ]);
    return people.filter(person => allowed.has(person._id));
  }, [people, selectedProject]);
  const parentCandidates = tasks.filter(task => idOf(task.project as Project | string) === projectId && !task.parentTask);

  function toggleAssignee(id: string) {
    setAssignees(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  }

  async function createTask(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const attachments = attachmentText.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
      await api("/tasks", {
        method: "POST",
        body: JSON.stringify({
          project: projectId,
          title,
          description,
          parentTask: parentTask || undefined,
          assignees,
          priority,
          startDate: startDate || undefined,
          dueDate: deadline || undefined,
          attachments
        })
      });
      setTitle("");
      setDescription("");
      setParentTask("");
      setAssignees([]);
      setStartDate("");
      setDeadline("");
      setAttachmentText("");
      setNotice("Task created and assigned.");
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to create task.");
    } finally {
      setSaving(false);
    }
  }

  async function updateTask(task: Task, changes: Record<string, unknown>): Promise<boolean> {
    setError("");
    try {
      await api(`/tasks/${task._id}`, { method: "PATCH", body: JSON.stringify(changes) });
      setNotice("Task updated.");
      await load();
      return true;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to update task.");
      return false;
    }
  }

  function editAssignments(task: Task) {
    setAssigningTask(task._id);
    setAssignmentDraft(task.assignees.map(idOf));
  }

  async function saveAssignments(task: Task) {
    if (await updateTask(task, { assignees: assignmentDraft })) setAssigningTask("");
  }

  async function toggleTaskComments(taskId: string) {
    if (openComments === taskId) {
      setOpenComments("");
      return;
    }
    setError("");
    try {
      const result = await api(`/tasks/${taskId}/comments`);
      setComments(current => ({ ...current, [taskId]: result.comments || [] }));
      setOpenComments(taskId);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to load comments.");
    }
  }

  async function addComment(taskId: string, event: FormEvent) {
    event.preventDefault();
    const body = commentText[taskId]?.trim();
    if (!body) return;
    setError("");
    try {
      const result = await api(`/tasks/${taskId}/comments`, { method: "POST", body: JSON.stringify({ body }) });
      setComments(current => ({ ...current, [taskId]: [...(current[taskId] || []), result.comment] }));
      setCommentText(current => ({ ...current, [taskId]: "" }));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to add comment.");
    }
  }

  return <AppShell>
    <div className="mb-6">
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-blue-700">Work management</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Tasks</h1>
      <p className="mt-2 text-sm text-slate-600">Create tasks in projects you can access, assign teammates, and track progress.</p>
    </div>
    {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {notice && <div role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div>}

    <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><Plus size={20} /></span>
        <div><h2 className="text-lg font-bold text-slate-950">Create a task</h2><p className="mt-1 text-sm text-slate-600">You can assign this task to active members of its project.</p></div>
      </div>
      {projects.length === 0 ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Create or join a project before adding a task.</p> :
        <form onSubmit={createTask} className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-semibold text-slate-800">Project
            <select required value={projectId} onChange={event => { setProjectId(event.target.value); setAssignees([]); setParentTask(""); }} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
              <option value="" className="bg-white text-slate-950">Choose a project</option>
              {projects.map(project => <option key={project._id} value={project._id} className="bg-white text-slate-950">{project.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-800">Parent task <span className="font-normal text-slate-500">(optional subtask)</span>
            <select value={parentTask} onChange={event => setParentTask(event.target.value)} disabled={!projectId} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 disabled:bg-slate-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
              <option value="" className="bg-white text-slate-950">No parent task</option>
              {parentCandidates.map(task => <option key={task._id} value={task._id} className="bg-white text-slate-950">{task.title}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-800">Task title
            <input required minLength={2} maxLength={200} value={title} onChange={event => setTitle(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" placeholder="What needs to be done?" />
          </label>
          <label className="text-sm font-semibold text-slate-800">Priority
            <select value={priority} onChange={event => setPriority(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
              {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map(value => <option key={value} className="bg-white text-slate-950">{value}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-800 md:col-span-2">Description
            <textarea rows={2} maxLength={4000} value={description} onChange={event => setDescription(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" placeholder="Add instructions or context" />
          </label>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-800">Assign employees</p><button type="button" disabled={!userId || !projectPeople.some(person => person._id === userId)} onClick={() => toggleAssignee(userId)} className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50">{assignees.includes(userId) ? "Remove me" : "Assign to me"}</button></div>
            <div className="mt-2 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
              {projectPeople.map(person => <label key={person._id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-800 hover:bg-blue-50">
                <input type="checkbox" checked={assignees.includes(person._id)} onChange={() => toggleAssignee(person._id)} className="accent-blue-600" />
                <span>{person.name}</span><span className="ml-auto text-xs text-slate-500">{person.employeeId}</span>
              </label>)}
              {!projectPeople.length && <p className="p-2 text-sm text-slate-500">Choose a project to see its active members.</p>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold text-slate-800">Start date<input type="date" value={startDate} onChange={event => setStartDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" /></label>
            <label className="text-sm font-semibold text-slate-800">Due date<input type="date" value={deadline} onChange={event => setDeadline(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" /></label>
          </div>
          <label className="text-sm font-semibold text-slate-800 md:col-span-2">Attachments <span className="font-normal text-slate-500">(secure HTTPS links, one per line)</span>
            <textarea rows={2} value={attachmentText} onChange={event => setAttachmentText(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" placeholder="https://…" />
          </label>
          <div className="md:col-span-2"><button disabled={saving || !projectId} className="rounded-lg bg-[#316fea] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{saving ? "Creating…" : "Create task"}</button></div>
        </form>}
    </section>

    <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold text-slate-950">Project tasks</h2><span className="text-sm text-slate-500">{tasks.length} task{tasks.length === 1 ? "" : "s"}</span></div>
    {!tasks.length ? <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">No tasks are available in your projects yet.</div> :
      <div className="grid gap-4 xl:grid-cols-2">{tasks.map(task => {
        const project = projects.find(item => item._id === idOf(task.project as Person | string))
          || (typeof task.project === "string" ? undefined : task.project);
        const canManage = Boolean(project && (["SUPER_ADMIN", "ADMIN_HR"].includes(userRole) || idOf(task.creator) === userId || idOf(project.manager) === userId));
        const canUpdate = canManage || task.assignees.some(person => idOf(person) === userId);
        const isSubtask = Boolean(task.parentTask);
        return <article key={task._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div><h3 className="font-bold text-slate-950">{isSubtask && <span className="mr-1 text-xs font-medium text-slate-500">SUBTASK</span>}{task.title}</h3><p className="mt-1 text-xs text-slate-500">{project?.name || "Project"} · Created by {nameOf(task.creator)}</p></div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${task.status === "COMPLETED" ? "bg-green-100 text-green-800" : task.status === "BLOCKED" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>{task.status.replaceAll("_", " ")}</span>
          </div>
          {task.description && <p className="mt-3 text-sm leading-5 text-slate-600">{task.description}</p>}
          <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
            <span className="rounded-md bg-slate-100 px-2 py-1">Priority: {task.priority}</span>
            <span className="rounded-md bg-slate-100 px-2 py-1">Assignees: {task.assignees.map(nameOf).join(", ") || "None"}</span>
            <span className="rounded-md bg-slate-100 px-2 py-1">Start: {task.startDate ? new Date(task.startDate).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "Not set"}</span>
            <span className="rounded-md bg-slate-100 px-2 py-1">Due: {task.deadline ? new Date(task.deadline).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "Not set"}</span>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${task.completionPercentage || 0}%` }} /></div>
          {canUpdate && <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-slate-600">Status
              <select value={task.status} onChange={event => updateTask(task, { status: event.target.value })} className="ml-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
                {["PENDING", "IN_PROGRESS", "BLOCKED", "COMPLETED"].map(status => <option key={status} className="bg-white text-slate-950">{status}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-600">Progress
              <input aria-label={`Completion percentage for ${task.title}`} type="number" min="0" max="100" defaultValue={task.completionPercentage || 0} onBlur={event => {
                const value = Number(event.target.value);
                if (value !== task.completionPercentage) updateTask(task, { completionPercentage: value });
              }} className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-950" />%
            </label>
          </div>}
          {canManage && project && <div className="mt-3">
            {assigningTask === task._id ? <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-800">Assign active project members</p>
              <div className="mt-2 grid max-h-32 gap-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 sm:grid-cols-2">
                {[...new Map([project.creator, project.manager, ...project.members].filter(Boolean).map(person => [idOf(person as Person | string), person] as const)).values()]
                  .filter(person => people.some(active => active._id === idOf(person as Person | string)))
                  .map(person => <label key={idOf(person as Person | string)} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs text-slate-800 hover:bg-blue-50">
                    <input type="checkbox" checked={assignmentDraft.includes(idOf(person as Person | string))} onChange={() => setAssignmentDraft(current => current.includes(idOf(person as Person | string)) ? current.filter(id => id !== idOf(person as Person | string)) : [...current, idOf(person as Person | string)])} className="accent-blue-600" />
                    {nameOf(person as Person | string)}
                  </label>)}
              </div>
              <div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => setAssigningTask("")} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">Cancel</button><button type="button" onClick={() => saveAssignments(task)} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">Save assignments</button></div>
            </div> : <button onClick={() => editAssignments(task)} className="text-xs font-semibold text-blue-700 hover:underline">Edit assignees</button>}
          </div>}
          {task.attachments?.length ? <div className="mt-3 flex flex-wrap gap-2">{task.attachments.map((attachment, index) => <a key={`${task._id}-${index}`} href={attachment} target="_blank" rel="noreferrer" className="text-xs font-semibold text-blue-700 underline">Attachment {index + 1}</a>)}</div> : null}
          <button onClick={() => toggleTaskComments(task._id)} className="mt-4 inline-flex items-center gap-2 border-t border-slate-100 pt-3 text-sm font-semibold text-slate-700 hover:text-blue-700"><MessageSquare size={16} />{openComments === task._id ? "Hide updates" : "Comments and updates"}</button>
          {openComments === task._id && <div className="mt-3 space-y-3">
            <div className="max-h-48 space-y-2 overflow-y-auto">
              {(comments[task._id] || []).map(comment => <div key={comment._id} className="rounded-lg bg-slate-50 p-3">
                <div className="flex justify-between gap-2"><span className="text-xs font-semibold text-slate-800">{comment.author?.name || "Employee"}</span><time className="text-[11px] text-slate-500">{new Date(comment.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</time></div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{comment.body}</p>
              </div>)}
              {!comments[task._id]?.length && <p className="text-xs text-slate-500">No updates yet.</p>}
            </div>
            <form onSubmit={event => addComment(task._id, event)} className="flex gap-2">
              <input aria-label="Add a comment" value={commentText[task._id] || ""} onChange={event => setCommentText(current => ({ ...current, [task._id]: event.target.value }))} maxLength={2000} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" placeholder="Add a project update" />
              <button aria-label="Send comment" className="rounded-lg bg-blue-600 px-3 text-white hover:bg-blue-700"><Send size={16} /></button>
            </form>
          </div>}
          {task.status === "COMPLETED" && <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-green-700"><CheckCircle2 size={14} />Completed</div>}
        </article>;
      })}</div>}
  </AppShell>;
}
