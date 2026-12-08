"use client";
import Link from "next/link";
import AppShell from "../components/AppShell";
export default function Settings(){
 return <AppShell><h1 className="mb-6 text-2xl font-bold">Settings</h1><section className="max-w-lg rounded-xl border border-slate-200 bg-white p-6"><h2 className="font-bold">Account security</h2><p className="mt-2 text-sm text-slate-500">Manage your password and sign-in security from your profile.</p><Link href="/my-profile/security" className="mt-4 inline-block rounded-lg bg-[#316fea] px-5 py-3 text-sm font-semibold text-white">Change password</Link></section></AppShell>
}
