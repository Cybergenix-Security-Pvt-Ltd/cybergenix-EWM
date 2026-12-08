"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutDashboard, CheckSquare, FileText, FolderKanban, MessageCircle, Clock3, Palmtree, CalendarDays, FolderOpen, Bell, Megaphone, Settings, Menu, Search, LogOut, UserRound, ShieldCheck, Users } from "lucide-react";
import { api } from "../lib/api";

const nav = [
  ["/dashboard","Dashboard",LayoutDashboard],[ "/my-tasks","My Tasks",CheckSquare],[ "/daily-reports","Daily Reports",FileText],
  ["/projects","Projects",FolderKanban],[ "/chat","Chat",MessageCircle],[ "/attendance","Attendance",Clock3],
  ["/leaves","Leave Management",Palmtree],[ "/calendar","Calendar",CalendarDays],[ "/documents","Documents",FolderOpen],
  ["/notifications","Notifications",Bell],[ "/announcements","Announcements",Megaphone],[ "/settings","Settings",Settings]
] as const;
const adminNav = [
  ["/admin/dashboard","Admin Dashboard",LayoutDashboard],
  ["/admin/employees","Employees",Users],
  ["/admin/attendance","Attendance management",ShieldCheck],
  ["/admin/project-work","Project & task oversight",FolderKanban],
  ["/admin/roles","Role management",ShieldCheck]
] as const;

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open,setOpen] = useState(false);
  const [name,setName] = useState("");
  const [role,setRole] = useState("");
  const [ready,setReady] = useState(false);
  useEffect(() => {
    api("/auth/me").then(d => { setName(d.user?.name || ""); setRole(d.user?.role || ""); setReady(true); })
      .catch((error: Error & { code?: string }) => router.replace(error.code === "PASSWORD_CHANGE_REQUIRED" ? "/change-password" : "/login"));
  }, [router]);
  async function logout() { await api("/auth/logout",{method:"POST"}); router.replace("/login"); }
  if (!ready) return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Checking your session…</div>;
  return (
    <div className="min-h-screen bg-[#f7f9fc]">
      <aside className={`fixed z-30 inset-y-0 left-0 flex h-dvh w-[260px] flex-col overflow-hidden bg-[#111b33] text-white transition-transform ${open?"translate-x-0":"-translate-x-full"} lg:translate-x-0`}>
        <div className="flex h-20 shrink-0 items-center px-6 border-b border-white/10">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-[#316fea] font-bold">C</div>
          <div className="ml-3"><div className="font-bold tracking-wide">CYBERGENIX</div><div className="text-xs text-slate-400">EWM Portal</div></div>
        </div>
        <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-3 pb-8">
          {nav.map(([href,label,Icon]) => (
            <Link key={href} href={href} onClick={()=>setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${pathname===href?"bg-[#316fea] text-white":"text-slate-300 hover:bg-white/7"}`}>
              <Icon size={18}/><span>{label}</span>
            </Link>
          ))}
          {["SUPER_ADMIN","ADMIN_HR"].includes(role) && <div className="mt-5 border-t border-white/10 pt-4">
            <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">Administration</div>
            {adminNav.map(([href,label,Icon]) => <Link key={href} href={href} onClick={()=>setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${pathname===href?"bg-[#316fea] text-white":"text-slate-300 hover:bg-white/7"}`}><Icon size={18}/><span>{label}</span></Link>)}
            {role==="SUPER_ADMIN"&&<><Link href="/admin/approvals" onClick={()=>setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${pathname==="/admin/approvals"?"bg-[#316fea] text-white":"text-slate-300 hover:bg-white/7"}`}><Users size={18}/><span>Pending approvals</span></Link><Link href="/admin/documents" onClick={()=>setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${pathname.startsWith("/admin/documents")?"bg-[#316fea] text-white":"text-slate-300 hover:bg-white/7"}`}><FolderOpen size={18}/><span>Document administration</span></Link></>}
          </div>}
        </nav>
      </aside>
      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 h-20 bg-white border-b border-slate-200 flex items-center px-5 lg:px-8">
          <button className="mr-3 lg:hidden" onClick={()=>setOpen(v=>!v)}><Menu/></button>
          <div className="hidden md:flex items-center gap-2 w-72 rounded-lg border border-slate-200 px-3 py-2 text-slate-400"><Search size={17}/><span className="text-sm">Search workspace</span></div>
          <div className="ml-auto flex items-center gap-4">
            <Link href="/notifications" className="relative text-slate-600"><Bell size={20}/><span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500"/></Link>
            <Link href="/chat" className="text-slate-600"><MessageCircle size={20}/></Link>
            <div className="h-8 w-px bg-slate-200"/>
            <Link href="/my-profile" className="text-slate-500 hover:text-[#316fea]" title="My profile"><UserRound size={19}/></Link>
            <div className="text-right hidden sm:block"><div className="text-sm font-semibold">{name || "Employee"}</div><div className="text-xs text-slate-400">{role.replace("_"," ")||"Employee"}</div></div>
            <button onClick={logout} title="Logout" className="text-slate-500 hover:text-red-600"><LogOut size={19}/></button>
          </div>
        </header>
        <main className="p-5 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
