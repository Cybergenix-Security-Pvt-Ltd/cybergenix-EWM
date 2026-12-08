"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";
export default function Reports(){
 const [reports,setReports]=useState<any[]>([]);
 useEffect(()=>{api("/daily-reports").then(d=>setReports(d.reports)).catch(()=>{})},[]);
 return <AppShell><div className="mb-6 flex items-center justify-between"><div><h1 className="text-2xl font-bold">Daily Reports</h1><p className="text-sm text-slate-500">Your submitted work history</p></div><Link href="/daily-reports/new" className="rounded-lg bg-[#316fea] px-4 py-2.5 text-sm font-semibold text-white">New report</Link></div>
 <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="p-4">Work date</th><th>Status</th><th>Tasks</th><th>Submitted</th></tr></thead><tbody>{reports.map(r=><tr key={r._id} className="border-t border-slate-100"><td className="p-4 font-medium">{new Date(r.workDate).toLocaleDateString("en-IN")}</td><td><span className={`rounded-full px-2 py-1 text-xs ${r.status==="SUBMITTED"?"bg-green-100 text-green-700":"bg-orange-100 text-orange-700"}`}>{r.status}</span></td><td>{r.entries?.length||0}</td><td>{r.submittedAt?new Date(r.submittedAt).toLocaleString("en-IN"):"—"}</td></tr>)}</tbody></table>{reports.length===0&&<div className="p-10 text-center text-slate-500">No reports yet.</div>}</div></AppShell>
}
