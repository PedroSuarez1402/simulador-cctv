import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Simulador CCTV — Diseño Óptico 2D/3D & DORI",
  description:
    "Aplicación clean-room para diseño de videovigilancia CCTV, zonas DORI IEC 62676-4, puntos ciegos 2D, vista POV 3D con modelos .glb y exportación PDF/Word.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased">{children}</body>
    </html>
  );
}
