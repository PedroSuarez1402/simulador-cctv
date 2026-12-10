import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").trim().replace(/\/+$/, "");
const normalizedBasePath = rawBasePath
  ? rawBasePath.startsWith("/")
    ? rawBasePath
    : `/${rawBasePath}`
  : undefined;

/** @type {(phase: string) => import('next').NextConfig} */
export default function nextConfig(phase) {
  return {
    reactStrictMode: true,
    basePath: normalizedBasePath,
    images: {
      unoptimized: true,
    },
    // Aísla la caché de desarrollo (.next-dev) del build de producción (.next)
    // para que ejecutar `next build` nunca rompa los assets CSS/JS de `next dev` en vivo.
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  };
}
