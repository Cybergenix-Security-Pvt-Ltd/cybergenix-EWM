export default function ForgotPasswordPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
      <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Password reset</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Password resets are handled by a Super Admin. Contact your company administrator to set a temporary password; you will be required to change it at your next sign-in.
        </p>
        <a href="/login" className="mt-6 inline-block rounded-lg bg-[#316fea] px-5 py-3 text-sm font-semibold text-white">Back to sign in</a>
      </section>
    </main>
  );
}
