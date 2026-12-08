"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Download, Eye, FileText, Search, Upload } from "lucide-react";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";

type DocumentRow = {
  _id: string;
  name: string;
  originalFileName: string;
  fileType: string;
  fileSize: number;
  category: string;
  accessLevel: string;
  createdAt: string;
  uploadedBy?: { name: string; employeeId: string };
  projectId?: { name: string };
};

type Filters = { q: string; category: string; projectId: string; uploader: string; from: string; to: string; sort: string };
const emptyFilters: Filters = { q: "", category: "", projectId: "", uploader: "", from: "", to: "", sort: "newest" };

function bytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function dateLabel(value: string) {
  return `${new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata"
  }).format(new Date(value))} IST`;
}

function accessLabel(value: string) {
  return value.replaceAll("_", " ").toLowerCase().replace(/(^|\s)\S/g, letter => letter.toUpperCase());
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [filters, setFilters] = useState(emptyFilters);
  const [projects, setProjects] = useState<{ _id: string; name: string }[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [uploaders, setUploaders] = useState<{ _id: string; name: string; employeeId: string }[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  async function loadDocuments(nextPage = page, activeFilters = filters) {
    setError("");
    const query = new URLSearchParams({ page: String(nextPage), limit: "20", sort: activeFilters.sort });
    Object.entries(activeFilters).forEach(([key, value]) => { if (value && key !== "sort") query.set(key, value); });
    try {
      const data = await api(`/documents?${query.toString()}`);
      setDocuments(data.documents);
      setPages(data.pages || 1);
      setTotal(data.total || 0);
      setCategories(data.categories || []);
      setUploaders(data.uploaders || []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load documents.");
    }
  }

  useEffect(() => {
    loadDocuments(1);
    api("/projects").then(data => setProjects(data.projects || [])).catch(() => setProjects([]));
  // Load initial document list and project filter options once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function applyFilters(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    await loadDocuments(1, filters);
  }

  async function openSignedLink(id: string, type: "preview" | "download") {
    setBusyId(id);
    setError("");
    const tab = window.open("about:blank", "_blank");
    try {
      const data = await api(`/documents/${id}/${type}`);
      if (tab) tab.location.href = data.url;
      else window.location.assign(data.url);
    } catch (reason) {
      tab?.close();
      setError(reason instanceof Error ? reason.message : "Could not issue the document link.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Document library</h1>
          <p className="mt-1 text-sm text-slate-600">Search, preview and securely share company files.</p>
        </div>
        <Link href="/documents/upload" className="inline-flex items-center gap-2 rounded-lg bg-[#316fea] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
          <Upload size={17} /> Upload document
        </Link>
      </div>

      <form onSubmit={applyFilters} className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-3 xl:grid-cols-4">
        <label className="relative md:col-span-2">
          <span className="sr-only">Search documents</span>
          <Search size={17} className="absolute left-3 top-3 text-slate-400" />
          <input value={filters.q} onChange={event => setFilters({ ...filters, q: event.target.value })} placeholder="Search by document name" className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm text-slate-900" />
        </label>
        <select aria-label="Category" value={filters.category} onChange={event => setFilters({ ...filters, category: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800">
          <option value="">All categories</option>{categories.map(category => <option key={category}>{category}</option>)}
        </select>
        <select aria-label="Project" value={filters.projectId} onChange={event => setFilters({ ...filters, projectId: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800">
          <option value="">All projects</option>{projects.map(project => <option value={project._id} key={project._id}>{project.name}</option>)}
        </select>
        <select aria-label="Uploader" value={filters.uploader} onChange={event => setFilters({ ...filters, uploader: event.target.value })} className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800">
          <option value="">All uploaders</option>{uploaders.map(uploader => <option value={uploader._id} key={uploader._id}>{uploader.name} ({uploader.employeeId})</option>)}
        </select>
        <label className="text-xs font-medium text-slate-600">From<input aria-label="From date" type="date" value={filters.from} onChange={event => setFilters({ ...filters, from: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800" /></label>
        <label className="text-xs font-medium text-slate-600">To<input aria-label="To date" type="date" value={filters.to} onChange={event => setFilters({ ...filters, to: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800" /></label>
        <div className="flex items-end gap-2">
          <select aria-label="Sort" value={filters.sort} onChange={event => setFilters({ ...filters, sort: event.target.value })} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800">
            <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option>
          </select>
          <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Apply</button>
        </div>
      </form>

      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <div className="mb-3 text-sm text-slate-600">{total} {total === 1 ? "document" : "documents"}</div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {documents.length ? <div className="divide-y divide-slate-100">
          {documents.map(document => <article key={document._id} className="flex flex-wrap items-center justify-between gap-4 p-4 md:px-5">
            <Link href={`/documents/${document._id}`} className="flex min-w-0 flex-1 items-start gap-3">
              <span className="mt-0.5 rounded-lg bg-blue-50 p-2 text-blue-700"><FileText size={20} /></span>
              <span className="min-w-0">
                <span className="block truncate font-semibold text-slate-900">{document.name}</span>
                <span className="mt-1 block text-xs text-slate-600">{document.fileType.toUpperCase()} · {bytes(document.fileSize)} · {document.category}</span>
                <span className="mt-1 block text-xs text-slate-500">{document.uploadedBy?.name || "Unknown"} · {dateLabel(document.createdAt)}{document.projectId?.name ? ` · ${document.projectId.name}` : ""}</span>
              </span>
            </Link>
            <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 lg:inline-flex">{accessLabel(document.accessLevel)}</span>
            <div className="flex gap-2">
              {document.fileType === "pdf" || ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff"].includes(document.fileType)
                ? <button disabled={busyId === document._id} onClick={() => openSignedLink(document._id, "preview")} title="Preview" className="rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Eye size={17} /></button>
                : null}
              <button disabled={busyId === document._id} onClick={() => openSignedLink(document._id, "download")} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Download size={16} /><span className="hidden sm:inline">Download</span></button>
            </div>
          </article>)}
        </div> : <div className="p-12 text-center text-slate-600">No documents match these filters.</div>}
      </div>
      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <span>Page {page} of {pages}</span>
        <div className="flex gap-2">
          <button disabled={page <= 1} onClick={() => { const next = page - 1; setPage(next); loadDocuments(next); }} className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40">Previous</button>
          <button disabled={page >= pages} onClick={() => { const next = page + 1; setPage(next); loadDocuments(next); }} className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40">Next</button>
        </div>
      </div>
    </AppShell>
  );
}
