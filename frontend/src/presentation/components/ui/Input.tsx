/**
 * Capa de Presentación - Componente Atómico UI: Input
 * Campo de texto/número reutilizable con soporte para etiquetas, iconos, mensajes de error y tamaños.
 */
import React, { forwardRef } from "react";

export type InputSize = "sm" | "md" | "lg";

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: string;
  labelRight?: React.ReactNode;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  inputSize?: InputSize;
  fullWidth?: boolean;
}

const sizeStyles: Record<InputSize, string> = {
  sm: "px-2 py-1 text-xs rounded-md",
  md: "px-2.5 py-1.5 text-xs rounded-lg",
  lg: "px-3.5 py-2.5 text-sm rounded-lg",
};

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    labelRight,
    error,
    helperText,
    leftIcon,
    rightIcon,
    inputSize = "md",
    fullWidth = true,
    className = "",
    disabled,
    id,
    ...props
  },
  ref
) {
  const inputId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, "-")}` : undefined);

  return (
    <div className={`flex flex-col gap-1 ${fullWidth ? "w-full" : ""}`}>
      {(label || labelRight) && (
        <div className="flex items-center justify-between text-slate-600 font-medium text-[11px]">
          {label && (
            <label htmlFor={inputId} className="cursor-pointer">
              {label}
            </label>
          )}
          {labelRight && <div>{labelRight}</div>}
        </div>
      )}

      <div className="relative flex items-center">
        {leftIcon && (
          <div className="absolute left-2.5 pointer-events-none flex items-center justify-center text-slate-400">
            {leftIcon}
          </div>
        )}

        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          className={`w-full border bg-white text-slate-800 shadow-2xs transition-colors outline-hidden focus:ring-1 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed ${
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500"
              : "border-slate-300 focus:border-[#005BAA] focus:ring-[#005BAA]"
          } ${sizeStyles[inputSize]} ${leftIcon ? "pl-8" : ""} ${
            rightIcon ? "pr-8" : ""
          } ${className}`}
          {...props}
        />

        {rightIcon && (
          <div className="absolute right-2.5 flex items-center justify-center">
            {rightIcon}
          </div>
        )}
      </div>

      {error ? (
        <span className="text-[10.5px] font-medium text-rose-600 animate-fadeIn">{error}</span>
      ) : helperText ? (
        <span className="text-[10.5px] text-slate-400">{helperText}</span>
      ) : null}
    </div>
  );
});

