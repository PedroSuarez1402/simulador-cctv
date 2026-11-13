/**
 * Capa de Presentación - Componente Atómico UI: Button
 * Botón reutilizable con variantes semánticas, tamaños y soporte para iconos y estados de carga.
 */
import React, { forwardRef } from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "danger"
  | "danger-soft"
  | "ghost"
  | "success"
  | "warning"
  | "teal"
  | "indigo"
  | "inverse"
  | "white";

export type ButtonSize =
  | "xs"
  | "sm"
  | "md"
  | "lg"
  | "icon-xs"
  | "icon-sm"
  | "icon-md";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
  iconPosition?: "left" | "right";
  isLoading?: boolean;
  fullWidth?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[#005BAA] hover:bg-[#004a8c] text-white shadow-2xs border border-transparent focus-visible:ring-[#005BAA]",
  secondary:
    "bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs focus-visible:ring-slate-400",
  outline:
    "bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs focus-visible:ring-slate-400",
  danger:
    "bg-rose-600 hover:bg-rose-700 text-white shadow-2xs border border-transparent focus-visible:ring-rose-500",
  "danger-soft":
    "bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 shadow-2xs focus-visible:ring-rose-400",
  ghost:
    "bg-transparent hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-transparent focus-visible:ring-slate-400",
  success:
    "bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs border border-transparent focus-visible:ring-emerald-500",
  warning:
    "bg-amber-600 hover:bg-amber-700 text-white shadow-2xs border border-transparent focus-visible:ring-amber-500",
  teal:
    "bg-teal-600 hover:bg-teal-700 text-white shadow-2xs border border-transparent focus-visible:ring-teal-500",
  indigo:
    "bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs border border-transparent focus-visible:ring-indigo-500",
  inverse:
    "bg-white/15 hover:bg-white/25 text-white border border-white/25 shadow-2xs focus-visible:ring-white/80",
  white:
    "bg-white hover:bg-sky-50 text-[#005BAA] border border-white shadow-xs focus-visible:ring-white",
};

const sizeStyles: Record<ButtonSize, string> = {
  xs: "px-2 py-0.5 text-[11px] font-medium rounded-md gap-1",
  sm: "px-2.5 py-1 text-xs font-medium rounded-lg gap-1.5",
  md: "px-3 py-1.5 text-xs font-semibold rounded-lg gap-1.5",
  lg: "px-4 py-2.5 text-sm font-semibold rounded-lg gap-2",
  "icon-xs": "p-1 rounded-md",
  "icon-sm": "p-1.5 rounded-lg",
  "icon-md": "p-2 rounded-xl",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    children,
    variant = "secondary",
    size = "md",
    icon,
    iconPosition = "left",
    isLoading = false,
    fullWidth = false,
    className = "",
    disabled,
    type = "button",
    ...props
  },
  ref
) {
  const isDisabled = disabled || isLoading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center transition-all select-none cursor-pointer outline-hidden focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed ${
        variantStyles[variant]
      } ${sizeStyles[size]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {isLoading ? (
        <>
          <span className="h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
          {children && <span>{children}</span>}
        </>
      ) : (
        <>
          {icon && iconPosition === "left" && (
            <span className="shrink-0 flex items-center justify-center">{icon}</span>
          )}
          {children && <span className="inline-flex items-center gap-1">{children}</span>}
          {icon && iconPosition === "right" && (
            <span className="shrink-0 flex items-center justify-center">{icon}</span>
          )}
        </>
      )}
    </button>
  );
});

