"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Activity, ArrowDownToLine, Eye, FilePlus2, FilePenLine, Shield, Trash2 } from "lucide-react";
import AppShell from "../../../components/AppShell";
import { api } from "../../../lib/api";

type ActivityEntry = {
  _id: string;
  action: string;
  employeeName: string;
  timestamp: string;
  description?: string;
};

const icons: Record<string, typeof Activity> = {
  DOCUMENT_UPLOADED: FilePlus2,
  DOCUMENT_VIEWED: Eye,
  DOCUMENT_DOWNLOADED: ArrowDownToLine,
  DOCUMENT_UPDATED: FilePenLine,
  DOCUMENT_RENAMED: FilePenLine,
  PERMISSION_CHANGED: Shield,
  DOCUMENT_DELETED: Trash2
};

function dateLabel(value: string) {
  return `${new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata"
  }).format(new Date(value))} IST`;
}

function DocumentActivityPageContent() {
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState("");
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api(`/documents/${id}`), api(`/documents/${id}/activity`)])
      .then(([docData, activityData]) => {
        setName(docData.document.name);
        setEntries(activityData.activity || []);
      })
      .catch(reason => setError(reason instanceof Error ? reason.message : "Could not load document activity."));
  }, [id]);

  return (
    <AppShell>
      <div className="mb-6">
        <Link href={`/documents/${id}`} className="text-sm font-medium text-blue-700 hover:underline">← Back to document</Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Activity timeline</h1>
        {name && <p className="mt-1 text-sm text-slate-600">{name}</p>}
      </div>
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {!error && <div className="rounded-xl border border-slate-200 bg-white p-5 md:p-7">
        {entries.length ? <ol className="space-y-0">
          {entries.map((entry, index) => {
            const Icon = icons[entry.action] || Activity;
            return <li key={entry._id} className="relative flex gap-4 pb-7 last:pb-0">
              {index < entries.length - 1 && <span className="absolute bottom-0 left-[17px] top-9 w-px bg-slate-200" />}
              <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-700"><Icon size={17} /></span>
              <div className="min-w-0 pt-0.5">
                <p className="font-medium text-slate-900">{entry.action.replaceAll("_", " ").toLowerCase().replace(/(^|\s)\S/g, letter => letter.toUpperCase())} <span className="font-normal text-slate-600">by {entry.employeeName}</span></p>
                <p className="mt-1 text-xs text-slate-500">{dateLabel(entry.timestamp)}</p>
                {entry.description && <p className="mt-2 text-sm text-slate-600">{entry.description}</p>}
              </div>
            </li>;
          })}
        </ol> : <div className="py-8 text-center text-sm text-slate-600">No activity recorded for this document yet.</div>}
      </div>}
    </AppShell>
  );
}

export default function DocumentActivityPage() {
  return <Suspense fallback={<main className="p-8 text-sm text-slate-600">Loading document activity…</main>}><DocumentActivityPageContent /></Suspense>;
}
