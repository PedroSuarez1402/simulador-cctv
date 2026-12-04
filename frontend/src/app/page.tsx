"use client";

import { AuthProvider, useAuth } from "@/presentation/context/AuthContext";
import { SsoModuleGuard } from "@/presentation/components/auth/SsoModuleGuard";
import { SimulatorWorkspace } from "@/presentation/components/SimulatorWorkspace";

function RootContent() {
  const { user } = useAuth();

  return (
    <SsoModuleGuard loadingLabel="INICIALIZANDO SIMULADOR CCTV...">
      <SimulatorWorkspace key={user ? String(user.id) : "guest"} />
    </SsoModuleGuard>
  );
}

export default function HomePage() {
  return (
    <AuthProvider>
      <RootContent />
    </AuthProvider>
  );
}
