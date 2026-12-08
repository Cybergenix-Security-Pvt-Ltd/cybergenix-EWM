"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";
export default function ApplyLeave(){
 const router=useRouter(); const [form,setForm]=useState({category:"CASUAL",startDate:"",endDate:"",reason:""});
 async function submit(e:React.FormEvent){e.preventDefault();try{await api("/leaves",{method:"POST",body:JSON.stringify(form)});router.push("/leaves")}catch(e:any){alert(e.message)}}
 return <AppShell><h1 className="mb-6 text-2xl font-bold">Apply for Leave</h1><form onSubmit={submit} className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6"><div className="grid gap-5 md:grid-cols-3"><label className="text-sm font-semibold">Category<select className="mt-2 w-full rounded-lg border p-3" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option>CASUAL</option><option>SICK</option><option>EARNED</option><option>UNPAID</option><option>OTHER</option></select></label><label className="text-sm font-semibold">Start date<input type="date" required className="mt-2 w-full rounded-lg border p-3" value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})}/></label><label className="text-sm font-semibold">End date<input type="date" required className="mt-2 w-full rounded-lg border p-3" value={form.endDate} onChange={e=>setForm({...form,endDate:e.target.value})}/></label></div><label className="mt-5 block text-sm font-semibold">Reason<textarea required className="mt-2 h-24 w-full rounded-lg border p-3" value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></label><button className="mt-5 rounded-lg bg-[#316fea] px-5 py-3 text-sm font-semibold text-white">Submit application</button></form></AppShell>
}
