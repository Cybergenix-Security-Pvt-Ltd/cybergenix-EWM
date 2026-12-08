"use client";

import { useCallback, useEffect, useState } from "react";
import AppShell from "../../components/AppShell";
import { api } from "../../lib/api";

export default function AdminAttendance(){
 const [rows,setRows]=useState<any[]>([]);
 const [message,setMessage]=useState("");
 const [month,setMonth]=useState("");
 const [page,setPage]=useState(1);
 const [pages,setPages]=useState(1);
 const localTime=(value:string|undefined)=>{if(!value)return "";const date=new Date(value);return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)};
 const load=useCallback(async(targetPage=page,targetMonth=month)=>{const result=await api(`/attendance?limit=50&page=${targetPage}${targetMonth?`&month=${encodeURIComponent(targetMonth)}`:""}`);setPages(result.pages||1);setRows(result.attendance.map((row:any)=>({...row,checkInLocal:localTime(row.checkIn),checkOutLocal:localTime(row.checkOut)})))},[page,month]);
 useEffect(()=>{load().catch(()=>{})},[load]);
 async function save(row:any){
  setMessage("");
  try{
   const correctionReason=window.prompt("Enter the reason for this attendance correction:");
   if(!correctionReason?.trim())return;
   await api(`/attendance/${row._id}`,{method:"PATCH",body:JSON.stringify({workLocation:row.workLocation,status:row.status,checkIn:row.checkInLocal?new Date(row.checkInLocal).toISOString():null,checkOut:row.checkOutLocal?new Date(row.checkOutLocal).toISOString():null,correctionReason})});
   setMessage("Attendance correction saved and audited.");
   await load();
  }catch(reason){setMessage(reason instanceof Error?reason.message:"Unable to update attendance.")}
 }
 return <AppShell><div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-bold">Attendance management</h1><p className="text-sm text-slate-500">View and correct remote attendance records.</p></div><label className="text-sm font-semibold">Filter month<input type="month" className="ml-3 rounded-lg border px-3 py-2 font-normal" value={month} onChange={e=>{setMonth(e.target.value);setPage(1)}}/></label></div>{message&&<p role="status" className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">{message}</p>}<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="p-4">Employee</th><th>Date</th><th>Check-in</th><th>Check-out</th><th>Hours</th><th>Work location</th><th>Status</th><th>Correction</th></tr></thead><tbody>{rows.map(row=><tr key={row._id} className="border-t"><td className="p-4 font-medium">{row.employee?.name||"Employee"}<div className="text-xs text-slate-400">{row.employee?.employeeId}</div></td><td>{row.date}</td><td><input aria-label="Correct check-in time" type="datetime-local" className="w-44 rounded border p-1" value={row.checkInLocal||""} onChange={e=>setRows(current=>current.map(item=>item._id===row._id?{...item,checkInLocal:e.target.value}:item))}/></td><td><input aria-label="Correct check-out time" type="datetime-local" className="w-44 rounded border p-1" value={row.checkOutLocal||""} onChange={e=>setRows(current=>current.map(item=>item._id===row._id?{...item,checkOutLocal:e.target.value}:item))}/></td><td>{Math.floor((row.workingMinutes||0)/60)}h {Math.round((row.workingMinutes||0)%60)}m</td><td><select aria-label="Work location" className="rounded border p-1" value={row.workLocation||"WORK_FROM_HOME"} onChange={e=>setRows(current=>current.map(item=>item._id===row._id?{...item,workLocation:e.target.value}:item))}><option value="WORK_FROM_HOME">Work From Home</option><option value="HYBRID">Hybrid</option><option value="OFFICE">Office</option></select></td><td><select aria-label="Attendance status" className="rounded border p-1" value={row.status} onChange={e=>setRows(current=>current.map(item=>item._id===row._id?{...item,status:e.target.value}:item))}><option value="FULL_DAY">Full day</option><option value="HALF_DAY">Half day</option><option value="ABSENT">Absent</option><option value="LEAVE">Leave</option><option value="WEEKEND">Weekend</option></select></td><td><button onClick={()=>save(row)} className="rounded border px-2 py-1 text-xs hover:border-[#316fea]">Save</button></td></tr>)}</tbody></table>{rows.length===0&&<div className="p-10 text-center text-slate-500">No attendance records found.</div>}</div><div className="mt-4 flex items-center justify-end gap-3 text-sm"><button disabled={page<=1} onClick={()=>setPage(value=>Math.max(1,value-1))} className="rounded border px-3 py-1.5 disabled:opacity-40">Previous</button><span>Page {page} of {pages}</span><button disabled={page>=pages} onClick={()=>setPage(value=>Math.min(pages,value+1))} className="rounded border px-3 py-1.5 disabled:opacity-40">Next</button></div></AppShell>
}
