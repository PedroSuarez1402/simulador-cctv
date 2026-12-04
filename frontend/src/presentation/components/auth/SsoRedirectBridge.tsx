"use client";

/**
 * Capa de Presentación - Auth: SsoRedirectBridge
 * Responsabilidad Única (SRP): Redirigir automáticamente al Portal SSO Central (`ans-core`)
 * cuando el usuario no tiene sesión activa, evitando formularios de doble login.
 */
import React, { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowRight, ShieldCheck } from "lucide-react";
import {
  buildPortalLoginRedirectUrl,
  withBasePath,
} from "@/infrastructure/config/appPaths";
import { Button } from "@/presentation/components/ui";

export const SsoRedirectBridge: React.FC = () => {
  const [portalLoginUrl, setPortalLoginUrl] = useState<string>("");

  useEffect(() => {
    const targetUrl = buildPortalLoginRedirectUrl();
    setPortalLoginUrl(targetUrl);
    window.location.replace(targetUrl);
  }, []);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-100 p-4 font-sans text-slate-800">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-lg">
        <div className="mx-auto mb-4 flex h-14 w-16 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 shadow-2xs">
          <Image
            src={withBasePath("/ans-logo.png")}
            alt="Logo Grupo ANS"
            width={48}
            height={48}
            className="h-full w-full object-contain"
          />
        </div>

        <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-[11px] font-semibold text-[#005BAA] border border-sky-100">
          <ShieldCheck className="h-3.5 w-3.5" />
          SSO Central Suite ANS
        </div>

        <h1 className="text-lg font-bold text-slate-900">
          Redirigiendo al Portal de Acceso...
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
          La autenticación del Simulador CCTV está centralizada en la Suite ANS.
          En un momento serás dirigido al inicio de sesión corporativo.
        </p>

        <div className="mt-5 flex justify-center">
          <Button
            variant="primary"
            size="md"
            icon={<ArrowRight className="h-4 w-4" />}
            iconPosition="right"
            onClick={() => {
              const target = portalLoginUrl || buildPortalLoginRedirectUrl();
              window.location.href = target;
            }}
          >
            Ir al Login Suite ANS
          </Button>
        </div>
      </div>
    </div>
  );
};
