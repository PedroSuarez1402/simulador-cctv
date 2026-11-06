/**
 * Capa de Presentación - Componente Atómico UI: Select
 * Menú desplegable reutilizable con soporte para etiquetas, opciones tipadas o hijos `<option>`, y estados de error.
 */
import React, { forwardRef } from "react";

export type SelectSize = "sm" | "md" | "lg";

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  label?: string;
  labelRight?: React.ReactNode;
  error?: string;
  helperText?: string;
  options?: SelectOption[];
  selectSize?: SelectSize;
  fullWidth?: boolean;
}

const sizeStyles: Record<SelectSize, string> = {
  sm: "px-2 py-1 text-xs rounded-md",
  md: "px-2.5 py-1.5 text-xs rounded-lg",
  lg: "px-3.5 py-2.5 text-sm rounded-lg",
};

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    label,
    labelRight,
    error,
    helperText,
    options,
    selectSize = "md",
    fullWidth = true,
    className = "",
    disabled,
    children,
    id,
    ...props
  },
  ref
) {
  const selectId = id || (label ? `select-${label.toLowerCase().replace(/\s+/g, "-")}` : undefined);

  return (
    <div className={`flex flex-col gap-1 ${fullWidth ? "w-full" : ""}`}>
      {(label || labelRight) && (
        <div className="flex items-center justify-between text-slate-600 font-medium text-[11px]">
          {label && (
            <label htmlFor={selectId} className="cursor-pointer">
              {label}
            </label>
          )}
          {labelRight && <div>{labelRight}</div>}
        </div>
      )}

      <select
        ref={ref}
        id={selectId}
        disabled={disabled}
        className={`w-full border bg-white text-slate-800 shadow-2xs transition-colors outline-hidden font-medium cursor-pointer focus:ring-1 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed ${
          error
            ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500"
            : "border-slate-300 focus:border-[#005BAA] focus:ring-[#005BAA]"
        } ${sizeStyles[selectSize]} ${className}`}
        {...props}
      >
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))
          : children}
      </select>

      {error ? (
        <span className="text-[10.5px] font-medium text-rose-600 animate-fadeIn">{error}</span>
      ) : helperText ? (
        <span className="text-[10.5px] text-slate-400">{helperText}</span>
      ) : null}
    </div>
  );
});

