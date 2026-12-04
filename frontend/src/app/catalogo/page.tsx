"use client";

/**
 * Ruta Dedicada Next.js App Router: /catalogo
 * Protegida por AuthProvider + SsoModuleGuard; expone el Centro de Catálogo Global.
 */
import React from "react";
import { AuthProvider } from "@/presentation/context/AuthContext";
import { SsoModuleGuard } from "@/presentation/components/auth/SsoModuleGuard";
import { CatalogPageShell } from "@/presentation/components/catalog-page/CatalogPageShell";

export default function CatalogoPage() {
  return (
    <AuthProvider>
      <SsoModuleGuard loadingLabel="CARGANDO CATÁLOGO GLOBAL CCTV...">
        <CatalogPageShell />
      </SsoModuleGuard>
    </AuthProvider>
  );
}
