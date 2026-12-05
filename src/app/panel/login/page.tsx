import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Panel girişi" };

export default function LoginPage() {
  return (
    <main className="grid flex-1 place-items-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold">Salon paneli</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Randevularınızı yönetmek için giriş yapın.</p>
        <LoginForm />
      </div>
    </main>
  );
}
