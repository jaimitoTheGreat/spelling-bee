/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, type ReactNode } from "react";

export interface Torneo {
  id: string;
  nombre: string;
  anio: number;
  created_at?: string;
  estado: "activo" | "finalizado";
  modo_automatizacion: "automatico" | "semiautomatico" | "manual";
}

interface TorneoContextType {
  torneoActual: Torneo | null;
  setTorneoActual: (torneo: Torneo) => void;
  limpiarTorneo: () => void;
}

const TorneoContext = createContext<TorneoContextType | null>(null);

export function TorneoProvider({ children }: { children: ReactNode }) {
  const [torneoActual, setTorneoState] = useState<Torneo | null>(() => {
    const guardado = localStorage.getItem("@spelling-bee:torneo");
    if (guardado) {
      try {
        return JSON.parse(guardado) as Torneo;
      } catch (e) {
        console.error("Error al cargar torneo", e);
      }
    }
    return null;
  });

  const setTorneoActual = (torneo: Torneo) => {
    setTorneoState(torneo);
    localStorage.setItem("@spelling-bee:torneo", JSON.stringify(torneo));
  };

  const limpiarTorneo = () => {
    setTorneoState(null);
    localStorage.removeItem("@spelling-bee:torneo");
  };

  return (
    <TorneoContext.Provider value={{ torneoActual, setTorneoActual, limpiarTorneo }}>
      {children}
    </TorneoContext.Provider>
  );
}

export function useTorneo() {
  const ctx = useContext(TorneoContext);
  if (!ctx) throw new Error("useTorneo debe usarse dentro de TorneoProvider");
  return ctx;
}