"use client";

/**
 * Capa de Presentación - Layout: CameraSpecsModal
 * Responsabilidad Única (SRP): Orquestar el modal de ficha técnica de cámara,
 * su cabecera corporativa con selector de cambio de modelo y confirmación mediante Command.
 */
import React, { useEffect, useMemo, useState } from "react";
import { Camera, Check, MapPin, X } from "lucide-react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  PlacedCamera,
} from "@/domain/types";
import {
  ResolvedCameraSpecs,
  resolvePlacedCameraSpecs,
} from "@/domain/optics/CameraMetadataResolver";
import {
  buildCameraModelSwapPatch,
  findCurrentCatalogIdForCamera,
  formatCatalogSwapOptionLabel,
  resolveSelectableCameraCatalog,
} from "@/domain/optics/CameraModelSwapper";
import { Button, Select } from "@/presentation/components/ui";
import { CameraSpecsDetailCards } from "./CameraSpecsDetailCards";

export interface CameraSpecsModalProps {
  isOpen: boolean;
  camera: PlacedCamera;
  catalog?: CameraCatalogItem[];
  specs: ResolvedCameraSpecs;
  analysis: CameraAnalysisResult | null;
  onUpdateCamera?: (patch: Partial<PlacedCamera>) => void;
  onClose: () => void;
}

export const CameraSpecsModal: React.FC<CameraSpecsModalProps> = ({
  isOpen,
  camera,
  catalog,
  specs,
  analysis,
  onUpdateCamera,
  onClose,
}) => {
  const selectableCatalog = useMemo(() => resolveSelectableCameraCatalog(catalog), [catalog]);
  const currentCatalogId = useMemo(
    () => findCurrentCatalogIdForCamera(camera, selectableCatalog),
    [camera, selectableCatalog]
  );

  const [selectedCatalogId, setSelectedCatalogId] = useState<string>(currentCatalogId);

  useEffect(() => {
    if (isOpen) {
      setSelectedCatalogId(currentCatalogId);
    }
  }, [isOpen, camera.id, currentCatalogId]);

  const selectedCandidate = useMemo(
    () => selectableCatalog.find((c) => c.id === selectedCatalogId) ?? null,
    [selectableCatalog, selectedCatalogId]
  );

  const hasPendingSwap = Boolean(selectedCandidate && selectedCandidate.id !== currentCatalogId);

  const previewCamera = useMemo(() => {
    if (!hasPendingSwap || !selectedCandidate) return camera;
    return { ...camera, ...buildCameraModelSwapPatch(selectedCandidate, camera) };
  }, [camera, hasPendingSwap, selectedCandidate]);

  const displaySpecs = useMemo(() => {
    if (!hasPendingSwap) return specs;
    return resolvePlacedCameraSpecs(previewCamera, catalog);
  }, [hasPendingSwap, previewCamera, catalog, specs]);

  if (!isOpen) return null;

  const handleConfirmSwap = () => {
    if (!hasPendingSwap || !selectedCandidate || !onUpdateCamera) return;
    onUpdateCamera(buildCameraModelSwapPatch(selectedCandidate, camera));
    onClose();
  };

  const focalRangeText =
    Math.abs(displaySpecs.maxFocalMm - displaySpecs.minFocalMm) > 0.05
      ? `${displaySpecs.minFocalMm} – ${displaySpecs.maxFocalMm} mm`
      : `${displaySpecs.minFocalMm} mm (Fijo)`;

  const officialFovText =
    displaySpecs.officialHfovDeg !== null
      ? `H: ${displaySpecs.officialHfovDeg}°${
          displaySpecs.officialVfovDeg !== null ? ` × V: ${displaySpecs.officialVfovDeg}°` : ""
        }`
      : !hasPendingSwap && analysis
        ? `H: ${analysis.hfovDeg}° × V: ${analysis.vfovDeg}° (Calculado)`
        : "Se calcula según distancia focal";

  const protectionText =
    [displaySpecs.ipRating, displaySpecs.ikRating].filter(Boolean).join(" · ") || "Estándar interior";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="flex w-full max-w-2xl flex-col max-h-[90vh] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-xl">
        {/* Cabecera fija corporativa (#005BAA) con selector de reemplazo de modelo */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#004482] bg-[#005BAA] px-5 py-3.5 text-white">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25">
              <Camera className="h-4 w-4 text-sky-100" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-white px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#005BAA]">
                  {displaySpecs.brand}
                </span>
                <span className="rounded-md border border-sky-300/40 bg-sky-400/20 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                  {displaySpecs.categoryLabel}
                </span>
                <span className="font-mono text-xs text-sky-200">{camera.name}</span>
              </div>
              <h3 className="mt-0.5 truncate text-sm font-bold text-white">
                {displaySpecs.model}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex flex-col items-end gap-0.5">
              <div className="flex items-center gap-1.5">
                <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-wide text-sky-100">
                  Cambiar equipo:
                </span>
                {hasPendingSwap && (
                  <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-slate-900">
                    Vista previa
                  </span>
                )}
              </div>
              <Select
                selectSize="sm"
                fullWidth={false}
                aria-label="Cambiar modelo de cámara"
                value={selectedCatalogId}
                onChange={(e) => setSelectedCatalogId(e.target.value)}
                disabled={!onUpdateCamera || selectableCatalog.length === 0}
                className="w-52 sm:w-64 bg-white text-slate-800 font-semibold text-[11px] border-white/40"
              >
                {currentCatalogId === "" && (
                  <option value="">
                    Actual: {specs.brand} · {specs.model}
                  </option>
                )}
                {selectableCatalog.map((item) => (
                  <option key={item.id} value={item.id}>
                    {formatCatalogSwapOptionLabel(item)}
                  </option>
                ))}
              </Select>
            </div>

            <Button
              type="button"
              variant="inverse"
              size="icon-sm"
              onClick={onClose}
              icon={<X className="h-4 w-4" />}
              aria-label="Cerrar ficha técnica"
            />
          </div>
        </div>

        {/* Cuerpo desplazable */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {hasPendingSwap && selectedCandidate && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-900">
              <strong>Vista previa de reemplazo:</strong> haz clic en{" "}
              <span className="font-semibold">Confirmar cambio</span> para sustituir el modelo de{" "}
              <span className="font-mono font-semibold">{camera.name}</span> conservando posición (
              <span className="font-mono">
                {camera.xMeters.toFixed(2)}m, {camera.yMeters.toFixed(2)}m
              </span>
              ), altura, Pan/Tilt y configuración LPR.
            </div>
          )}

          <CameraSpecsDetailCards
            specs={displaySpecs}
            focalRangeText={focalRangeText}
            officialFovText={officialFovText}
            protectionText={protectionText}
          />

          {/* Estado Actual en el Plano y DORI */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <MapPin className="h-3.5 w-3.5 text-[#005BAA]" />
                <span>Estado Actual en el Plano ({camera.name})</span>
              </div>
              <span className="font-mono text-[11px] font-semibold text-[#005BAA]">
                X: {camera.xMeters.toFixed(2)}m · Y: {camera.yMeters.toFixed(2)}m
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Altura Montaje</div>
                <div className="font-mono font-bold text-slate-900">
                  {camera.mountHeightM.toFixed(1)} m
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Orientación Pan</div>
                <div className="font-mono font-bold text-slate-900">{camera.panDeg}°</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Inclinación Tilt</div>
                <div className="font-mono font-bold text-slate-900">{camera.tiltDeg}°</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Focal Activa</div>
                <div className="font-mono font-bold text-[#005BAA]">
                  {previewCamera.focalLengthMm.toFixed(2).replace(/\.?0+$/, "")} mm
                </div>
              </div>
            </div>

            {analysis && (
              <>
                {hasPendingSwap && (
                  <div className="mt-2.5 text-[10.5px] font-medium text-amber-800">
                    Las bandas DORI mostradas corresponden al equipo actual y se recalcularán automáticamente al confirmar el cambio.
                  </div>
                )}
                <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-sky-200/70 pt-2.5 sm:grid-cols-5">
                  <div className="rounded-lg bg-white px-2.5 py-1.5 border border-rose-100">
                    <div className="text-[10px] text-slate-500">Punto Ciego</div>
                    <div className="font-mono font-bold text-rose-600">{analysis.deadZoneM}m</div>
                  </div>
                  {analysis.doriBands.map((band) => (
                    <div
                      key={band.level}
                      className="rounded-lg bg-white px-2.5 py-1.5 border border-slate-200"
                    >
                      <div className="flex items-center gap-1 text-[10px] text-slate-500">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: band.colorHex }}
                        />
                        <span className="truncate">{band.labelEs}</span>
                      </div>
                      <div className="font-mono font-bold text-slate-900">
                        {band.startM}–{band.endM}m
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Pie fijo con botón de confirmación a la izquierda de Cerrar Ficha Técnica */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs">
          <span className="text-slate-500">Norma de referencia: IEC/EN 62676-4 (DORI)</span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={hasPendingSwap ? "success" : "outline"}
              size="sm"
              disabled={!hasPendingSwap || !onUpdateCamera}
              onClick={handleConfirmSwap}
              icon={<Check className="h-3.5 w-3.5" />}
              title={
                hasPendingSwap
                  ? "Reemplazar modelo conservando posición y orientación"
                  : "Selecciona otro modelo en el menú superior para cambiar"
              }
            >
              Confirmar cambio
            </Button>
            <Button
              type="button"
              variant={hasPendingSwap ? "secondary" : "primary"}
              size="sm"
              onClick={onClose}
            >
              Cerrar Ficha Técnica
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
