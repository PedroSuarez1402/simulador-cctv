"use client";

/**
 * Capa de Presentación - Catálogo: Object3DThumbnailCard
 * Responsabilidad Única (SRP): Renderizar la tarjeta individual de un modelo 3D (.glb)
 * con miniatura 3D generada bajo demanda (IntersectionObserver), dimensiones métricas,
 * estado de oclusión y acciones de edición/eliminación con átomos UI corporativos.
 */
import React, { useEffect, useRef, useState } from "react";
import { Box, Edit3, EyeOff, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { SceneObjectCatalogItem } from "@/domain/types";
import { glbThumbnailGenerator } from "@/infrastructure/three/GlbThumbnailGenerator";
import { Button } from "@/presentation/components/ui";

interface Props {
  item: SceneObjectCatalogItem;
  categoryLabel: string;
  isEditing: boolean;
  canManageObjects3D?: boolean;
  showCategoryBadge?: boolean;
  onEdit: (item: SceneObjectCatalogItem) => void;
  onDelete: (item: SceneObjectCatalogItem) => void;
}

export const Object3DThumbnailCard: React.FC<Props> = ({
  item,
  categoryLabel,
  isEditing,
  canManageObjects3D = true,
  showCategoryBadge = false,
  onEdit,
  onDelete,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [remoteThumbFailed, setRemoteThumbFailed] = useState(false);
  const hasRemoteThumb = Boolean(item.thumbnailUrl) && !remoteThumbFailed;

  const [thumbUrl, setThumbUrl] = useState<string | null>(() =>
    hasRemoteThumb
      ? null
      : glbThumbnailGenerator.getCachedSync({
          objectId: item.id,
          glbUrl: item.glbUrl,
          widthM: item.widthM,
          heightM: item.heightM,
          depthM: item.depthM,
        })
  );
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    setRemoteThumbFailed(false);
  }, [item.thumbnailUrl]);

  useEffect(() => {
    if (hasRemoteThumb) {
      setThumbUrl(null);
      setLoadFailed(false);
      return;
    }

    const syncHit = glbThumbnailGenerator.getCachedSync({
      objectId: item.id,
      glbUrl: item.glbUrl,
      widthM: item.widthM,
      heightM: item.heightM,
      depthM: item.depthM,
    });
    if (syncHit) {
      setThumbUrl(syncHit);
      setLoadFailed(false);
      return;
    }

    setThumbUrl(null);
    setLoadFailed(false);

    const el = cardRef.current;
    if (!el || !item.glbUrl) return;

    let cancelled = false;
    let started = false;

    const triggerLoad = () => {
      if (started) return;
      started = true;
      glbThumbnailGenerator
        .getThumbnail({
          objectId: item.id,
          glbUrl: item.glbUrl,
          widthM: item.widthM,
          heightM: item.heightM,
          depthM: item.depthM,
          allowServerBackfill: canManageObjects3D,
        })
        .then((url) => {
          if (cancelled) return;
          if (url) {
            setThumbUrl(url);
          } else {
            setLoadFailed(true);
          }
        })
        .catch(() => {
          if (!cancelled) setLoadFailed(true);
        });
    };

    if (typeof IntersectionObserver === "undefined") {
      triggerLoad();
      return () => {
        cancelled = true;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          triggerLoad();
          observer.disconnect();
        }
      },
      { rootMargin: "120px" }
    );
    observer.observe(el);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [
    hasRemoteThumb,
    canManageObjects3D,
    item.id,
    item.glbUrl,
    item.widthM,
    item.heightM,
    item.depthM,
  ]);

  const activeImgSrc = hasRemoteThumb ? (item.thumbnailUrl ?? null) : thumbUrl;

  return (
    <div
      ref={cardRef}
      className={`flex flex-col overflow-hidden rounded-xl border bg-white transition ${
        isEditing
          ? "border-[#005BAA] ring-2 ring-[#005BAA]/15 shadow-sm"
          : "border-slate-200 hover:border-slate-300 hover:shadow-xs"
      }`}
    >
      {/* Vista previa estilo miniatura */}
      <div
        role={canManageObjects3D ? "button" : undefined}
        tabIndex={canManageObjects3D ? 0 : undefined}
        onClick={canManageObjects3D ? () => onEdit(item) : undefined}
        onKeyDown={
          canManageObjects3D
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onEdit(item);
                }
              }
            : undefined
        }
        className={`group relative h-36 w-full overflow-hidden bg-slate-900 ${
          canManageObjects3D ? "cursor-pointer" : ""
        }`}
        title={canManageObjects3D ? `Editar o inspeccionar en 3D: ${item.name}` : item.name}
      >
        {activeImgSrc ? (
          <img
            src={activeImgSrc}
            alt={item.name}
            loading="lazy"
            onError={() => {
              if (hasRemoteThumb) setRemoteThumbFailed(true);
            }}
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
          />
        ) : loadFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400">
            <Box
              className="h-8 w-8"
              style={{ color: item.accentHex || "#38bdf8" }}
            />
            <span className="text-[10px]">Vista previa no disponible</span>
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
            <span className="text-[10px] font-medium text-slate-300">
              Generando vista 3D...
            </span>
          </div>
        )}

        {/* Esquina superior izquierda: color 2D + origen/categoría */}
        <div className="pointer-events-none absolute top-2 left-2 flex flex-wrap items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full border border-white/60 shadow-xs"
            style={{ backgroundColor: item.accentHex || "#005BAA" }}
          />
          {item.isBuiltIn && (
            <span className="rounded bg-slate-950/75 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-200 backdrop-blur-xs">
              Base
            </span>
          )}
          {showCategoryBadge && (
            <span className="rounded bg-[#005BAA]/90 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs">
              {categoryLabel}
            </span>
          )}
        </div>

        {/* Esquina inferior derecha: dimensiones físicas */}
        <div className="pointer-events-none absolute right-2 bottom-2 rounded bg-slate-950/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-100 backdrop-blur-xs">
          {item.widthM}×{item.depthM}×{item.heightM}m
        </div>
      </div>

      {/* Cuerpo compacto con título, estado de oclusión y acciones */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
        <div>
          <h4
            className="truncate text-xs font-bold text-slate-900"
            title={item.name}
          >
            {item.name}
          </h4>
          {item.createdByName && (
            <p className="mt-0.5 truncate text-[10px] text-slate-400">
              Por {item.createdByName}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between text-[10.5px]">
          {item.blocksVision ? (
            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
              <EyeOff className="h-3 w-3 shrink-0" />
              Ocluye visión 2D
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <ShieldCheck className="h-3 w-3 shrink-0" />
              Objetivo / Permeable
            </span>
          )}
        </div>

        {canManageObjects3D && (
          <div className="flex items-center justify-end gap-1.5 border-t border-slate-100 pt-2">
            <Button
              variant={isEditing ? "primary" : "outline"}
              size="xs"
              onClick={() => onEdit(item)}
              icon={<Edit3 className="h-3 w-3" />}
            >
              Editar / Ver 3D
            </Button>
            <Button
              variant="danger-soft"
              size="icon-xs"
              onClick={() => onDelete(item)}
              icon={<Trash2 className="h-3 w-3" />}
              title="Eliminar objeto 3D"
            />
          </div>
        )}
      </div>
    </div>
  );
};
