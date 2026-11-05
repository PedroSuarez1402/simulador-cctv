"use client";

import React from "react";
import Image from "next/image";

export const CctvSurveillanceArtwork: React.FC = () => {
  return (
    <div className="relative w-full h-full flex flex-col justify-between bg-[#090d16] overflow-hidden select-none">
      {/* Ilustración Vectorial SVG Completa de CCTV, Cámaras y Smart Surveillance */}
      <div className="absolute inset-0 w-full h-full pointer-events-none">
        <svg
          viewBox="0 0 720 900"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            {/* Filtro Resplandor Cian para Haces y Detección Óptica */}
            <filter id="cctv-cyan-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Filtro Resplandor Rojo para Baliza REC y LEDs Infrarrojos */}
            <filter id="cctv-rec-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Filtro Resplandor Esmeralda para Bounding Boxes */}
            <filter id="cctv-green-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Gradiente Fondo Tecnológico */}
            <linearGradient id="bg-cctv-dark" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#070b14" />
              <stop offset="45%" stopColor="#0b1324" />
              <stop offset="100%" stopColor="#101d36" />
            </linearGradient>

            {/* Cono de Visión PTZ Domo (DORI) */}
            <linearGradient id="ptz-vision-cone" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
              <stop offset="30%" stopColor="#0ea5e9" stopOpacity="0.25" />
              <stop offset="65%" stopColor="#0284c7" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#0369a1" stopOpacity="0.0" />
            </linearGradient>

            {/* Haz de Visión de la Cámara Bala (Bullet) */}
            <linearGradient id="bullet-beam-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.5" />
              <stop offset="50%" stopColor="#0ea5e9" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
            </linearGradient>

            {/* Cúpula de Cristal Reflectante del Domo */}
            <radialGradient id="dome-glass-grad" cx="45%" cy="40%" r="55%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
              <stop offset="35%" stopColor="#1e293b" stopOpacity="0.75" />
              <stop offset="85%" stopColor="#090d16" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.8" />
            </radialGradient>

            {/* Lente Óptico Central */}
            <radialGradient id="lens-iris-grad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="40%" stopColor="#0f172a" />
              <stop offset="70%" stopColor="#0369a1" />
              <stop offset="100%" stopColor="#000000" />
            </radialGradient>

            {/* Sombreado de Carcasa Metálica */}
            <linearGradient id="metal-housing" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="25%" stopColor="#64748b" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="75%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>

            <linearGradient id="bullet-body-metal" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="20%" stopColor="#94a3b8" />
              <stop offset="50%" stopColor="#334155" />
              <stop offset="80%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>

          {/* Fondo Base Oscuro */}
          <rect width="720" height="900" fill="url(#bg-cctv-dark)" />

          {/* Cuadrícula Táctica de Centro de Control / Radar HUD */}
          <g opacity="0.07" stroke="#38bdf8" strokeWidth="0.8">
            <line x1="0" y1="180" x2="720" y2="180" strokeDasharray="3 9" />
            <line x1="0" y1="360" x2="720" y2="360" strokeDasharray="3 9" />
            <line x1="0" y1="540" x2="720" y2="540" strokeDasharray="3 9" />
            <line x1="0" y1="720" x2="720" y2="720" strokeDasharray="3 9" />
            <line x1="180" y1="0" x2="180" y2="900" strokeDasharray="3 9" />
            <line x1="360" y1="0" x2="360" y2="900" strokeDasharray="3 9" />
            <line x1="540" y1="0" x2="540" y2="900" strokeDasharray="3 9" />
          </g>

          {/* Anillos Concéntricos de Radar y Campo Visual (FOV / DORI) */}
          <g opacity="0.18">
            <circle cx="360" cy="210" r="140" stroke="#0ea5e9" strokeWidth="1" strokeDasharray="5 7" />
            <circle cx="360" cy="210" r="260" stroke="#0ea5e9" strokeWidth="1" strokeDasharray="4 8" />
            <circle cx="360" cy="210" r="390" stroke="#38bdf8" strokeWidth="0.8" strokeDasharray="2 10" />
            <circle cx="360" cy="210" r="520" stroke="#38bdf8" strokeWidth="0.5" strokeDasharray="2 12" />
          </g>

          {/* =========================================================================
              CONOS DE COBERTURA Y DETECCIÓN INTELIGENTE (FOV / DORI RANGES)
             ========================================================================= */}

          {/* Cono Semitransparente PTZ Domo (Ángulo de Cobertura ~85°) */}
          <g>
            <path
              d="M 360 215 L 140 760 L 580 760 Z"
              fill="url(#ptz-vision-cone)"
            />
            {/* Líneas guía vectoriales del ángulo de cobertura */}
            <line x1="360" y1="215" x2="140" y2="760" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="6 4" opacity="0.6" filter="url(#cctv-cyan-glow)" />
            <line x1="360" y1="215" x2="580" y2="760" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="6 4" opacity="0.6" filter="url(#cctv-cyan-glow)" />
            <line x1="360" y1="215" x2="360" y2="760" stroke="#0ea5e9" strokeWidth="0.8" strokeDasharray="3 7" opacity="0.4" />

            {/* Arcos DORI IEC 62676-4 grabados en el cono */}
            {/* Identificación (Identify ~5m) */}
            <path d="M 320 340 A 130 130 0 0 1 400 340" stroke="#38bdf8" strokeWidth="1.5" fill="none" opacity="0.5" />
            <text x="408" y="343" fill="#38bdf8" fontSize="8" fontFamily="monospace" opacity="0.6">DORI: IDENTIFICACIÓN [250 px/m]</text>

            {/* Reconocimiento (Recognize ~10m) */}
            <path d="M 280 470 A 260 260 0 0 1 440 470" stroke="#0ea5e9" strokeWidth="1.2" fill="none" opacity="0.45" strokeDasharray="4 4" />
            <text x="448" y="473" fill="#0ea5e9" fontSize="8" fontFamily="monospace" opacity="0.55">DORI: RECONOCIMIENTO [125 px/m]</text>

            {/* Observación (Observe ~20m) */}
            <path d="M 220 610 A 400 400 0 0 1 500 610" stroke="#0284c7" strokeWidth="1" fill="none" opacity="0.4" strokeDasharray="6 6" />
            <text x="508" y="613" fill="#0284c7" fontSize="8" fontFamily="monospace" opacity="0.5">DORI: OBSERVACIÓN [62 px/m]</text>

            {/* Detección (Detect ~30m) */}
            <path d="M 150 740 A 530 530 0 0 1 570 740" stroke="#0369a1" strokeWidth="1" fill="none" opacity="0.35" strokeDasharray="8 6" />
            <text x="575" y="743" fill="#0369a1" fontSize="8" fontFamily="monospace" opacity="0.45">DORI: DETECCIÓN [25 px/m]</text>
          </g>

          {/* Haz Diagonal de la Cámara Bala (Bullet Camera) desde (105, 435) */}
          <g>
            <path
              d="M 105 435 L 530 680 L 320 830 Z"
              fill="url(#bullet-beam-grad)"
            />
            <line x1="105" y1="435" x2="530" y2="680" stroke="#06b6d4" strokeWidth="1.2" strokeDasharray="5 5" opacity="0.6" filter="url(#cctv-cyan-glow)" />
            <line x1="105" y1="435" x2="320" y2="830" stroke="#06b6d4" strokeWidth="1" strokeDasharray="4 6" opacity="0.4" />
            <line x1="105" y1="435" x2="425" y2="755" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="12 6" opacity="0.7" filter="url(#cctv-cyan-glow)" />
          </g>

          {/* =========================================================================
              CÁMARA DOMO PTZ PRINCIPAL (CENTRO / SUPERIOR)
              Ubicación: (cx=360, cy=180-215)
             ========================================================================= */}
          <g id="ptz-dome-camera">
            {/* Placa de Montaje en Techo / Colgante */}
            <rect x="310" y="80" width="100" height="14" rx="4" fill="url(#metal-housing)" stroke="#64748b" strokeWidth="1" />
            <line x1="330" y1="80" x2="330" y2="94" stroke="#1e293b" strokeWidth="2" />
            <line x1="390" y1="80" x2="390" y2="94" stroke="#1e293b" strokeWidth="2" />

            {/* Brazo de Fijación / Cuello Vertical */}
            <path d="M 345 94 L 345 125 L 375 125 L 375 94 Z" fill="#334155" stroke="#475569" strokeWidth="1" />

            {/* Carcasa Superior Domo (Campana Metálica PTZ) */}
            <path
              d="M 290 155 C 290 128 320 125 360 125 C 400 125 430 128 430 155 L 436 172 C 436 176 430 178 360 178 C 290 178 284 176 284 172 Z"
              fill="url(#metal-housing)"
              stroke="#64748b"
              strokeWidth="1.5"
            />
            {/* Ranuras de ventilación térmica / Disipador */}
            <line x1="330" y1="145" x2="390" y2="145" stroke="#1e293b" strokeWidth="1.5" />
            <line x1="335" y1="150" x2="385" y2="150" stroke="#1e293b" strokeWidth="1.5" />

            {/* Anillo de Montura de Cúpula (Gimbal Collar) */}
            <rect x="290" y="174" width="140" height="12" rx="3" fill="#1e293b" stroke="#38bdf8" strokeWidth="1" />
            <circle cx="305" cy="180" r="2" fill="#64748b" />
            <circle cx="415" cy="180" r="2" fill="#64748b" />

            {/* Cúpula Hemisférica Semitransparente (Smoked Acrylic Bubble) */}
            <ellipse cx="360" cy="195" rx="65" ry="46" fill="url(#dome-glass-grad)" stroke="#38bdf8" strokeWidth="1.5" opacity="0.95" />
            <ellipse cx="360" cy="195" rx="60" ry="42" fill="#090d16" opacity="0.6" />

            {/* Reflejo Especular Superior en la Cúpula de Cristal */}
            <path
              d="M 320 185 C 335 178 385 178 400 185 C 385 192 335 192 320 185 Z"
              fill="#ffffff"
              opacity="0.35"
            />

            {/* Núcleo Óptico Interno (Motorized PTZ Lens Assembly) */}
            <circle cx="360" cy="205" r="32" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
            <circle cx="360" cy="205" r="24" fill="url(#lens-iris-grad)" />
            <circle cx="360" cy="205" r="14" fill="#0284c7" opacity="0.75" />
            <circle cx="360" cy="205" r="7" fill="#082f49" />

            {/* Destello del Sensor Óptico Reflectante */}
            <ellipse cx="356" cy="201" rx="4" ry="2.5" fill="#ffffff" opacity="0.8" />
            <ellipse cx="364" cy="208" rx="2" ry="1.2" fill="#38bdf8" opacity="0.6" />

            {/* =========================================================================
                ANILLO DE LEDS INFRARROJOS (IR ILLUMINATOR RING)
                Matriz circular de micro-diodos IR luminosos rodeando la lente
               ========================================================================= */}
            <g id="ir-led-ring">
              {/* Círculo base de leds a r=30 del centro (360, 205) */}
              {[
                { angle: 0 },
                { angle: 25.7 },
                { angle: 51.4 },
                { angle: 77.1 },
                { angle: 102.8 },
                { angle: 128.5 },
                { angle: 154.2 },
                { angle: 180 },
                { angle: 205.7 },
                { angle: 231.4 },
                { angle: 257.1 },
                { angle: 282.8 },
                { angle: 308.5 },
                { angle: 334.2 },
              ].map((item, idx) => {
                const rad = (item.angle * Math.PI) / 180;
                const lx = 360 + 29 * Math.cos(rad);
                const ly = 205 + 23 * Math.sin(rad); // adaptado a la perspectiva elíptica
                return (
                  <g key={`ir-${idx}`}>
                    <circle cx={lx} cy={ly} r="2.8" fill="#dc2626" opacity="0.9" filter="url(#cctv-rec-glow)" />
                    <circle cx={lx} cy={ly} r="1.3" fill="#fecaca" />
                  </g>
                );
              })}
            </g>

            {/* Etiqueta Técnica del Domo */}
            <g opacity="0.85">
              <rect x="306" y="246" width="108" height="15" rx="3" fill="#0f172a" stroke="#0284c7" strokeWidth="0.8" />
              <text x="360" y="257" fill="#38bdf8" fontSize="8" fontFamily="monospace" textAnchor="middle" fontWeight="bold">
                CAM-01 [PTZ 4K AUTO-TRACK]
              </text>
            </g>
          </g>

          {/* =========================================================================
              CÁMARA TIPO BALA (BULLET CAMERA CON BRAZO ARTICULADO)
              Ubicación: Lateral Izquierdo (Muro / Poste x=25, y=380-460)
             ========================================================================= */}
          <g id="bullet-camera">
            {/* Placa Base de Pared / Muro Lateral */}
            <rect x="18" y="380" width="14" height="70" rx="3" fill="url(#metal-housing)" stroke="#64748b" strokeWidth="1" />
            <circle cx="25" cy="392" r="2.5" fill="#1e293b" />
            <circle cx="25" cy="438" r="2.5" fill="#1e293b" />

            {/* Brazo Articulado / Rótula Giratoria de Ajuste */}
            <path d="M 32 410 L 58 410 L 74 425 L 68 435 L 48 422 L 32 422 Z" fill="#334155" stroke="#475569" strokeWidth="1.2" />
            <circle cx="58" cy="416" r="5" fill="#1e293b" stroke="#38bdf8" strokeWidth="1" />
            <circle cx="58" cy="416" r="2" fill="#94a3b8" />

            {/* Cuerpo Cilíndrico de la Cámara Bala (Inclinada hacia abajo a ~30°) */}
            <g transform="rotate(28, 70, 428)">
              {/* Visor / Parasol Superior Extendido (Sunshield) */}
              <path
                d="M 50 408 L 132 408 L 136 414 L 54 414 Z"
                fill="#1e293b"
                stroke="#64748b"
                strokeWidth="1"
              />

              {/* Cilindro Principal / Carcasa de Aluminio Anodizado */}
              <rect x="52" y="414" width="70" height="28" rx="4" fill="url(#bullet-body-metal)" stroke="#475569" strokeWidth="1.2" />

              {/* Anillo Frontal / Bisel Óptico */}
              <rect x="120" y="412" width="7" height="32" rx="2" fill="#0f172a" stroke="#38bdf8" strokeWidth="1" />

              {/* Lente Frontal Oscura */}
              <ellipse cx="127" cy="428" rx="3" ry="13" fill="#0284c7" opacity="0.8" />
              <ellipse cx="127" cy="428" rx="1.5" ry="7" fill="#38bdf8" />

              {/* =========================================================================
                  LED ROJO DE GRABACIÓN ACTIVA (REC) EN LA CÁMARA BALA
                 ========================================================================= */}
              <circle cx="106" cy="419" r="3" fill="#ef4444" filter="url(#cctv-rec-glow)" />
              <circle cx="106" cy="419" r="1.5" fill="#fee2e2" />
              <text x="75" y="422" fill="#f87171" fontSize="7" fontFamily="monospace" fontWeight="bold">
                ● REC
              </text>
            </g>

            {/* Etiqueta Técnica Cámara Bala */}
            <g opacity="0.85">
              <rect x="25" y="475" width="115" height="15" rx="3" fill="#0f172a" stroke="#0ea5e9" strokeWidth="0.8" />
              <text x="82" y="486" fill="#38bdf8" fontSize="8" fontFamily="monospace" textAnchor="middle" fontWeight="bold">
                CAM-02 [BULLET 4MP VARI-FOCAL]
              </text>
            </g>
          </g>

          {/* =========================================================================
              ANÁLISIS DE VIDEO INTELIGENTE: BOUNDING BOXES & HUD DE SEGURIDAD
             ========================================================================= */}

          {/* OBJETIVO #01: DETECCIÓN HUMANA / PERSON DETECTION (X=360..470, Y=540..740) */}
          <g id="hud-target-person">
            {/* Caja Delimitadora Neón Cian con Esquinas Tácticas */}
            <rect
              x="365"
              y="545"
              width="105"
              height="185"
              fill="#0ea5e9"
              fillOpacity="0.06"
              stroke="#0ea5e9"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            {/* Esquinas Reforzadas */}
            <path d="M 365 565 L 365 545 L 385 545" stroke="#38bdf8" strokeWidth="2.5" fill="none" filter="url(#cctv-cyan-glow)" />
            <path d="M 450 545 L 470 545 L 470 565" stroke="#38bdf8" strokeWidth="2.5" fill="none" filter="url(#cctv-cyan-glow)" />
            <path d="M 365 710 L 365 730 L 385 730" stroke="#38bdf8" strokeWidth="2.5" fill="none" filter="url(#cctv-cyan-glow)" />
            <path d="M 450 730 L 470 730 L 470 710" stroke="#38bdf8" strokeWidth="2.5" fill="none" filter="url(#cctv-cyan-glow)" />

            {/* Retícula Central / Punto de Tracking del Objetivo */}
            <circle cx="417" cy="635" r="4" fill="#38bdf8" filter="url(#cctv-cyan-glow)" />
            <circle cx="417" cy="635" r="1.5" fill="#ffffff" />
            <line x1="407" y1="635" x2="427" y2="635" stroke="#38bdf8" strokeWidth="1" />
            <line x1="417" y1="625" x2="417" y2="645" stroke="#38bdf8" strokeWidth="1" />

            {/* Wireframe simplificado de postura humana (Head, Torso, Arms) */}
            <g opacity="0.35" stroke="#38bdf8" strokeWidth="1.2" fill="none">
              <circle cx="417" cy="575" r="10" />
              <line x1="417" y1="585" x2="417" y2="650" />
              <line x1="392" y1="608" x2="442" y2="608" />
              <line x1="417" y1="650" x2="397" y2="720" />
              <line x1="417" y1="650" x2="437" y2="720" />
            </g>

            {/* Insignia / Tag del Objetivo */}
            <rect x="365" y="528" width="135" height="16" rx="2" fill="#0284c7" />
            <text x="372" y="540" fill="#ffffff" fontSize="8" fontFamily="monospace" fontWeight="bold">
              TARGET #01: HUMAN [98.4%]
            </text>
            <text x="370" y="744" fill="#38bdf8" fontSize="7.5" fontFamily="monospace" opacity="0.8">
              ID: PER-8492 // VEL: 1.2 m/s
            </text>
          </g>

          {/* OBJETIVO #02: DETECCIÓN VEHICULAR / VEHICLE LPR (X=130..300, Y=650..760) */}
          <g id="hud-target-vehicle">
            {/* Caja Delimitadora Esmeralda */}
            <rect
              x="135"
              y="650"
              width="170"
              height="105"
              fill="#10b981"
              fillOpacity="0.05"
              stroke="#10b981"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            {/* Esquinas Reforzadas */}
            <path d="M 135 665 L 135 650 L 150 650" stroke="#34d399" strokeWidth="2.5" fill="none" filter="url(#cctv-green-glow)" />
            <path d="M 290 650 L 305 650 L 305 665" stroke="#34d399" strokeWidth="2.5" fill="none" filter="url(#cctv-green-glow)" />
            <path d="M 135 740 L 135 755 L 150 755" stroke="#34d399" strokeWidth="2.5" fill="none" filter="url(#cctv-green-glow)" />
            <path d="M 290 755 L 305 755 L 305 740" stroke="#34d399" strokeWidth="2.5" fill="none" filter="url(#cctv-green-glow)" />

            {/* Sub-caja LPR (License Plate Recognition) */}
            <rect x="180" y="718" width="80" height="24" rx="2" fill="#064e3b" stroke="#34d399" strokeWidth="1" />
            <text x="220" y="733" fill="#6ee7b7" fontSize="8" fontFamily="monospace" textAnchor="middle" fontWeight="bold">
              [ LPR: ANS-2026 ]
            </text>

            {/* Tag del Vehículo */}
            <rect x="135" y="634" width="140" height="15" rx="2" fill="#059669" />
            <text x="142" y="645" fill="#ffffff" fontSize="8" fontFamily="monospace" fontWeight="bold">
              TARGET #02: VEHICLE [96.1%]
            </text>
          </g>

          {/* =========================================================================
              LÍNEAS DE BARRIDO Y HUD ESTILO CENTRO DE CONTROL (SOC)
             ========================================================================= */}
          {/* Línea Láser Horizontal de Escaneo */}
          <line
            x1="0"
            y1="510"
            x2="720"
            y2="510"
            stroke="#38bdf8"
            strokeWidth="1"
            opacity="0.4"
            filter="url(#cctv-cyan-glow)"
          />

          {/* Cruces HUD de Coordenadas */}
          <g stroke="#38bdf8" strokeWidth="1" opacity="0.4">
            <path d="M 90 280 L 110 280 M 100 270 L 100 290" />
            <path d="M 620 280 L 640 280 M 630 270 L 630 290" />
            <path d="M 90 600 L 110 600 M 100 590 L 100 610" />
            <path d="M 620 600 L 640 600 M 630 590 L 630 610" />
          </g>

          {/* Telemetría y Textos de Estado de Alta Tecnología */}
          <g fontFamily="monospace" fontSize="8.5" opacity="0.75">
            {/* Esquina Inferior Izquierda */}
            <text x="30" y="830" fill="#38bdf8" fontWeight="bold">
              AI DETECTION: ACTIVE [YOLO-CCTV v9]
            </text>
            <text x="30" y="845" fill="#94a3b8">
              FOV COVERAGE: 108.4° // H-RES: 3840x2160
            </text>
            <text x="30" y="860" fill="#64748b">
              LAT: 4.7110° N // LON: 74.0721° W // BOGOTÁ D.C.
            </text>

            {/* Esquina Inferior Derecha */}
            <text x="690" y="830" fill="#34d399" fontWeight="bold" textAnchor="end">
              ● SYSTEM ONLINE // FPS: 30.0
            </text>
            <text x="690" y="845" fill="#94a3b8" textAnchor="end">
              BITRATE: 8192 Kbps // CODEC: H.265+
            </text>
            <text x="690" y="860" fill="#64748b" textAnchor="end">
              NORMATIVA DORI: IEC/EN 62676-4
            </text>
          </g>
        </svg>
      </div>

      {/* =========================================================================
          CABECERA SUPERIOR IZQUIERDA: Logotipo Corporativo y Título del Sistema
          ========================================================================= */}
      <div className="relative z-10 p-8 lg:p-12">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white p-2 flex items-center justify-center shadow-2xl shadow-black/50 border border-white/90 shrink-0">
            <Image
              src="/ans-logo.png"
              alt="Logo Grupo ANS"
              width={56}
              height={56}
              className="w-full h-full object-contain"
              priority
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-widest text-sky-400 font-bold font-mono">
                Grupo ANS
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] font-mono text-emerald-400 uppercase tracking-wider font-semibold">
                Online
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white drop-shadow-md">
              Simulador CCTV
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 font-medium tracking-wide">
              Diseño Óptico 2D/3D, Zonas DORI & Smart Surveillance
            </p>
          </div>
        </div>

        {/* Badges de Certificación y Analítica */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-sky-950/80 border border-sky-500/40 text-[11px] font-mono font-medium text-sky-300">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
            DORI IEC 62676-4
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-950/80 border border-indigo-500/40 text-[11px] font-mono font-medium text-indigo-300">
            AI Video Analytics
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-950/80 border border-emerald-500/40 text-[11px] font-mono font-medium text-emerald-300">
            Raycasting 2D / 3D POV
          </span>
        </div>
      </div>

      {/* Pie del Panel Izquierdo con Aviso de Seguridad */}
      <div className="relative z-10 p-8 lg:p-12 text-slate-500 text-[11px] flex items-center justify-between border-t border-slate-800/80 bg-slate-950/40 backdrop-blur-xs">
        <span>© 2026 Grupo ANS — Plataforma Corporativa</span>
        <span className="font-mono text-slate-400">v2.0-SURVEILLANCE</span>
      </div>
    </div>
  );
};
