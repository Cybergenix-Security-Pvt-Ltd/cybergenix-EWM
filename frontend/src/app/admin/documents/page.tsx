"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Database, FileText, Search } from "lucide-react";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";

type Filters = { q: string; category: string; projectId: string; departmentId: string; uploader: string; from: string; to: string; sort: string };
const emptyFilters: Filters = { q: "", category: "", projectId: "", departmentId: "", uploader: "", from: "", to: "", sort: "newest" };

function bytes(value: number) {
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function dateLabel(value: string) {
  return `${new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata"
  }).format(new Date(value))} IST`;
}

export default function AdminDocumentsPage() {
  const [filters, setFilters] = useState(emptyFilters);
  const [documents, setDocuments] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [uploaders, setUploaders] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [storage, setStorage] = useState({ fileCount: 0, totalBytes: 0 });
  const [error, setError] = useState("");

  async function load(nextPage = page, activeFilters = filters) {
    setError("");
    const query = new URLSearchParams({ page: String(nextPage), limit: "20", sort: activeFilters.sort });
    Object.entries(activeFilters).forEach(([key, value]) => { if (value && key !== "sort") query.set(key, value); });
    try {
      const data = await api(`/admin/documents?${query.toString()}`);
      setDocuments(data.documents || []);
      setCategories(data.categories || []);
      setUploaders(data.uploaders || []);
      setPages(data.pages || 1);
      setTotal(data.total || 0);
      setStorage(data.storage || { fileCount: 0, totalBytes: 0 });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load administrative document records.");
    }
  }

  useEffect(() => {
    load(1);
    Promise.all([api("/projects"), api("/departments")])
      .then(([projectData, departmentData]) => { setProjects(projectData.projects || []); setDepartments(departmentData.departments || []); })
      .catch(() => undefined);
  // Load initial company document records and filter options once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function apply(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    await load(1, filters);
  }

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Document administration</h1>
        <p className="mt-1 text-sm text-slate-600">Company-wide document inventory, uploaders and storage usage.</p>
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"><span className="rounded-lg bg-blue-50 p-2 text-blue-700"><FileText size={20} /></span><div><div className="text-xs text-slate-500">Active documents</div><div className="text-xl font-bold text-slate-900">{storage.fileCount}</div></div></div>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"><span className="rounded-lg bg-indigo-50 p-2 text-indigo-700"><Database size={20} /></span><div><div className="text-xs text-slate-500">Cloudinary document storage</div><div className="text-xl font-bold text-slate-900">{bytes(storage.totalBytes)}</div></div></div>
      </div>
      <form onSubmit={apply} className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-3 xl:grid-cols-4">
        <label className="relative md:col-span-2"><span className="sr-only">Search</span><Search size={17} className="absolute left-3 top-3 text-slate-400" /><input value={filters.q} onChange={event => setFilters({ ...filters, q: event.target.value })} placeholder="Search documents" className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm text-slate-900" /></label>
        <select aria-label="Category" value={filters.category} onChange={event => setFilters({ ...filters, category: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800"><option value="">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select>
        <select aria-label="Project" value={filters.projectId} onChange={event => setFilters({ ...filters, projectId: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800"><option value="">All projects</option>{projects.map(value => <option key={value._id} value={value._id}>{value.name}</option>)}</select>
        <select aria-label="Department" value={filters.departmentId} onChange={event => setFilters({ ...filters, departmentId: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800"><option value="">All departments</option>{departments.map(value => <option key={value._id} value={value._id}>{value.name}</option>)}</select>
        <select aria-label="Uploader" value={filters.uploader} onChange={event => setFilters({ ...filters, uploader: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800"><option value="">All uploaders</option>{uploaders.map(value => <option key={value._id} value={value._id}>{value.name} ({value.employeeId})</option>)}</select>
        <label className="text-xs font-medium text-slate-600">From<input type="date" value={filters.from} onChange={event => setFilters({ ...filters, from: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800" /></label>
        <label className="text-xs font-medium text-slate-600">To<input type="date" value={filters.to} onChange={event => setFilters({ ...filters, to: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800" /></label>
        <div className="flex items-end gap-2"><select aria-label="Sort" value={filters.sort} onChange={event => setFilters({ ...filters, sort: event.target.value })} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option></select><button className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Apply</button></div>
      </form>

      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-[900px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Document</th><th className="px-4 py-3">Uploader</th><th className="px-4 py-3">Department / project</th><th className="px-4 py-3">Access</th><th className="px-4 py-3">Size</th><th className="px-4 py-3">Uploaded</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{documents.map(document => <tr key={document._id} className="hover:bg-slate-50">
            <td className="px-4 py-3"><Link href={`/documents/${document._id}`} className="font-semibold text-blue-700 hover:underline">{document.name}</Link><div className="mt-1 text-xs text-slate-500">{document.originalFileName} · {document.category}</div></td>
            <td className="px-4 py-3 text-slate-700">{document.uploadedBy?.name || "Unknown"}<div className="text-xs text-slate-500">{document.uploadedBy?.employeeId}</div></td>
            <td className="px-4 py-3 text-slate-700">{document.departmentId?.name || "—"}<div className="text-xs text-slate-500">{document.projectId?.name || "No project"}</div></td>
            <td className="px-4 py-3 text-slate-700">{document.accessLevel.replaceAll("_", " ")}</td>
            <td className="px-4 py-3 text-slate-700">{bytes(document.fileSize)}</td>
            <td className="px-4 py-3 text-slate-600">{dateLabel(document.createdAt)}</td>
          </tr>)}</tbody>
        </table>
        {documents.length === 0 && <div className="p-10 text-center text-sm text-slate-600">No company documents match these filters.</div>}
      </div>
      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <span>{total} documents · Page {page} of {pages}</span>
        <div className="flex gap-2"><button disabled={page <= 1} onClick={() => { const next = page - 1; setPage(next); load(next); }} className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40">Previous</button><button disabled={page >= pages} onClick={() => { const next = page + 1; setPage(next); load(next); }} className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40">Next</button></div>
      </div>
    </AppShell>
  );
}
