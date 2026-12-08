"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [error,setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try {
      const data = await api("/auth/login",{method:"POST",body:JSON.stringify({email,password})});
      if (data.user.mustChangePassword) router.replace("/change-password");
      else if (["SUPER_ADMIN","ADMIN_HR"].includes(data.user.role)) router.replace("/admin/dashboard");
      else router.replace("/dashboard");
    } catch (e: any) {
      if (e.code === "PENDING_APPROVAL") router.replace("/approval-pending");
      else if (e.code === "ACCOUNT_REJECTED") router.replace("/account-rejected");
      else setError(e.message);
    }
  }
  return (
    <main className="min-h-screen grid lg:grid-cols-[1fr_480px] bg-white">
      <section className="hidden lg:flex flex-col justify-between bg-[#111b33] p-12 text-white">
        <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-lg bg-[#316fea] text-xl font-bold">C</div><div><div className="font-bold">CYBERGENIX</div><div className="text-sm text-slate-400">Employee & Workplace Management</div></div></div>
        <div className="max-w-xl"><h1 className="text-5xl font-semibold leading-tight">One place for work,<br/>people and progress.</h1><p className="mt-5 text-slate-300">A secure workspace for reports, projects, attendance and collaboration.</p></div>
        <div className="text-xs text-slate-500">CYBERGENIX-EWM · Internal Company Portal</div>
      </section>
      <section className="grid place-items-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm">
          <h2 className="text-3xl font-bold text-[#17233c]">Welcome back</h2><p className="mt-2 mb-8 text-sm text-slate-500">Sign in to your company account</p>
          {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          <label className="block text-sm font-semibold text-slate-700">Email address</label>
          <input type="email" required value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 mb-5 w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-[#316fea]"/>
          <label className="block text-sm font-semibold text-slate-700">Password</label>
          <input type="password" required value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-[#316fea]"/>
          <button className="mt-6 w-full rounded-lg bg-[#316fea] py-3 font-semibold text-white hover:bg-[#245bd1]">Sign in</button>
          <div className="mt-5 text-center"><a href="/forgot-password" className="text-sm font-medium text-[#316fea]">Need to reset your password?</a></div>
          <div className="mt-4 text-center text-sm text-slate-500">New employee? <a href="/register" className="font-semibold text-[#316fea]">Create account</a></div>
        </form>
      </section>
    </main>
  );
}
