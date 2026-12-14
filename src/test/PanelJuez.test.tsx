import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

const { mockHistorialApi } = vi.hoisted(() => ({
  mockHistorialApi: { registrar: vi.fn() },
}));
vi.mock("../api/historial", () => ({ historialApi: mockHistorialApi }));

function renderPanel() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PanelJuezPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
}

describe("PT-27 [HUS-05, RF-12] Bloqueo de votación oral", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEvaluacionApi.obtenerMiVoto.mockResolvedValue(null);
    mockEvaluacionApi.guardarVoto.mockResolvedValue(undefined);
    mockHistorialApi.registrar.mockResolvedValue(undefined);
  });

  it("mantiene bloqueados los criterios mientras el participante deletrea", async () => {
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      participante_actual_id: "participante-prueba",
      palabra_actual_id: "palabra-prueba",
      votacion_abierta: false,
      tipo_ronda: "regular",
      ronda_actual: 1,
      updated_at: new Date().toISOString(),
      participante: { nombre: "Ana", institucion: "UNAM" },
      palabra: { palabra: "necessary", ipa: "/IPA/", audio_url: null },
    });

    renderPanel();

    const botonesCero = await screen.findAllByRole("button", { name: "0" });
    expect(botonesCero).toHaveLength(3);
    botonesCero.forEach((boton) => expect(boton).toBeDisabled());
    expect(screen.getByText(/Votación bloqueada/i)).toBeInTheDocument();
  });

  it("permite emitir el voto después de terminar la participación", async () => {
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      participante_actual_id: "participante-prueba",
      palabra_actual_id: "palabra-prueba",
      votacion_abierta: true,
      tipo_ronda: "regular",
      ronda_actual: 1,
      updated_at: new Date().toISOString(),
      participante: { nombre: "Ana", institucion: "UNAM" },
      palabra: { palabra: "necessary", ipa: "/IPA/", audio_url: null },
    });

    renderPanel();

    const botonesCero = await screen.findAllByRole("button", { name: "0" });
    botonesCero.forEach((boton) => fireEvent.click(boton));
    expect(screen.getByRole("button", { name: /ENVIAR VOTO OFICIAL/i })).toBeEnabled();
  });
});

describe("PT-28 [HUS-05, RF-11/RF-12] Puntuación y corrección", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      participante_actual_id: "participante-prueba",
      palabra_actual_id: "palabra-prueba",
      votacion_abierta: true,
      tipo_ronda: "regular",
      ronda_actual: 1,
      updated_at: new Date().toISOString(),
      participante: { nombre: "Ana", institucion: "UNAM" },
      palabra: { palabra: "necessary", ipa: "/IPA/", audio_url: null },
    });
    mockEvaluacionApi.obtenerMiVoto.mockResolvedValue(null);
    mockEvaluacionApi.guardarVoto.mockResolvedValue(undefined);
    mockHistorialApi.registrar.mockResolvedValue(undefined);
  });

  it("suma tres criterios de 0 a 3 hasta un máximo de 9 y envía el voto", async () => {
    renderPanel();

    const botonesTres = await screen.findAllByRole("button", { name: "3" });
    botonesTres.forEach((boton) => fireEvent.click(boton));
    expect(screen.getByText((_, element) =>
      element?.tagName === "SPAN" && element.textContent?.trim() === "9 / 9",
    )).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /ENVIAR VOTO OFICIAL/i }));
    await waitFor(() => expect(mockEvaluacionApi.guardarVoto).toHaveBeenCalledWith(
      "torneo-prueba",
      expect.objectContaining({ enviado: true }),
    ));
  });

  it("solo permite corregir un voto después de enviarlo oficialmente", async () => {
    mockEvaluacionApi.obtenerMiVoto.mockResolvedValue({
      id: "voto-1",
      juez_id: "1",
      participante_id: "participante-prueba",
      palabra_id: "palabra-prueba",
      criterios: { deletreo: 2, pronunciacion: 2, fluidez: 2 },
      enviado: true,
    });

    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: /Corregir mi voto/i }));

    expect(screen.getAllByRole("button", { name: "2" }).every((button) => !button.hasAttribute("disabled"))).toBe(true);
    expect(screen.getByRole("button", { name: /ENVIAR VOTO OFICIAL/i })).toBeEnabled();
  });

  it("muestra el nombre del juez en el encabezado", async () => {
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      participante_actual_id: "participante-prueba",
      palabra_actual_id: "palabra-prueba",
      votacion_abierta: true,
      tipo_ronda: "regular",
      ronda_actual: 1,
      participante: { nombre: "Ana", institucion: "UNAM" },
      palabra: { palabra: "necessary", ipa: "/IPA/", audio_url: null },
    });
    mockEvaluacionApi.obtenerMiVoto.mockResolvedValue(null);

    renderPanel();

    expect(await screen.findByText("Juez")).toBeInTheDocument();
  });

  it("reinicia el puntaje si cambia el participante y la palabra del turno", async () => {
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      participante_actual_id: "participante-1",
      palabra_actual_id: "palabra-1",
      votacion_abierta: true,
      tipo_ronda: "regular",
      ronda_actual: 1,
      participante: { nombre: "Ana", institucion: "UNAM" },
      palabra: { palabra: "necessary", ipa: "/IPA/", audio_url: null },
    });
    mockEvaluacionApi.obtenerMiVoto.mockResolvedValue(null);

    const { queryClient } = renderPanel();
    const botonesTres = await screen.findAllByRole("button", { name: "3" });
    const botonesDos = screen.getAllByRole("button", { name: "2" });
    const botonesUno = screen.getAllByRole("button", { name: "1" });
    fireEvent.click(botonesTres[0]);
    fireEvent.click(botonesDos[1]);
    fireEvent.click(botonesUno[2]);

    expect(await screen.findByText((_, element) =>
      element?.tagName === "SPAN" && element.textContent?.trim() === "6 / 9",
    )).toBeInTheDocument();

    act(() => {
      queryClient.setQueryData(["estado-concurso-juez", "torneo-prueba"], {
        participante_actual_id: "participante-2",
        palabra_actual_id: "palabra-2",
        votacion_abierta: true,
        tipo_ronda: "regular",
        ronda_actual: 1,
        participante: { nombre: "Beatriz", institucion: "UNAM" },
        palabra: { palabra: "different", ipa: "/IPA/", audio_url: null },
      });
    });

    expect(await screen.findByText((_, element) =>
      element?.tagName === "SPAN" && element.textContent?.trim() === "0 / 9",
    )).toBeInTheDocument();
  });
});