import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/** @type {(phase: string) => import('next').NextConfig} */
export default function nextConfig(phase) {
  return {
    reactStrictMode: true,
    // Aísla la caché de desarrollo (.next-dev) del build de producción (.next)
    // para que ejecutar `next build` nunca rompa los assets CSS/JS de `next dev` en vivo.
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  };
}
