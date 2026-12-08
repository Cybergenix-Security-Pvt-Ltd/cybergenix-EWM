"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";
import { CheckCircle2, Clock3, CircleAlert, ListTodo, FolderKanban, CalendarCheck } from "lucide-react";

export default function Dashboard() {
  const [data,setData]=useState<any>(null);
  const [me,setMe]=useState<any>(null);
  const [today,setToday]=useState("");
  const [liveTime,setLiveTime]=useState("");
  const [greeting,setGreeting]=useState("Hello");
  useEffect(()=>{
    const updateTimeLabels=()=>{
      const now=new Date();
      const hour=Number(new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"numeric",hourCycle:"h23"}).format(now));
      setGreeting(hour>=5&&hour<12?"Good morning":hour>=12&&hour<17?"Good afternoon":hour>=17&&hour<21?"Good evening":"Good night");
      setToday(new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(now));
      setLiveTime(`${new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h12"}).format(now)} IST`);
    };
    updateTimeLabels();
    const timer=window.setInterval(updateTimeLabels,1_000);
    api("/dashboard").then(setData).catch(()=>{});
    api("/auth/me").then(d=>setMe(d.user)).catch(()=>{});
    return ()=>window.clearInterval(timer);
  },[]);
  async function checkIn(){ await api("/attendance/check-in",{method:"POST"}); setData(await api("/dashboard")); }
  const taskCards=[
    ["Total Tasks","total","bg-blue-50 text-blue-700",ListTodo],
    ["Completed","completed","bg-green-50 text-green-700",CheckCircle2],
    ["In Progress","inProgress","bg-orange-50 text-orange-700",Clock3],
    ["Overdue","overdue","bg-red-50 text-red-700",CircleAlert]
  ] as const;
  const workLocationLabel=data?.workLocation==="HYBRID"?"Hybrid":data?.workLocation==="OFFICE"?"Office":"Work From Home";
  return <AppShell>
    <div className="mb-7"><h1 className="text-2xl font-bold tracking-tight text-slate-900">{greeting}, {me?.name?.split(" ")[0] || "Employee"}</h1><p className="mt-1 text-sm font-medium text-slate-600">{today}{liveTime&&` · ${liveTime}`}</p></div>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {taskCards.map(([label,key,color,Icon]) => <div key={key} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className={`mb-4 grid h-10 w-10 place-items-center rounded-lg ${color}`}><Icon size={20}/></div><div className="text-2xl font-bold">{data?.tasks?.[key] ?? 0}</div><div className="mt-1 text-sm text-slate-500">{label}</div></div>)}
    </div>
    <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5 flex items-center justify-between"><h2 className="font-bold">Quick actions</h2></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button onClick={checkIn} disabled={Boolean(data?.attendance?.checkIn)} className="rounded-lg border border-slate-200 p-4 text-left hover:border-[#316fea] disabled:cursor-default"><CalendarCheck className="mb-3 text-[#316fea]" size={20}/><div className="font-semibold">Mark Attendance</div><div className="mt-1 text-xs text-slate-500">{workLocationLabel} · {data?.attendance?.checkIn?`Checked in at ${new Date(data.attendance.checkIn).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}`:"Check in remotely"}</div></button>
          <Link href="/daily-reports/new" className="rounded-lg border border-slate-200 p-4 hover:border-[#316fea]"><ListTodo className="mb-3 text-[#316fea]" size={20}/><div className="font-semibold">Submit Daily Report</div><div className="mt-1 text-xs text-slate-500">{data?.reportStatus==="SUBMITTED"?"Submitted":"Action required"}</div></Link>
          <Link href="/my-tasks" className="rounded-lg border border-slate-200 p-4 hover:border-[#316fea]"><CheckCircle2 className="mb-3 text-[#316fea]" size={20}/><div className="font-semibold">View My Tasks</div></Link>
          <Link href="/projects" className="rounded-lg border border-slate-200 p-4 hover:border-[#316fea]"><FolderKanban className="mb-3 text-[#316fea]" size={20}/><div className="font-semibold">Open Projects</div></Link>
          <Link href="/leaves/apply" className="rounded-lg border border-slate-200 p-4 hover:border-[#316fea]"><CalendarCheck className="mb-3 text-[#316fea]" size={20}/><div className="font-semibold">Apply for Leave</div></Link>
          <Link href="/chat" className="rounded-lg border border-slate-200 p-4 hover:border-[#316fea]"><Clock3 className="mb-3 text-[#316fea]" size={20}/><div className="font-semibold">Open Team Chat</div></Link>
        </div>
      </section>
      <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-bold">Notifications</h2><div className="mt-4 space-y-3">{data?.notifications?.length ? data.notifications.map((n:any)=><div key={n._id} className="border-b border-slate-100 pb-3"><div className="text-sm font-semibold">{n.title}</div><div className="mt-1 text-xs text-slate-500">{n.message}</div></div>):<p className="text-sm text-slate-500">You're all caught up.</p>}</div></aside>
    </div>
  </AppShell>;
}
