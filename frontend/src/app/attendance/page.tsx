"use client";
import { useEffect,useState } from "react";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";
export default function Attendance(){
 const [rows,setRows]=useState<any[]>([]);
 useEffect(()=>{api("/attendance").then(d=>setRows(d.attendance)).catch(()=>{})},[]);
 async function checkOut(){await api("/attendance/check-out",{method:"POST"});setRows((await api("/attendance")).attendance)}
 return <AppShell><div className="mb-6 flex justify-between"><div><h1 className="text-2xl font-bold">Attendance</h1><p className="text-sm text-slate-500">Remote work attendance · Work From Home</p></div><button onClick={checkOut} className="rounded-lg bg-[#316fea] px-4 py-2.5 text-sm font-semibold text-white">Check out</button></div><div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="p-4">Date</th><th>Work location</th><th>Check-in</th><th>Check-out</th><th>Working hours</th><th>Status</th></tr></thead><tbody>{rows.map(r=><tr key={r._id} className="border-t"><td className="p-4">{r.date}</td><td>{r.workLocation==="WORK_FROM_HOME"||!r.workLocation?"Work From Home":r.workLocation==="HYBRID"?"Hybrid":"Office"}</td><td>{r.checkIn?new Date(r.checkIn).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}):"—"}</td><td>{r.checkOut?new Date(r.checkOut).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}):"—"}</td><td>{Math.floor((r.workingMinutes||0)/60)}h {(r.workingMinutes||0)%60}m</td><td>{r.status}</td></tr>)}</tbody></table>{rows.length===0&&<div className="p-10 text-center text-slate-500">No attendance records.</div>}</div></AppShell>
}
