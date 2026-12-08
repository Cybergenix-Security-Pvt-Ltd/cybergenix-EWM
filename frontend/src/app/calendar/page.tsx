"use client";
import { useEffect,useState } from "react";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";
export default function Calendar(){
 const [events,setEvents]=useState<any[]>([]);
 useEffect(()=>{api("/events").then(d=>setEvents(d.events)).catch(()=>{})},[]);
 return <AppShell><h1 className="mb-6 text-2xl font-bold">Company Calendar</h1><div className="rounded-xl border border-slate-200 bg-white p-6"><div className="grid gap-3">{events.map(e=><div key={e._id} className="flex items-center justify-between border-b pb-3"><div><div className="font-semibold">{e.title}</div><div className="text-xs text-slate-500">{e.type}</div></div><div className="text-sm text-slate-500">{new Date(e.start).toLocaleString("en-IN")}</div></div>)}</div>{events.length===0&&<div className="text-center text-slate-500">No scheduled events.</div>}</div></AppShell>
}
