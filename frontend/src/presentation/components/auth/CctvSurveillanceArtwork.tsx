"use client";

/**
 * Capa de Presentación - Auth: CctvSurveillanceArtwork
 * Ilustración vectorial corporativa para el panel izquierdo de la pantalla de inicio de sesión.
 * Utiliza el azul corporativo ANS (#005BAA) como fondo base y representa cobertura óptica
 * DORI 2D/3D, cámara bullet articulada, torre de enlace y cámara domo perimetral.
 */
import React from "react";
import Image from "next/image";
import { withBasePath } from "@/infrastructure/config/appPaths";

export const CctvSurveillanceArtwork: React.FC = () => {
  return (
    <div className="relative w-full h-full flex flex-col justify-between bg-[#005BAA] overflow-hidden select-none">
      {/* =========================================================================
          ILUSTRACIÓN VECTORIAL SVG: Cobertura CCTV 2D/3D, DORI y Cámaras
          ========================================================================= */}
      <div className="absolute inset-0 w-full h-full pointer-events-none">
        <svg
          viewBox="0 0 720 860"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            {/* Fondo Azul Corporativo ANS (#005BAA) con profundidad sutil */}
            <linearGradient id="ans-bg-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#004d92" />
              <stop offset="45%" stopColor="#005BAA" />
              <stop offset="100%" stopColor="#004482" />
            </linearGradient>

            {/* Resplandor ambiental luminoso detrás de la cuadrícula y el haz */}
            <radialGradient id="ans-ambient-glow" cx="52%" cy="44%" r="50%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#0ea5e9" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#005BAA" stopOpacity="0" />
            </radialGradient>

            {/* Patrón de cuadrícula técnica */}
            <pattern id="ans-tech-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="#ffffff"
                strokeWidth="0.7"
                strokeOpacity="0.18"
              />
            </pattern>

            {/* Haz principal volumétrico de la cámara bullet */}
            <linearGradient id="ans-bullet-cone-main" x1="0%" y1="30%" x2="100%" y2="55%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.68" />
              <stop offset="32%" stopColor="#bae6fd" stopOpacity="0.42" />
              <stop offset="72%" stopColor="#7dd3fc" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.06" />
            </linearGradient>

            {/* Haz secundario amplio inferior (detección) */}
            <linearGradient id="ans-bullet-cone-wide" x1="25%" y1="0%" x2="55%" y2="100%">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.3" />
              <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.03" />
            </linearGradient>

            {/* Haz de la cámara domo inferior derecha */}
            <linearGradient id="ans-dome-cone" x1="100%" y1="50%" x2="0%" y2="50%">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.52" />
              <stop offset="48%" stopColor="#7dd3fc" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
            </linearGradient>

            {/* Carcasa metálica de cámara bullet y soportes */}
            <linearGradient id="ans-metal-light" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="45%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>

            <linearGradient id="ans-metal-dark" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e3a5f" />
              <stop offset="50%" stopColor="#47668a" />
              <stop offset="100%" stopColor="#172e4d" />
            </linearGradient>

            {/* Cúpula del domo */}
            <linearGradient id="ans-dome-cap" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="65%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>

            <radialGradient id="ans-dome-glass" cx="38%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#3b5b82" />
              <stop offset="55%" stopColor="#122845" />
              <stop offset="100%" stopColor="#08172b" />
            </radialGradient>

            {/* Resplandor de baliza roja */}
            <radialGradient id="ans-red-beacon-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ff6b6b" stopOpacity="0.95" />
              <stop offset="40%" stopColor="#ef4444" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
            </radialGradient>

            {/* Resplandor del lente cian */}
            <radialGradient id="ans-lens-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
              <stop offset="45%" stopColor="#7dd3fc" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* 1. Fondo base Azul Corporativo ANS y resplandor */}
          <rect width="720" height="860" fill="url(#ans-bg-grad)" />
          <rect width="720" height="860" fill="url(#ans-ambient-glow)" />

          {/* 2. Cuadrícula técnica enmarcada */}
          <g>
            <rect
              x="104"
              y="156"
              width="546"
              height="376"
              fill="url(#ans-tech-grid)"
              stroke="#ffffff"
              strokeWidth="1"
              strokeOpacity="0.28"
            />
            <rect
              x="118"
              y="170"
              width="518"
              height="348"
              stroke="#ffffff"
              strokeWidth="0.7"
              strokeOpacity="0.18"
            />
          </g>

          {/* 3. Torre metálica de telecomunicaciones / mástil derecho */}
          <g stroke="#bae6fd" strokeOpacity="0.42" strokeWidth="1.6" strokeLinecap="round">
            <line x1="612" y1="148" x2="612" y2="198" strokeWidth="2.4" stroke="#e0f2fe" />
            <line x1="608" y1="198" x2="578" y2="528" />
            <line x1="616" y1="198" x2="646" y2="528" />
            <line x1="603" y1="248" x2="621" y2="248" />
            <line x1="598" y1="303" x2="626" y2="303" />
            <line x1="593" y1="361" x2="631" y2="361" />
            <line x1="588" y1="421" x2="636" y2="421" />
            <line x1="582" y1="481" x2="642" y2="481" />

            <line x1="608" y1="198" x2="621" y2="248" strokeWidth="1.2" />
            <line x1="616" y1="198" x2="603" y2="248" strokeWidth="1.2" />
            <line x1="603" y1="248" x2="626" y2="303" strokeWidth="1.2" />
            <line x1="621" y1="248" x2="598" y2="303" strokeWidth="1.2" />
            <line x1="598" y1="303" x2="631" y2="361" strokeWidth="1.2" />
            <line x1="626" y1="303" x2="593" y2="361" strokeWidth="1.2" />
            <line x1="593" y1="361" x2="636" y2="421" strokeWidth="1.2" />
            <line x1="631" y1="361" x2="588" y2="421" strokeWidth="1.2" />
            <line x1="588" y1="421" x2="642" y2="481" strokeWidth="1.2" />
            <line x1="636" y1="421" x2="582" y2="481" strokeWidth="1.2" />
          </g>

          {/* Baliza roja superior de la torre derecha */}
          <g>
            <circle cx="612" cy="142" r="22" fill="url(#ans-red-beacon-glow)" />
            <rect x="607" y="136" width="10" height="12" rx="4" fill="#ef4444" />
            <circle cx="612" cy="140" r="3" fill="#fecaca" />
          </g>

          {/* 4. Colinas azules en capas (terreno inferior armónico con #005BAA) */}
          <path
            d="M 0 548 Q 145 488 310 538 T 595 475 Q 665 458 720 472 L 720 860 L 0 860 Z"
            fill="#004a8c"
          />
          <path
            d="M 0 638 Q 185 585 375 642 T 720 598 L 720 860 L 0 860 Z"
            fill="#003c73"
          />
          <path
            d="M 210 785 Q 430 698 720 715 L 720 860 L 210 860 Z"
            fill="#004684"
          />

          {/* 5. Conos de visión volumétricos de la cámara bullet (DORI) */}
          <g>
            <polygon
              points="244,312 164,532 412,526"
              fill="url(#ans-bullet-cone-wide)"
            />
            <polygon
              points="244,312 612,272 606,450 458,558"
              fill="url(#ans-bullet-cone-main)"
            />

            {/* Bordes del haz */}
            <line
              x1="244"
              y1="312"
              x2="612"
              y2="272"
              stroke="#e0f2fe"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
            <line
              x1="244"
              y1="312"
              x2="458"
              y2="558"
              stroke="#bae6fd"
              strokeOpacity="0.45"
              strokeWidth="1.2"
            />
            <line
              x1="244"
              y1="312"
              x2="164"
              y2="532"
              stroke="#bae6fd"
              strokeOpacity="0.32"
              strokeWidth="1"
              strokeDasharray="4 4"
            />

            {/* Arcos DORI punteados concéntricos */}
            <path
              d="M 358 300 A 120 120 0 0 1 206 420"
              stroke="#ffffff"
              strokeOpacity="0.55"
              strokeWidth="1.4"
              strokeDasharray="5 5"
              fill="none"
            />
            <path
              d="M 484 286 A 242 242 0 0 1 182 502"
              stroke="#e0f2fe"
              strokeOpacity="0.45"
              strokeWidth="1.4"
              strokeDasharray="6 6"
              fill="none"
            />
            <path
              d="M 594 274 A 355 355 0 0 1 162 550"
              stroke="#bae6fd"
              strokeOpacity="0.38"
              strokeWidth="1.3"
              strokeDasharray="7 7"
              fill="none"
            />
          </g>

          {/* 6. Nodos circulares de cobertura / radar */}
          {/* Nodo 1: Superior derecho (sobre la torre) */}
          <g transform="translate(612, 310)">
            <circle r="44" stroke="#e0f2fe" strokeOpacity="0.38" strokeWidth="1.2" strokeDasharray="8 6" />
            <circle r="31" fill="#003a70" fillOpacity="0.9" stroke="#bae6fd" strokeOpacity="0.8" strokeWidth="2" />
            <circle r="22" fill="#004d92" stroke="#7dd3fc" strokeOpacity="0.55" strokeWidth="1.2" />
            <circle r="10" fill="#7dd3fc" />
          </g>

          {/* Nodo 2: Medio derecho */}
          <g transform="translate(604, 452)">
            <circle r="46" stroke="#e0f2fe" strokeOpacity="0.34" strokeWidth="1.2" strokeDasharray="8 6" />
            <circle r="34" fill="#003a70" fillOpacity="0.86" stroke="#bae6fd" strokeOpacity="0.72" strokeWidth="1.6" />
            <circle r="22" stroke="#e0f2fe" strokeOpacity="0.75" strokeWidth="1.5" />
            <circle r="11" fill="#004d92" stroke="#7dd3fc" strokeOpacity="0.9" strokeWidth="1.4" />
          </g>

          {/* Nodo 3: Inferior centro */}
          <g transform="translate(412, 526)">
            <circle r="38" stroke="#e0f2fe" strokeOpacity="0.34" strokeWidth="1.2" strokeDasharray="7 5" />
            <circle r="28" fill="#003a70" fillOpacity="0.86" stroke="#bae6fd" strokeOpacity="0.75" strokeWidth="1.6" />
            <circle r="18" stroke="#e0f2fe" strokeOpacity="0.7" strokeWidth="1.4" />
            <circle r="9" fill="#004d92" stroke="#7dd3fc" strokeOpacity="0.85" strokeWidth="1.2" />
          </g>

          {/* Nodo 4: Inferior izquierdo */}
          <g transform="translate(158, 534)">
            <circle r="42" stroke="#e0f2fe" strokeOpacity="0.34" strokeWidth="1.2" strokeDasharray="7 5" />
            <circle r="30" fill="#003a70" fillOpacity="0.86" stroke="#bae6fd" strokeOpacity="0.72" strokeWidth="1.6" />
            <circle r="19" stroke="#e0f2fe" strokeOpacity="0.7" strokeWidth="1.4" />
            <circle r="10" fill="#004d92" stroke="#7dd3fc" strokeOpacity="0.85" strokeWidth="1.2" />
          </g>

          {/* 7. Poste izquierdo con baliza roja y Cámara Bullet articulada */}
          <g>
            <rect x="6" y="196" width="16" height="368" fill="url(#ans-metal-dark)" />
            <rect x="2" y="190" width="24" height="8" rx="2" fill="#6483a8" />

            <circle cx="14" cy="180" r="24" fill="url(#ans-red-beacon-glow)" />
            <rect x="8" y="172" width="12" height="16" rx="5" fill="#ef4444" />
            <circle cx="14" cy="178" r="3.5" fill="#fecaca" />

            {/* Cable de datos/alimentación curvo */}
            <path
              d="M 88 262 C 52 256, 42 292, 66 326 C 82 349, 86 376, 44 389"
              stroke="#93c5fd"
              strokeOpacity="0.65"
              strokeWidth="3.2"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M 88 270 C 60 268, 54 300, 72 329"
              stroke="#1e3a5f"
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />

            {/* Placa de anclaje en poste y brazo articulado */}
            <rect x="22" y="366" width="14" height="66" rx="4" fill="#6483a8" />
            <path
              d="M 32 410 L 122 346 L 146 314"
              stroke="#64748b"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M 32 408 L 122 344 L 146 312"
              stroke="#cbd5e1"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <circle cx="122" cy="345" r="16" fill="#334155" stroke="#cbd5e1" strokeWidth="3.5" />
            <circle cx="122" cy="345" r="6" fill="#0f172a" />

            {/* Cuerpo de la Cámara Bullet inclinado */}
            <g transform="translate(166, 280) rotate(22)">
              <rect x="-46" y="22" width="44" height="12" rx="4" fill="#334155" />
              <rect
                x="-84"
                y="-28"
                width="168"
                height="52"
                rx="8"
                fill="url(#ans-metal-light)"
              />
              <rect x="-84" y="10" width="164" height="14" rx="4" fill="#1e293b" fillOpacity="0.45" />
              <path d="M -86 -28 L 92 -28 L 104 -18 L -86 -18 Z" fill="#f1f5f9" />
              <ellipse cx="82" cy="-2" rx="14" ry="24" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2.5" />
              <ellipse cx="84" cy="-2" rx="8.5" ry="15" fill="#003a70" stroke="#bae6fd" strokeWidth="1.6" />
              <circle cx="86" cy="-2" r="12" fill="url(#ans-lens-glow)" />
              <circle cx="-62" cy="-4" r="3.5" fill="#1e293b" />
              <circle cx="-48" cy="-4" r="3" fill="#34d399" />
            </g>
          </g>

          {/* 9. Cámara Domo PTZ inferior derecha + Cono hacia la izquierda */}
          <g>
            <polygon
              points="550,646 338,552 368,748"
              fill="url(#ans-dome-cone)"
            />
            <path
              d="M 412 584 A 145 145 0 0 0 426 718"
              stroke="#e0f2fe"
              strokeOpacity="0.5"
              strokeWidth="1.3"
              strokeDasharray="5 5"
              fill="none"
            />
            <path
              d="M 380 570 A 180 180 0 0 0 398 732"
              stroke="#bae6fd"
              strokeOpacity="0.38"
              strokeWidth="1.2"
              strokeDasharray="5 5"
              fill="none"
            />
            <path
              d="M 346 556 A 215 215 0 0 0 368 746"
              stroke="#7dd3fc"
              strokeOpacity="0.26"
              strokeWidth="1.1"
              strokeDasharray="6 6"
              fill="none"
            />

            {/* Poste derecho inferior y baliza roja */}
            <rect x="656" y="576" width="14" height="170" fill="url(#ans-metal-dark)" />
            <rect x="652" y="572" width="22" height="6" rx="2" fill="#6483a8" />
            <circle cx="663" cy="562" r="20" fill="url(#ans-red-beacon-glow)" />
            <rect x="658" y="555" width="10" height="15" rx="4" fill="#ef4444" />
            <circle cx="663" cy="560" r="3" fill="#fecaca" />

            {/* Soporte en L hacia la cámara domo */}
            <path
              d="M 658 608 L 584 608 Q 576 608 576 616 L 576 626"
              stroke="#94a3b8"
              strokeWidth="9"
              strokeLinecap="round"
              fill="none"
            />
            <rect x="646" y="598" width="12" height="24" rx="2" fill="#475569" />

            {/* Cuerpo de la Cámara Domo */}
            <g transform="translate(576, 644)">
              <path d="M -42 0 A 42 36 0 0 1 42 0 Z" fill="url(#ans-dome-cap)" />
              <rect x="-44" y="-3" width="88" height="7" rx="3" fill="#475569" />
              <path
                d="M -36 4 A 36 34 0 0 0 36 4 Z"
                fill="url(#ans-dome-glass)"
                stroke="#94a3b8"
                strokeWidth="1"
              />
              <ellipse cx="-14" cy="18" rx="10" ry="11" fill="#09111f" stroke="#64748b" strokeWidth="1.5" />
              <circle cx="-16" cy="18" r="5" fill="#004d92" stroke="#7dd3fc" strokeWidth="1.2" />
              <circle cx="-17" cy="16" r="1.8" fill="#ffffff" />
            </g>
          </g>
        </svg>
      </div>

      {/* =========================================================================
          CABECERA SUPERIOR IZQUIERDA: Logotipo Corporativo y Título
          ========================================================================= */}
      <div className="relative z-10 p-7 lg:p-10">
        <div className="flex items-center gap-4">
          <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-white p-2 flex items-center justify-center shadow-xl shadow-black/20 border border-white/90 shrink-0">
            <Image
              src={withBasePath("/ans-logo.png")}
              alt="Logo Grupo ANS"
              width={52}
              height={52}
              className="w-full h-full object-contain"
              priority
            />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white drop-shadow-xs">
              Simulador CCTV
            </h1>
          </div>
        </div>
      </div>

      {/* =========================================================================
          PIE INFERIOR: Ola blanca anclada al borde inferior izquierdo + Grupo ANS
          ========================================================================= */}
      <div className="relative z-10 w-full">
        <svg
          viewBox="0 0 720 130"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 w-full h-[115px] pointer-events-none"
          aria-hidden="true"
        >
          <path
            d="M 0 18 Q 140 2 275 64 T 455 130 L 0 130 Z"
            fill="#ffffff"
          />
        </svg>

        <div className="relative z-10 px-7 pb-5 pt-8 lg:px-10 lg:pb-6 flex items-end justify-between">
          <div className="flex items-center gap-3">
            <Image
              src={withBasePath("/ans-logo.png")}
              alt="Grupo ANS"
              width={40}
              height={40}
              className="w-9 h-9 object-contain"
            />
            <div className="leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-slate-800">
                Grupo ANS
              </span>
              <span className="block text-[10.5px] font-medium text-slate-500">
                Plataforma Corporativa
              </span>
            </div>
          </div>
          <span className="text-[11px] text-sky-100/80 font-medium">
            © 2026 Grupo ANS
          </span>
        </div>
      </div>
    </div>
  );
};
