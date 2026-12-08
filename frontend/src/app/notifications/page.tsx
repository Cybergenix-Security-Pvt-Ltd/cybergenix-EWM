"use client";
import { useEffect,useState } from "react";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";
export default function Notifications(){
 const [items,setItems]=useState<any[]>([]);
 useEffect(()=>{api("/notifications").then(d=>setItems(d.notifications)).catch(()=>{})},[]);
 async function readAll(){await api("/notifications/read-all",{method:"POST"});setItems(i=>i.map(n=>({...n,read:true})));}
 return <AppShell><div className="mb-6 flex justify-between"><h1 className="text-2xl font-bold">Notifications</h1><button onClick={readAll} className="text-sm font-semibold text-[#316fea]">Mark all as read</button></div><div className="rounded-xl border border-slate-200 bg-white">{items.map(n=><a href={n.link||"#"} key={n._id} className={`block border-b p-5 ${n.read?"":"bg-blue-50/40"}`}><div className="font-semibold">{n.title}</div><p className="mt-1 text-sm text-slate-500">{n.message}</p></a>)}{items.length===0&&<div className="p-10 text-center text-slate-500">No notifications.</div>}</div></AppShell>
}
