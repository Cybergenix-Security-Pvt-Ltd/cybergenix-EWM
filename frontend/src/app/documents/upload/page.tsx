"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";

type Option = { _id: string; name: string; employeeId?: string };
type AccessLevel = "SUPER_ADMIN_ONLY" | "ADMIN_ONLY" | "ALL_EMPLOYEES" | "DEPARTMENT_ONLY" | "PROJECT_MEMBERS" | "SELECTED_EMPLOYEES";

const accessOptions: { value: AccessLevel; label: string }[] = [
  { value: "SUPER_ADMIN_ONLY", label: "Super Admin only" },
  { value: "ADMIN_ONLY", label: "Admin only" },
  { value: "ALL_EMPLOYEES", label: "All employees" },
  { value: "DEPARTMENT_ONLY", label: "Department only" },
  { value: "PROJECT_MEMBERS", label: "Project members" },
  { value: "SELECTED_EMPLOYEES", label: "Selected employees" }
];

export default function UploadDocumentPage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [projects, setProjects] = useState<Option[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);
  const [employees, setEmployees] = useState<Option[]>([]);
  const [role, setRole] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("General");
  const [projectId, setProjectId] = useState("");
  const [accessLevel, setAccessLevel] = useState<AccessLevel>("ALL_EMPLOYEES");
  const [allowedEmployees, setAllowedEmployees] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api("/projects"), api("/departments"), api("/documents/employee-options"), api("/auth/me")])
      .then(([projectData, departmentData, employeeData, me]) => {
        setProjects(projectData.projects || []);
        setDepartments(departmentData.departments || []);
        setEmployees(employeeData.employees || []);
        setRole(me.user?.role || "");
        setDepartmentId(me.user?.department?._id || "");
      })
      .catch(reason => setError(reason instanceof Error ? reason.message : "Could not load upload options."));
  }, []);

  function onFileChange(selected: File | undefined) {
    if (!selected) return;
    setError("");
    if (selected.size > 20 * 1024 * 1024) {
      setFile(null);
      setError("Choose a file smaller than 20 MB.");
      return;
    }
    setFile(selected);
    if (!name) setName(selected.name.replace(/\.[^.]+$/, ""));
  }

  function uploadFile(signed: Record<string, string | number | boolean>, selectedFile: File) {
    return new Promise<void>((resolve, reject) => {
      const body = new FormData();
      for (const key of ["apiKey", "timestamp", "signature", "folder", "public_id", "type", "overwrite"]) {
        const cloudKey = key === "apiKey" ? "api_key" : key;
        const value = key === "apiKey" ? signed.apiKey : signed[key];
        if (value !== undefined) body.append(cloudKey, String(value));
      }
      body.append("file", selectedFile);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", String(signed.uploadUrl));
      xhr.upload.onprogress = event => {
        if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onerror = () => reject(new Error("Could not reach Cloudinary. Check your connection and try again."));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
          return;
        }
        let message = "Cloudinary rejected the upload.";
        try {
          const response = JSON.parse(xhr.responseText);
          message = response.error?.message || message;
        } catch { /* Use the safe fallback if Cloudinary returned a non-JSON response. */ }
        reject(new Error(message));
      };
      xhr.send(body);
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return setError("Choose a document to upload.");
    setBusy(true);
    setProgress(0);
    setError("");
    try {
      const signature = await api("/documents/upload-signature", {
        method: "POST",
        body: JSON.stringify({
          name,
          description,
          category,
          originalFileName: file.name,
          mimeType: file.type || "application/octet-stream",
          fileSize: file.size,
          projectId: projectId || undefined,
          departmentId: departmentId || undefined,
          accessLevel,
          allowedEmployees
        })
      });
      await uploadFile(signature, file);
      const confirmation = await api("/documents/confirm-upload", {
        method: "POST",
        body: JSON.stringify({ uploadId: signature.uploadId })
      });
      router.push(`/documents/${confirmation.document._id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const visibleAccessOptions = accessOptions.filter(option =>
    option.value !== "SUPER_ADMIN_ONLY" || role === "SUPER_ADMIN"
  ).filter(option =>
    option.value !== "ADMIN_ONLY" || ["SUPER_ADMIN", "ADMIN_HR"].includes(role)
  );

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Upload document</h1>
        <p className="mt-1 text-sm text-slate-600">Files are stored in authenticated Cloudinary storage. Maximum file size: 20 MB.</p>
      </div>
      <form onSubmit={submit} className="max-w-3xl space-y-5 rounded-xl border border-slate-200 bg-white p-5 md:p-7">
        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Document name
            <input required maxLength={160} value={name} onChange={event => setName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900" />
          </label>
          <label className="text-sm font-medium text-slate-700">Category
            <input required maxLength={80} value={category} onChange={event => setCategory(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900" />
          </label>
        </div>
        <label className="block text-sm font-medium text-slate-700">Description
          <textarea maxLength={2000} rows={3} value={description} onChange={event => setDescription(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900" />
        </label>
        <label className="block text-sm font-medium text-slate-700">File
          <input ref={fileRef} required type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.rtf,.odt,.ods" onChange={event => onFileChange(event.target.files?.[0])} className="mt-1.5 block w-full rounded-lg border border-slate-300 p-2 text-sm text-slate-800 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-semibold file:text-blue-700" />
          <span className="mt-1 block text-xs text-slate-500">PDF, Office files, text, CSV and common image formats; up to 20 MB.</span>
        </label>
        {file && <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{file.name} · {(file.size / 1024).toFixed(0)} KB · {file.type || "Unknown MIME type"}</div>}
        {busy && <div aria-live="polite">
          <div className="mb-1 flex justify-between text-xs text-slate-600"><span>Uploading to Cloudinary…</span><span>{progress}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} /></div>
        </div>}

        <div className="border-t border-slate-200 pt-5">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Access permissions</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">Who can access this file?
              <select value={accessLevel} onChange={event => setAccessLevel(event.target.value as AccessLevel)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900">
                {visibleAccessOptions.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
              </select>
              <span className="mt-1 block text-xs font-normal text-slate-500">New documents are shared with all employees by default. Choose another option to restrict access.</span>
            </label>
            {accessLevel === "DEPARTMENT_ONLY" && <label className="text-sm font-medium text-slate-700">Department
              <select required value={departmentId} onChange={event => setDepartmentId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900">
                <option value="">Select department</option>{departments.map((department: Option) => <option key={department._id} value={department._id}>{department.name}</option>)}
              </select>
            </label>}
            {accessLevel === "PROJECT_MEMBERS" && <label className="text-sm font-medium text-slate-700">Project
              <select required value={projectId} onChange={event => setProjectId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900">
                <option value="">Select project</option>{projects.map(project => <option key={project._id} value={project._id}>{project.name}</option>)}
              </select>
            </label>}
            {accessLevel === "SELECTED_EMPLOYEES" && <label className="text-sm font-medium text-slate-700 md:col-span-2">Allowed employees
              <select multiple value={allowedEmployees} onChange={event => setAllowedEmployees(Array.from(event.target.selectedOptions, option => option.value))} className="mt-1.5 h-32 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900">
                {employees.map(employee => <option key={employee._id} value={employee._id}>{employee.name} · {employee.employeeId}</option>)}
              </select>
              <span className="mt-1 block text-xs font-normal text-slate-500">Your account is included automatically; use Ctrl or Command to select multiple people.</span>
            </label>}
            {accessLevel !== "PROJECT_MEMBERS" && projects.length > 0 && <label className="text-sm font-medium text-slate-700">Related project (optional)
              <select value={projectId} onChange={event => setProjectId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900">
                <option value="">No project</option>{projects.map(project => <option key={project._id} value={project._id}>{project.name}</option>)}
              </select>
            </label>}
          </div>
          <p className="mt-3 text-xs text-slate-500">Changing the associated project does not grant access by itself; the selected access level is enforced by the API.</p>
        </div>
        <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
          <button disabled={busy} type="submit" className="rounded-lg bg-[#316fea] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? "Uploading…" : "Upload securely"}</button>
          <button type="button" onClick={() => router.push("/documents")} className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700">Cancel</button>
        </div>
      </form>
    </AppShell>
  );
}
