"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../lib/api";

export default function PasswordForm({ firstLogin = false }: { firstLogin?: boolean }) {
  const router = useRouter();
  const [values,setValues] = useState({currentPassword:"",newPassword:"",confirmPassword:""});
  const [error,setError] = useState("");
  const [success,setSuccess] = useState("");
  const [saving,setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (values.newPassword !== values.confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    setSaving(true);
    try {
      const result = await api("/auth/change-password", { method:"POST", body:JSON.stringify(values) });
      setSuccess("Password changed successfully.");
      setValues({currentPassword:"",newPassword:"",confirmPassword:""});
      window.setTimeout(() => {
        const role = result.user?.role;
        router.replace(firstLogin && ["SUPER_ADMIN","ADMIN_HR"].includes(role) ? "/admin/dashboard" : "/dashboard");
      }, 700);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to change password.");
    } finally {
      setSaving(false);
    }
  }

  return <main className="grid min-h-screen place-items-center bg-[#f7f9fc] p-5">
    <form onSubmit={submit} className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-sm">
      <div className="mb-2 text-sm font-bold uppercase tracking-wide text-[#316fea]">Cybergenix EWM · Security</div>
      <h1 className="text-2xl font-bold">{firstLogin ? "Set a new password" : "Change password"}</h1>
      <p className="mt-2 mb-6 text-sm text-slate-500">{firstLogin ? "A password update is required before you can access your workspace." : "Verify your current password before choosing a new one."}</p>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{success}</p>}
      <label className="mb-4 block text-sm font-semibold">Current password
        <input required autoComplete="current-password" type="password" className="mt-2 w-full rounded-lg border p-3" value={values.currentPassword} onChange={e=>setValues({...values,currentPassword:e.target.value})}/>
      </label>
      <label className="mb-4 block text-sm font-semibold">New password
        <input required autoComplete="new-password" type="password" className="mt-2 w-full rounded-lg border p-3" value={values.newPassword} onChange={e=>setValues({...values,newPassword:e.target.value})}/>
      </label>
      <label className="block text-sm font-semibold">Confirm new password
        <input required autoComplete="new-password" type="password" className="mt-2 w-full rounded-lg border p-3" value={values.confirmPassword} onChange={e=>setValues({...values,confirmPassword:e.target.value})}/>
      </label>
      <p className="mt-3 text-xs leading-5 text-slate-500">Use at least 12 characters with uppercase and lowercase letters, a number, and a symbol. Your current password cannot be reused.</p>
      <button disabled={saving} className="mt-6 w-full rounded-lg bg-[#316fea] py-3 font-semibold text-white disabled:opacity-60">{saving ? "Updating…" : "Update password"}</button>
      {!firstLogin && <a href="/dashboard" className="mt-4 block text-center text-sm text-slate-500">Cancel</a>}
    </form>
  </main>;
}
