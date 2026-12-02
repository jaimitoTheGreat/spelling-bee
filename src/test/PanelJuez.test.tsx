import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { PanelJuezPage } from "../routes/pages/PanelJuezPage";

const { mockEvaluacionApi } = vi.hoisted(() => ({
  mockEvaluacionApi: {
    obtenerEstado: vi.fn(),
    obtenerMiVoto: vi.fn(),
    guardarVoto: vi.fn(),
  },
}));

vi.mock("../api/evaluacion", () => ({
  evaluacionApi: mockEvaluacionApi,
}));

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "1",
      nombre: "Juez",
      rol: "juez",
      torneo_id: "torneo-prueba",
    },
    logout: vi.fn(),
  }),
}));

describe("Panel del Juez - Bloqueo de Votación", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEvaluacionApi.obtenerMiVoto.mockResolvedValue(null);
  });

  it.each([
    { votacionAbierta: false, deshabilitados: true },
    { votacionAbierta: true, deshabilitados: false },
  ])(
    "habilita la rúbrica según el estado de votación",
    async ({ votacionAbierta, deshabilitados }) => {
      mockEvaluacionApi.obtenerEstado.mockResolvedValue({
        participante_actual_id: "participante-prueba",
        palabra_actual_id: "palabra-prueba",
        votacion_abierta: votacionAbierta,
        tipo_ronda: "regular",
        ronda_actual: 1,
        updated_at: new Date().toISOString(),
        participante: {
          nombre: "Ana",
          institucion: "UNAM",
        },
        palabra: {
          palabra: "necessary",
          ipa: "/IPA/",
          audio_url: null,
        },
      });

      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
        },
      });

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PanelJuezPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

      const botonesCero = await screen.findAllByRole("button", {
        name: "0",
      });

      expect(botonesCero).toHaveLength(3);

      for (const boton of botonesCero) {
        if (deshabilitados) {
          expect(boton).toBeDisabled();
        } else {
          expect(boton).toBeEnabled();
        }
      }
    }
  );
});