/**
 * Capa de Presentación - Layout: SearchablePaletteDropdown
 * Responsabilidad Única (SRP): Selector desplegable genérico con buscador instantáneo,
 * altura máxima acotada con scroll y soporte nativo de arrastre (drag & drop) hacia el plano 2D.
 * Emplea los átomos Button e Input de @/presentation/components/ui.
 */
import React from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { Button, Input } from "@/presentation/components/ui";

export type PaletteDropdownTone = "sky" | "emerald";

export interface SearchablePaletteDropdownProps<T> {
  items: T[];
  selectedItem: T | null;
  getItemId: (item: T) => string;
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchPlaceholder: string;
  emptySearchLabel: string;
  placeholder: string;
  accentTone?: PaletteDropdownTone;
  onSelect: (item: T) => void;
  onDragStartItem: (e: React.DragEvent<HTMLDivElement>, item: T) => void;
  renderTriggerContent: (item: T) => React.ReactNode;
  renderOptionContent: (item: T, isSelected: boolean) => React.ReactNode;
}

const TONE_CLASSES: Record<
  PaletteDropdownTone,
  {
    triggerOpen: string;
    chevronOpen: string;
    inputFocus: string;
    optionSelected: string;
  }
> = {
  sky: {
    triggerOpen: "border-[#005BAA] ring-2 ring-sky-100",
    chevronOpen: "rotate-180 text-[#005BAA]",
    inputFocus: "focus:border-[#005BAA] focus:ring-[#005BAA]",
    optionSelected: "bg-sky-50 border-sky-200 text-sky-900 font-medium",
  },
  emerald: {
    triggerOpen: "border-emerald-500 ring-2 ring-emerald-100",
    chevronOpen: "rotate-180 text-emerald-600",
    inputFocus: "focus:border-emerald-500 focus:ring-emerald-500",
    optionSelected: "bg-emerald-50 border-emerald-200 text-emerald-950 font-medium",
  },
};

export function SearchablePaletteDropdown<T>({
  items,
  selectedItem,
  getItemId,
  isOpen,
  onToggleOpen,
  onClose,
  searchQuery,
  onSearchQueryChange,
  searchPlaceholder,
  emptySearchLabel,
  placeholder,
  accentTone = "sky",
  onSelect,
  onDragStartItem,
  renderTriggerContent,
  renderOptionContent,
}: SearchablePaletteDropdownProps<T>) {
  const tone = TONE_CLASSES[accentTone];
  const selectedId = selectedItem ? getItemId(selectedItem) : null;

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        size="md"
        fullWidth
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        className={`justify-between gap-2 rounded-xl px-3 py-2 text-left font-normal ${
          isOpen ? tone.triggerOpen : "border-slate-200 hover:border-slate-300 hover:bg-white"
        }`}
      >
        <div className="min-w-0 flex-1">
          {selectedItem ? (
            renderTriggerContent(selectedItem)
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
            isOpen ? tone.chevronOpen : ""
          }`}
        />
      </Button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={onClose} />
          <div className="absolute left-0 top-full mt-1.5 z-40 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl animate-fadeIn text-slate-800">
            {/* Buscador instantáneo */}
            <div className="mb-2">
              <Input
                type="text"
                inputSize="md"
                autoFocus
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder={searchPlaceholder}
                leftIcon={<Search className="h-3.5 w-3.5 text-slate-400" />}
                rightIcon={
                  searchQuery ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => onSearchQueryChange("")}
                      icon={<X className="h-3 w-3" />}
                      title="Limpiar búsqueda"
                      className="p-0.5 text-slate-400 hover:text-slate-600"
                    />
                  ) : undefined
                }
                className={`bg-slate-50 focus:bg-white border-slate-200 ${tone.inputFocus}`}
              />
            </div>

            {/* Lista acotada con scroll vertical y drag & drop directo */}
            <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
              {items.length > 0 ? (
                items.map((item) => {
                  const id = getItemId(item);
                  const isSelected = id === selectedId;
                  return (
                    <div
                      key={id}
                      draggable
                      onDragStart={(e) => onDragStartItem(e, item)}
                      onClick={() => {
                        onSelect(item);
                        onClose();
                      }}
                      className={`flex items-center justify-between gap-2 rounded-xl p-2 text-xs transition cursor-grab active:cursor-grabbing border ${
                        isSelected
                          ? tone.optionSelected
                          : "hover:bg-slate-50 border-transparent"
                      }`}
                      title="Arrastra directamente al plano o haz clic para seleccionar"
                    >
                      {renderOptionContent(item, isSelected)}
                    </div>
                  );
                })
              ) : (
                <div className="p-3 text-center text-xs text-slate-400">
                  {emptySearchLabel} &quot;{searchQuery}&quot;
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
