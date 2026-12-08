"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../lib/api";

export default function RegisterPage(){
 const router=useRouter();
 const [form,setForm]=useState({fullName:"",email:"",password:"",confirmPassword:"",phoneNumber:""});
 const [error,setError]=useState("");
 const [saving,setSaving]=useState(false);
 async function submit(event:React.FormEvent){
  event.preventDefault();setError("");
  if(!form.email.toLowerCase().endsWith("@cybergenix.com")){setError("Use your official @cybergenix.com email address.");return}
  if(form.password!==form.confirmPassword){setError("Passwords do not match.");return}
  setSaving(true);
  try{
   await api("/auth/register",{method:"POST",body:JSON.stringify(form)});
   router.replace("/approval-pending");
  }catch(reason){setError(reason instanceof Error?reason.message:"Registration failed.")}
  finally{setSaving(false)}
 }
 return <main className="grid min-h-screen place-items-center bg-[#f7f9fc] p-5"><form onSubmit={submit} className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
  <div className="text-sm font-bold tracking-wide text-[#316fea]">CYBERGENIX-EWM</div>
  <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Create your employee account</h1>
  <p className="mt-2 mb-6 text-slate-600">Register with your official company email. A Super Admin will independently verify your identity and approve access.</p>
  {error&&<p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">{error}</p>}
  <div className="grid gap-4 sm:grid-cols-2">
   <label className="text-sm font-semibold text-slate-800">Full name<input required minLength={2} maxLength={120} autoComplete="name" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" value={form.fullName} onChange={e=>setForm({...form,fullName:e.target.value})}/></label>
   <label className="text-sm font-semibold text-slate-800">Phone number<input required type="tel" minLength={7} maxLength={24} autoComplete="tel" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" value={form.phoneNumber} onChange={e=>setForm({...form,phoneNumber:e.target.value})}/></label>
   <label className="text-sm font-semibold text-slate-800 sm:col-span-2">Official company email<input required type="email" autoComplete="email" placeholder="name@cybergenix.com" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
   <label className="text-sm font-semibold text-slate-800">Password<input required type="password" autoComplete="new-password" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
   <label className="text-sm font-semibold text-slate-800">Confirm password<input required type="password" autoComplete="new-password" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3" value={form.confirmPassword} onChange={e=>setForm({...form,confirmPassword:e.target.value})}/></label>
  </div>
  <p className="mt-3 text-xs leading-5 text-slate-600">Password must be at least 12 characters with uppercase and lowercase letters, a number, and a symbol.</p>
  <button disabled={saving} className="mt-6 w-full rounded-lg bg-[#245bd1] py-3 font-semibold text-white hover:bg-[#184cb9] disabled:opacity-60">{saving?"Creating account…":"Register"}</button>
  <p className="mt-5 text-center text-sm text-slate-600">Already registered? <a href="/login" className="font-semibold text-[#174db9] underline">Sign in</a></p>
 </form></main>
}
