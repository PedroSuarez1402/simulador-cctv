/**
 * Capa de Presentación - Layout: LibraryObjectRow
 * Responsabilidad Única (SRP): Fila compacta y arrastrable de objeto 3D en LibraryPalette,
 * mostrando una miniatura 3D generada bajo demanda (glbThumbnailGenerator + IntersectionObserver)
 * en lugar del icono genérico de cubo.
 */
import React, { useEffect, useRef, useState } from "react";
import { Box, GripVertical, Loader2, Plus } from "lucide-react";
import { SceneObjectCatalogItem } from "@/domain/types";
import { glbThumbnailGenerator } from "@/infrastructure/three/GlbThumbnailGenerator";
import { Button } from "@/presentation/components/ui";

export interface LibraryObjectRowProps {
  obj: SceneObjectCatalogItem;
  categoryLabel?: string;
  showCategoryBadge?: boolean;
  onQuickAddObject?: (id: string) => void;
}

export const LibraryObjectRow: React.FC<LibraryObjectRowProps> = ({
  obj,
  categoryLabel,
  showCategoryBadge = false,
  onQuickAddObject,
}) => {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [remoteThumbFailed, setRemoteThumbFailed] = useState(false);
  const hasRemoteThumb = Boolean(obj.thumbnailUrl) && !remoteThumbFailed;

  const [thumbUrl, setThumbUrl] = useState<string | null>(() =>
    hasRemoteThumb
      ? null
      : glbThumbnailGenerator.getCachedSync({
          objectId: obj.id,
          glbUrl: obj.glbUrl,
          widthM: obj.widthM,
          heightM: obj.heightM,
          depthM: obj.depthM,
        })
  );
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    setRemoteThumbFailed(false);
  }, [obj.thumbnailUrl]);

  useEffect(() => {
    if (hasRemoteThumb) {
      setThumbUrl(null);
      setLoadFailed(false);
      return;
    }

    const syncHit = glbThumbnailGenerator.getCachedSync({
      objectId: obj.id,
      glbUrl: obj.glbUrl,
      widthM: obj.widthM,
      heightM: obj.heightM,
      depthM: obj.depthM,
    });
    if (syncHit) {
      setThumbUrl(syncHit);
      setLoadFailed(false);
      return;
    }

    setThumbUrl(null);
    setLoadFailed(false);

    const el = rowRef.current;
    if (!el || !obj.glbUrl) return;

    let cancelled = false;
    let started = false;

    const triggerLoad = () => {
      if (started) return;
      started = true;
      glbThumbnailGenerator
        .getThumbnail({
          objectId: obj.id,
          glbUrl: obj.glbUrl,
          widthM: obj.widthM,
          heightM: obj.heightM,
          depthM: obj.depthM,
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
      { rootMargin: "100px" }
    );
    observer.observe(el);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [
    hasRemoteThumb,
    obj.id,
    obj.glbUrl,
    obj.widthM,
    obj.heightM,
    obj.depthM,
  ]);

  const activeImgSrc = hasRemoteThumb ? (obj.thumbnailUrl ?? null) : thumbUrl;

  return (
    <div
      ref={rowRef}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-cctv-preset-type", obj.id);
      }}
      className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-1.5 transition hover:border-emerald-500 hover:bg-emerald-50/40 cursor-grab active:cursor-grabbing"
      title="Arrastra al plano o pulsa +"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-emerald-600" />

        {/* Miniatura 3D compacta en lugar del icono genérico de cubo */}
        <div className="relative flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
          {activeImgSrc ? (
            <img
              src={activeImgSrc}
              alt={obj.name}
              loading="lazy"
              draggable={false}
              onError={() => {
                if (hasRemoteThumb) setRemoteThumbFailed(true);
              }}
              className="pointer-events-none h-full w-full select-none object-contain"
            />
          ) : loadFailed ? (
            <Box
              className="h-4 w-4"
              style={{ color: obj.accentHex || "#10b981" }}
            />
          ) : (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
          )}
          <span
            className="pointer-events-none absolute top-1 left-1 h-2 w-2 rounded-full border border-white/70"
            style={{ backgroundColor: obj.accentHex || "#10b981" }}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="truncate text-[11.5px] font-semibold text-slate-900">
            {obj.name}
          </div>
          <div className="flex items-center gap-1 truncate font-mono text-[10px] text-slate-500">
            <span>
              {obj.widthM}×{obj.depthM}×{obj.heightM}m ·{" "}
              {obj.blocksVision ? "Ocluye" : "Objetivo"}
            </span>
          </div>
          {showCategoryBadge && categoryLabel && (
            <span className="mt-0.5 inline-block rounded bg-slate-200/70 px-1 py-0.2 text-[9px] font-medium text-slate-600">
              {categoryLabel}
            </span>
          )}
        </div>
      </div>

      {onQuickAddObject && (
        <Button
          type="button"
          variant="outline"
          size="icon-xs"
          onClick={() => onQuickAddObject(obj.id)}
          icon={<Plus className="h-3 w-3 text-emerald-700" />}
          title="Añadir objeto al centro del plano"
          aria-label={`Añadir ${obj.name}`}
        />
      )}
    </div>
  );
};
