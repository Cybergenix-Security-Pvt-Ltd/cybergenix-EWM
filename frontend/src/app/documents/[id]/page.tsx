"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Download, Eye, Save, Trash2 } from "lucide-react";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";

type Doc = {
  _id: string;
  name: string;
  description?: string;
  category: string;
  originalFileName: string;
  fileType: string;
  mimeType: string;
  fileSize: number;
  accessLevel: string;
  allowedEmployees: string[];
  uploadedBy: { _id: string; name: string; employeeId: string };
  projectId?: { _id: string; name: string };
  departmentId?: { _id: string; name: string };
  createdAt: string;
  updatedAt: string;
};

const accessLevels = ["SUPER_ADMIN_ONLY", "ADMIN_ONLY", "ALL_EMPLOYEES", "DEPARTMENT_ONLY", "PROJECT_MEMBERS", "SELECTED_EMPLOYEES"];

function dateLabel(value: string) {
  return `${new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata"
  }).format(new Date(value))} IST`;
}

function DocumentDetailsPageContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [document, setDocument] = useState<Doc | null>(null);
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("");
  const [projects, setProjects] = useState<{ _id: string; name: string }[]>([]);
  const [departments, setDepartments] = useState<{ _id: string; name: string }[]>([]);
  const [employees, setEmployees] = useState<{ _id: string; name: string; employeeId: string }[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [accessLevel, setAccessLevel] = useState("SELECTED_EMPLOYEES");
  const [projectId, setProjectId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [allowedEmployees, setAllowedEmployees] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const [data, me, projectData, departmentData, employeeData] = await Promise.all([
      api(`/documents/${id}`), api("/auth/me"), api("/projects"), api("/departments"), api("/documents/employee-options")
    ]);
    const item = data.document as Doc;
    setDocument(item);
    setName(item.name);
    setDescription(item.description || "");
    setCategory(item.category);
    setAccessLevel(item.accessLevel);
    setProjectId(item.projectId?._id || "");
    setDepartmentId(item.departmentId?._id || "");
    setAllowedEmployees((item.allowedEmployees || []).map((value: unknown) => typeof value === "string" ? value : String(value)));
    setUserId(me.user?._id || "");
    setRole(me.user?.role || "");
    setProjects(projectData.projects || []);
    setDepartments(departmentData.departments || []);
    setEmployees(employeeData.employees || []);
  }

  useEffect(() => {
    load().catch(reason => setError(reason instanceof Error ? reason.message : "Could not load document."));
  // This page is bound to the route id.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const canEdit = Boolean(document && (role === "SUPER_ADMIN" || document.uploadedBy?._id === userId));
  const isPreviewable = document?.fileType === "pdf" || ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff"].includes(document?.fileType || "");

  async function issueLink(kind: "preview" | "download") {
    if (!document) return;
    setError("");
    const tab = window.open("about:blank", "_blank");
    try {
      const result = await api(`/documents/${document._id}/${kind}`);
      if (tab) tab.location.href = result.url;
      else window.location.assign(result.url);
    } catch (reason) {
      tab?.close();
      setError(reason instanceof Error ? reason.message : "Could not issue the secure file link.");
    }
  }

  async function saveChanges() {
    if (!document) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api(`/documents/${document._id}`, {
        method: "PUT",
        body: JSON.stringify({ name, description, category, accessLevel, projectId, departmentId, allowedEmployees })
      });
      await load();
      setMessage("Document details and permissions saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save document changes.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteDocument() {
    if (!document || !window.confirm(`Delete "${document.name}"? This removes the file from Cloudinary.`)) return;
    setBusy(true);
    setError("");
    try {
      await api(`/documents/${document._id}`, { method: "DELETE" });
      router.push("/documents");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete the document.");
      setBusy(false);
    }
  }

  if (!document) return <AppShell><div className="text-sm text-slate-600">{error || "Loading document…"}</div></AppShell>;

  return (
    <AppShell>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/documents" className="text-sm font-medium text-blue-700 hover:underline">← Document library</Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">{document.name}</h1>
          <p className="mt-1 text-sm text-slate-600">{document.originalFileName} · {document.fileType.toUpperCase()} · {(document.fileSize / (1024 * 1024)).toFixed(2)} MB</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isPreviewable && <button onClick={() => issueLink("preview")} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"><Eye size={16} /> Preview</button>}
          <button onClick={() => issueLink("download")} className="inline-flex items-center gap-2 rounded-lg bg-[#316fea] px-3 py-2 text-sm font-semibold text-white"><Download size={16} /> Download</button>
          <Link href={`/documents/${document._id}/activity`} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700">Activity</Link>
        </div>
      </div>

      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {message && <div role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{message}</div>}

      <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 font-semibold text-slate-900">Document information</h2>
          <dl className="grid grid-cols-2 gap-y-4 text-sm">
            <dt className="text-slate-500">Category</dt><dd className="text-slate-900">{document.category}</dd>
            <dt className="text-slate-500">File type</dt><dd className="text-slate-900">{document.mimeType}</dd>
            <dt className="text-slate-500">Uploaded by</dt><dd className="text-slate-900">{document.uploadedBy?.name || "Unknown"}</dd>
            <dt className="text-slate-500">Uploaded</dt><dd className="text-slate-900">{dateLabel(document.createdAt)}</dd>
            <dt className="text-slate-500">Last modified</dt><dd className="text-slate-900">{dateLabel(document.updatedAt)}</dd>
            <dt className="text-slate-500">Project</dt><dd className="text-slate-900">{document.projectId?.name || "—"}</dd>
            <dt className="text-slate-500">Department</dt><dd className="text-slate-900">{document.departmentId?.name || "—"}</dd>
            <dt className="text-slate-500">Access</dt><dd className="text-slate-900">{document.accessLevel.replaceAll("_", " ")}</dd>
          </dl>
          {document.description && <p className="mt-5 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-700">{document.description}</p>}
        </section>

        {canEdit && <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 font-semibold text-slate-900">Manage document</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">Name<input value={name} onChange={event => setName(event.target.value)} maxLength={160} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900" /></label>
            <label className="text-sm font-medium text-slate-700">Category<input value={category} onChange={event => setCategory(event.target.value)} maxLength={80} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900" /></label>
            <label className="text-sm font-medium text-slate-700 md:col-span-2">Description<textarea value={description} onChange={event => setDescription(event.target.value)} maxLength={2000} rows={3} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900" /></label>
            <label className="text-sm font-medium text-slate-700">Access level<select value={accessLevel} onChange={event => setAccessLevel(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900">{accessLevels.filter(level => level !== "SUPER_ADMIN_ONLY" || role === "SUPER_ADMIN").filter(level => level !== "ADMIN_ONLY" || ["SUPER_ADMIN", "ADMIN_HR"].includes(role)).map(level => <option key={level} value={level}>{level.replaceAll("_", " ")}</option>)}</select></label>
            <label className="text-sm font-medium text-slate-700">Related project<select value={projectId} onChange={event => setProjectId(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"><option value="">None</option>{projects.map(project => <option key={project._id} value={project._id}>{project.name}</option>)}</select></label>
            {accessLevel === "DEPARTMENT_ONLY" && <label className="text-sm font-medium text-slate-700">Department<select value={departmentId} onChange={event => setDepartmentId(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"><option value="">Choose department</option>{departments.map(department => <option key={department._id} value={department._id}>{department.name}</option>)}</select></label>}
            {accessLevel === "PROJECT_MEMBERS" && <label className="text-sm font-medium text-slate-700">Project<select value={projectId} onChange={event => setProjectId(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"><option value="">Choose project</option>{projects.map(project => <option key={project._id} value={project._id}>{project.name}</option>)}</select></label>}
            {accessLevel === "SELECTED_EMPLOYEES" && <label className="text-sm font-medium text-slate-700 md:col-span-2">Allowed employees<select multiple value={allowedEmployees} onChange={event => setAllowedEmployees(Array.from(event.target.selectedOptions, option => option.value))} className="mt-1 block h-32 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900">{employees.map(employee => <option key={employee._id} value={employee._id}>{employee.name} · {employee.employeeId}</option>)}</select></label>}
          </div>
          <div className="mt-5 flex flex-wrap justify-between gap-3">
            <button disabled={busy} onClick={saveChanges} className="inline-flex items-center gap-2 rounded-lg bg-[#316fea] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Save size={16} /> Save changes</button>
            <button disabled={busy} onClick={deleteDocument} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"><Trash2 size={16} /> Delete document</button>
          </div>
        </section>}
      </div>
    </AppShell>
  );
}

export default function DocumentDetailsPage() {
  return <Suspense fallback={<main className="p-8 text-sm text-slate-600">Loading document…</main>}><DocumentDetailsPageContent /></Suspense>;
}
