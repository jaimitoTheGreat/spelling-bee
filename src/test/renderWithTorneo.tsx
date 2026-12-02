import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { TorneoProvider, type Torneo } from "../context/ToneoContext";

export const torneoPrueba: Torneo = {
  id: "torneo-prueba",
  nombre: "Torneo de prueba",
  anio: 2026,
  estado: "activo",
  modo_automatizacion: "semiautomatico",
};

export function renderWithTorneo(
  ui: ReactElement,
  torneo: Torneo = torneoPrueba,
) {
  localStorage.setItem("@spelling-bee:torneo", JSON.stringify(torneo));
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <TorneoProvider>{ui}</TorneoProvider>
      </QueryClientProvider>,
    ),
  };
}
