"use client";

import { AuthProvider, useAuth } from "@/presentation/context/AuthContext";
import { LoginPage } from "@/presentation/components/auth/LoginPage";
import { SetPasswordModal } from "@/presentation/components/auth/SetPasswordModal";
import { SimulatorWorkspace } from "@/presentation/components/SimulatorWorkspace";
import { ShieldCheck } from "lucide-react";

function RootContent() {
  const { isAuthenticated, initializing, user } = useAuth();

  if (initializing) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#090d16] text-white">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-sky-500/20 border-t-sky-400 animate-spin" />
          <ShieldCheck className="h-7 w-7 text-sky-400 animate-pulse" />
        </div>
        <p className="mt-4 text-sm font-mono tracking-wider text-sky-300">
          INICIALIZANDO SIMULADOR CCTV...
        </p>
        <span className="mt-1 text-xs text-slate-500 font-sans">
          Verificando credenciales corporativas Grupo ANS
        </span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <>
      <SimulatorWorkspace key={user ? String(user.id) : "guest"} />
      <SetPasswordModal />
    </>
  );
}

export default function HomePage() {
  return (
    <AuthProvider>
      <RootContent />
    </AuthProvider>
  );
}
