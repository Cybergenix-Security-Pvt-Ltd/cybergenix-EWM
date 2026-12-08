"use client";
import { useEffect,useState } from "react";
import AppShell from "../components/AppShell";
import { api } from "../lib/api";
import Link from "next/link";
export default function Profile(){
 const [user,setUser]=useState<any>(null);
 useEffect(()=>{api("/auth/me").then(d=>setUser(d.user)).catch(()=>{})},[]);
 return <AppShell><h1 className="mb-6 text-2xl font-bold">My Profile</h1><div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6"><div className="grid h-20 w-20 place-items-center rounded-full bg-[#316fea] text-2xl font-bold text-white">{user?.name?.charAt(0)||"E"}</div><dl className="mt-6 grid gap-4 sm:grid-cols-2"><div><dt className="text-xs text-slate-500">Name</dt><dd className="mt-1 font-semibold">{user?.name||"—"}</dd></div><div><dt className="text-xs text-slate-500">Employee ID</dt><dd className="mt-1 font-semibold">{user?.employeeId||"—"}</dd></div><div><dt className="text-xs text-slate-500">Email</dt><dd className="mt-1 font-semibold">{user?.email||"—"}</dd></div><div><dt className="text-xs text-slate-500">Role</dt><dd className="mt-1 font-semibold">{user?.role||"—"}</dd></div></dl></div><section className="mt-5 max-w-2xl rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Security</h2><p className="mt-1 text-sm text-slate-500">Update your account password. Your existing password is never displayed.</p><Link href="/my-profile/security" className="mt-4 inline-block rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Change password</Link></section></AppShell>
}
