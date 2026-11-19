/**
 * Capa de Presentación - Componente Atómico UI: MenuItem
 * Elemento de menú desplegable reutilizable, siempre alineado a la izquierda y con
 * espaciado uniforme. Soporta dos modos:
 *  - Acción: se renderiza como <button> (prop `onClick`).
 *  - Selector de archivo: se renderiza como <label> con un <input type="file"> oculto (prop `onFileSelect`).
 */
import React from "react";

export type MenuItemTone = "default" | "danger";

interface MenuItemBaseProps {
  icon?: React.ReactNode;
  children: React.ReactNode;
  rightElement?: React.ReactNode;
  tone?: MenuItemTone;
  disabled?: boolean;
  isLoading?: boolean;
  title?: string;
}

interface MenuItemActionProps extends MenuItemBaseProps {
  onClick: () => void;
  onFileSelect?: never;
  accept?: never;
}

interface MenuItemFileProps extends MenuItemBaseProps {
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  accept?: string;
  onClick?: never;
}

export type MenuItemProps = MenuItemActionProps | MenuItemFileProps;

const toneStyles: Record<MenuItemTone, string> = {
  default: "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
  danger: "text-rose-600 hover:bg-rose-50 hover:text-rose-700",
};

export const MenuItem: React.FC<MenuItemProps> = (props) => {
  const {
    icon,
    children,
    rightElement,
    tone = "default",
    disabled = false,
    isLoading = false,
    title,
  } = props;
  const isDisabled = disabled || isLoading;

  const className = `flex w-full items-center justify-start gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors select-none ${
    isDisabled ? "opacity-50 cursor-not-allowed" : `cursor-pointer ${toneStyles[tone]}`
  }`;

  const content = (
    <>
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
        {isLoading ? (
          <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
        ) : (
          icon
        )}
      </span>
      <span className="flex-1 truncate">{children}</span>
      {rightElement && <span className="shrink-0">{rightElement}</span>}
    </>
  );

  if ("onFileSelect" in props && props.onFileSelect) {
    const { onFileSelect, accept } = props;
    return (
      <label className={className} title={title}>
        {content}
        <input
          type="file"
          accept={accept}
          disabled={isDisabled}
          onChange={onFileSelect}
          className="hidden"
        />
      </label>
    );
  }

  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={isDisabled}
      className={className}
      title={title}
    >
      {content}
    </button>
  );
};

/** Encabezado de sección dentro de un menú desplegable. */
export const MenuSectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
    {children}
  </div>
);

/** Divisor horizontal entre secciones de un menú desplegable. */
export const MenuDivider: React.FC = () => <div className="my-1 border-t border-slate-100" />;

