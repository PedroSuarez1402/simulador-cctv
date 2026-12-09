"use client";

import { AuthProvider } from "@/presentation/context/AuthContext";
import { DetachedViewportShell } from "@/presentation/components/workspace-layout/DetachedViewportShell";

export default function Detached3DPage() {
  return (
    <AuthProvider>
      <DetachedViewportShell />
    </AuthProvider>
  );
}
