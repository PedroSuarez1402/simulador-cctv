/**
 * Capa de Presentación: Custom Hook useToast
 * Responsabilidad Única (SRP): Encapsular el estado de mensajes de notificación
 * contextuales temporales (Toast) y su temporizador de disolución automática.
 */
import { useCallback, useState } from "react";

export function useToast(autoDismissMs = 4200) {
  const [toast, setToast] = useState<string | null>(null);

  const notifyToast = useCallback(
    (msg: string) => {
      setToast(msg);
      setTimeout(() => {
        setToast((curr) => (curr === msg ? null : curr));
      }, autoDismissMs);
    },
    [autoDismissMs]
  );

  return {
    toast,
    notifyToast,
  };
}

