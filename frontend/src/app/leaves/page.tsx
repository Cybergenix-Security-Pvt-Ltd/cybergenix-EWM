"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";
export default function Leaves(){
 const [leaves,setLeaves]=useState<any[]>([]);
 useEffect(()=>{api("/leaves").then(d=>setLeaves(d.leaves)).catch(()=>{})},[]);
 return <AppShell><div className="mb-6 flex justify-between"><div><h1 className="text-2xl font-bold">Leave Management</h1><p className="text-sm text-slate-500">Applications and approval status</p></div><Link href="/leaves/apply" className="rounded-lg bg-[#316fea] px-4 py-2.5 text-sm font-semibold text-white">Apply for leave</Link></div><div className="grid gap-4">{leaves.map(l=><article key={l._id} className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex justify-between"><div><h2 className="font-semibold">{l.category} Leave</h2><p className="mt-1 text-sm text-slate-500">{new Date(l.startDate).toLocaleDateString("en-IN")} – {new Date(l.endDate).toLocaleDateString("en-IN")}</p></div><span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">{l.status}</span></div><p className="mt-3 text-sm">{l.reason}</p></article>)}</div>{leaves.length===0&&<div className="rounded-xl border border-dashed p-10 text-center text-slate-500">No leave applications.</div>}</AppShell>
}
