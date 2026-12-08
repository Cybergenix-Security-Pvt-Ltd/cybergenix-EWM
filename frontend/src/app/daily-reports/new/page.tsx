"use client";
import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";
export default function NewReport(){
 const router=useRouter(); const [projects,setProjects]=useState<any[]>([]);
 const [entry,setEntry]=useState<any>({taskTitle:"",workDescription:"",status:"IN_PROGRESS",completionPercentage:50,incompleteReason:"",tomorrowPlan:"",project:""});
 useEffect(()=>{api("/projects").then(d=>setProjects(d.projects)).catch(()=>{})},[]);
 async function save(status:"DRAFT"|"SUBMITTED"){
  try{
   await api("/daily-reports",{method:"POST",body:JSON.stringify({workDate:new Date().toISOString().slice(0,10),status,entries:[entry]})});
   router.push("/daily-reports");
  }catch(e:any){alert(e.message)}
 }
 return <AppShell><h1 className="mb-6 text-2xl font-bold">Submit Daily Report</h1><div className="max-w-3xl rounded-xl border border-slate-200 bg-white p-6">
  <div className="grid gap-5 md:grid-cols-2"><label className="text-sm font-semibold">Project<select className="mt-2 w-full rounded-lg border p-3" value={entry.project} onChange={e=>setEntry({...entry,project:e.target.value})}><option value="">Select project</option>{projects.map(p=><option key={p._id} value={p._id}>{p.name}</option>)}</select></label><label className="text-sm font-semibold">Task title<input className="mt-2 w-full rounded-lg border p-3" value={entry.taskTitle} onChange={e=>setEntry({...entry,taskTitle:e.target.value})}/></label></div>
  <label className="mt-5 block text-sm font-semibold">Work description<textarea className="mt-2 h-24 w-full rounded-lg border p-3" value={entry.workDescription} onChange={e=>setEntry({...entry,workDescription:e.target.value})}/></label>
  <div className="mt-5 grid gap-5 md:grid-cols-2"><label className="text-sm font-semibold">Status<select className="mt-2 w-full rounded-lg border p-3" value={entry.status} onChange={e=>setEntry({...entry,status:e.target.value})}><option>COMPLETED</option><option>IN_PROGRESS</option><option>PENDING</option><option>BLOCKED</option></select></label><label className="text-sm font-semibold">Completion %<input type="number" min="0" max="100" className="mt-2 w-full rounded-lg border p-3" value={entry.completionPercentage} onChange={e=>setEntry({...entry,completionPercentage:Number(e.target.value)})}/></label></div>
  {entry.status!=="COMPLETED"&&<label className="mt-5 block text-sm font-semibold">Reason for incomplete work *<textarea required className="mt-2 h-20 w-full rounded-lg border p-3" value={entry.incompleteReason} onChange={e=>setEntry({...entry,incompleteReason:e.target.value})}/></label>}
  <label className="mt-5 block text-sm font-semibold">Tomorrow's plan<textarea className="mt-2 h-20 w-full rounded-lg border p-3" value={entry.tomorrowPlan} onChange={e=>setEntry({...entry,tomorrowPlan:e.target.value})}/></label>
  <div className="mt-6 flex gap-3"><button onClick={()=>save("DRAFT")} className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold">Save draft</button><button onClick={()=>save("SUBMITTED")} className="rounded-lg bg-[#316fea] px-5 py-2.5 text-sm font-semibold text-white">Submit report</button></div>
 </div></AppShell>
}
