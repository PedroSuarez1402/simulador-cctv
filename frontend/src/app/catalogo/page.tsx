"use client";

/**
 * Ruta Dedicada Next.js App Router: /catalogo
 * Protegida por AuthProvider; expone el Centro de Catálogo Global (Cámaras CCTV y Objetos 3D .glb).
 */
import React from "react";
import { ShieldCheck } from "lucide-react";
import { AuthProvider, useAuth } from "@/presentation/context/AuthContext";
import { LoginPage } from "@/presentation/components/auth/LoginPage";
import { SetPasswordModal } from "@/presentation/components/auth/SetPasswordModal";
import { CatalogPageShell } from "@/presentation/components/catalog-page/CatalogPageShell";

function CatalogProtectedContent() {
  const { isAuthenticated, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#090d16] text-white">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-sky-500/20 border-t-sky-400 animate-spin" />
          <ShieldCheck className="h-7 w-7 text-sky-400 animate-pulse" />
        </div>
        <p className="mt-4 text-sm font-mono tracking-wider text-sky-300">
          CARGANDO CATÁLOGO GLOBAL CCTV...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <>
      <CatalogPageShell />
      <SetPasswordModal />
    </>
  );
}

export default function CatalogoPage() {
  return (
    <AuthProvider>
      <CatalogProtectedContent />
    </AuthProvider>
  );
}
