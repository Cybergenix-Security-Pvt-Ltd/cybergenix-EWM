"use client";
import { useEffect,useState } from "react";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";
export default function Announcements(){
 const [items,setItems]=useState<any[]>([]);
 useEffect(()=>{api("/announcements").then(d=>setItems(d.announcements)).catch(()=>{})},[]);
 return <AppShell><h1 className="mb-6 text-2xl font-bold">Announcements</h1><div className="grid gap-4">{items.map(a=><article key={a._id} className="rounded-xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold">{a.title}</h2><p className="mt-2 text-sm text-slate-600">{a.body}</p><div className="mt-4 text-xs text-slate-400">{new Date(a.createdAt).toLocaleString("en-IN")}</div></article>)}</div>{items.length===0&&<div className="rounded-xl border border-dashed p-10 text-center text-slate-500">No announcements.</div>}</AppShell>
}
