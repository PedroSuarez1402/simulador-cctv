/**
 * Capa de Presentación - Espacio 3D: Viewport3DTargetsPanel
 * Responsabilidad Única (SRP): Renderizar la barra desplegable (acordeón) de
 * objetivos visibles DORI y su dictamen LPR debajo del canvas WebGL.
 */
import React from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff } from "lucide-react";
import { VehicleLprEvaluation } from "@/domain/optics/LprAnalysisEngine";
import { Button } from "@/presentation/components/ui";

export interface VisibleTargetHudItem {
  id: string;
  label: string;
  distanceM: number;
  ppm: number;
  doriLabel: string;
  doriColor: string;
  lprEvaluation?: VehicleLprEvaluation | null;
}

export interface Viewport3DTargetsPanelProps {
  visibleTargetsHud: VisibleTargetHudItem[];
  expanded: boolean;
  onToggleExpanded: () => void;
}

function getLprVerdictMeta(verdict: VehicleLprEvaluation["verdict"]): {
  badgeClass: string;
  label: string;
} {
  if (verdict === "APTO") {
    return {
      badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      label: "LPR Apto",
    };
  }
  if (verdict === "MARGINAL") {
    return {
      badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      label: "LPR Marginal",
    };
  }
  return {
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
    label: "LPR No Apto",
  };
}

export const Viewport3DTargetsPanel: React.FC<Viewport3DTargetsPanelProps> = ({
  visibleTargetsHud,
  expanded,
  onToggleExpanded,
}) => {
  const firstLprItem = visibleTargetsHud.find((t) => Boolean(t.lprEvaluation));
  const summaryLpr = firstLprItem?.lprEvaluation ?? null;
  const summaryLprMeta = summaryLpr ? getLprVerdictMeta(summaryLpr.verdict) : null;

  return (
    <div className="shrink-0 border-t border-slate-200 bg-slate-100">
      <div className="flex items-center justify-between gap-2 px-2.5 py-1 text-[10.5px] text-slate-700">
        <div className="flex min-w-0 items-center gap-1.5">
          {visibleTargetsHud.length > 0 ? (
            <Eye className="h-3.5 w-3.5 shrink-0 text-[#005BAA]" />
          ) : (
            <EyeOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          )}
          <span className="shrink-0 font-semibold text-slate-800">
            {visibleTargetsHud.length > 0
              ? `Objetos visibles (${visibleTargetsHud.length})`
              : "Sin objetos visibles"}
          </span>

          {!expanded && summaryLpr && summaryLprMeta && (
            <span
              className={`truncate rounded border px-1.5 py-0.2 font-mono text-[9.5px] font-bold ${summaryLprMeta.badgeClass}`}
              title={summaryLpr.reasons.join(" · ") || summaryLpr.shortReason}
            >
              {summaryLprMeta.label}
            </span>
          )}

          {!expanded && !summaryLpr && visibleTargetsHud.length > 0 && (
            <span className="truncate text-[10px] text-slate-500">
              {visibleTargetsHud[0].label} ({visibleTargetsHud[0].distanceM}m)
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onToggleExpanded}
          disabled={visibleTargetsHud.length === 0}
          icon={
            expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )
          }
          iconPosition="right"
          aria-expanded={expanded}
          title={
            expanded
              ? "Ocultar listado de objetos visibles"
              : "Desplegar listado de objetos visibles"
          }
        >
          {expanded ? "Ocultar" : "Ver"}
        </Button>
      </div>

      {expanded && visibleTargetsHud.length > 0 && (
        <div className="max-h-28 overflow-y-auto border-t border-slate-200 bg-slate-50 px-2.5 py-1.5">
          <div className="flex flex-col gap-1">
            {visibleTargetsHud.map((t) => {
              const lpr = t.lprEvaluation;
              const lprMeta = lpr ? getLprVerdictMeta(lpr.verdict) : null;

              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10.5px] text-slate-700 shadow-2xs"
                >
                  <span
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: t.doriColor }}
                  />
                  <span className="font-semibold text-slate-900">{t.label}:</span>
                  <span className="font-mono text-slate-700">{t.distanceM}m</span>
                  <span className="font-mono font-bold text-slate-900">{t.ppm} PPM</span>
                  <span className="font-medium text-slate-500">
                    ({t.doriLabel.split(" ")[0]})
                  </span>
                  {lpr && lprMeta && (
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${lprMeta.badgeClass}`}
                      title={lpr.reasons.join(" · ") || lpr.shortReason}
                    >
                      <span>{lprMeta.label}</span>
                      <span className="font-normal">
                        {lpr.verdict === "NO_APTO"
                          ? lpr.shortReason
                          : `${lpr.plateWidthPx}×${lpr.charHeightPx}px • V:${lpr.verticalAngleDeg}° • H:${lpr.horizontalAngleDeg}°`}
                      </span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
