import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProyeccionPage } from "../routes/pages/ProyeccionPage";
import { renderWithTorneo } from "./renderWithTorneo";

const { mockEvaluacionApi, mockJuecesApi, mockFrom, mockUpdate, mockEq, mockReproducirPalabra } = vi.hoisted(() => {
  const mockEq = vi.fn();
  const mockUpdate = vi.fn(() => ({ eq: mockEq }));
  const mockFrom = vi.fn(() => ({ update: mockUpdate }));

  return {
    mockEvaluacionApi: {
      obtenerEstado: vi.fn(),
      obtenerVotosTurno: vi.fn(),
    },
    mockJuecesApi: { listar: vi.fn() },
    mockFrom,
    mockUpdate,
    mockEq,
    mockReproducirPalabra: vi.fn(),
  };
});

vi.mock("../api/evaluacion", () => ({ evaluacionApi: mockEvaluacionApi }));
vi.mock("../api/jueces", () => ({ juecesApi: mockJuecesApi }));
vi.mock("../lib/supabase", () => ({ supabase: { from: mockFrom } }));
vi.mock("../utils/audio", () => ({ reproducirPalabra: mockReproducirPalabra }));

beforeEach(() => {
  mockReproducirPalabra.mockResolvedValue(undefined);
});

const estadoBase = {
  participante_actual_id: "participante-1",
  palabra_actual_id: "palabra-1",
  votacion_abierta: false,
  tipo_ronda: "regular",
  ronda_actual: 1,
  updated_at: "2026-12-02T10:00:00.000Z",
  total_rondas: 3,
  secuencia_resultados: [],
  indice_secuencia: 0,
  mostrando_resultados: false,
  participante: { id: "participante-1", nombre: "Ana Sofía", institucion: "Nova" },
  palabra: { id: "palabra-1", palabra: "necessary", ipa: "/ˈnesəˌseri/", nivel_mcer: "Fácil", audio_url: null },
};

describe("PT-29 [HUS-07, RF-16, RIU-03] Proyección regular", () => {
  let finalizarAudio: (() => void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    finalizarAudio = undefined;
    mockReproducirPalabra.mockImplementation(() => new Promise<void>((resolve) => {
      finalizarAudio = resolve;
    }));
    mockEvaluacionApi.obtenerEstado.mockResolvedValue(estadoBase);
    mockEvaluacionApi.obtenerVotosTurno.mockResolvedValue([]);
    mockJuecesApi.listar.mockResolvedValue([]);
    mockEq.mockResolvedValue({ data: null, error: null });
  });

  it("oculta la palabra hasta que termina la pronunciación", async () => {
    renderWithTorneo(<ProyeccionPage />);

    expect(await screen.findByText("Ana Sofía")).toBeInTheDocument();
    expect(screen.queryByText("necessary")).not.toBeInTheDocument();
    expect(await screen.findByText("Pronunciando...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Repetir audio de la palabra" })).toBeInTheDocument();

    await act(async () => {
      finalizarAudio?.();
    });
    expect(screen.queryByRole("heading", { name: "NECESSARY" })).not.toBeInTheDocument();
    expect(screen.getByText("El participante está deletreando...")).toBeInTheDocument();
  });

  it("muestra la palabra solo cuando se abre la deliberación", async () => {
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      ...estadoBase,
      votacion_abierta: true,
    });

    renderWithTorneo(<ProyeccionPage />);

    expect(await screen.findByRole("heading", { name: "NECESSARY" })).toBeInTheDocument();
  });
});

describe("PT-30 [HUS-07, RF-16, RIU-06] Proyección de Muerte Súbita", () => {
  let finalizarAudio: (() => void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    finalizarAudio = undefined;
    mockReproducirPalabra.mockImplementation(() => new Promise<void>((resolve) => {
      finalizarAudio = resolve;
    }));
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      ...estadoBase,
      tipo_ronda: "muerte_subita",
      ronda_actual: 2,
      palabra: { ...estadoBase.palabra, nivel_mcer: "Media" },
    });
    mockEvaluacionApi.obtenerVotosTurno.mockResolvedValue([]);
    mockJuecesApi.listar.mockResolvedValue([
      { id: "juez-1", nombre: "Juez", estado: "activo", codigo: "SB-1234" },
    ]);
  });

  it("distingue el desempate y muestra la palabra del nivel activo", async () => {
    renderWithTorneo(<ProyeccionPage />);

    expect(await screen.findByText("MUERTE SÚBITA")).toBeInTheDocument();
    expect(screen.getByText("NIVEL ACTIVO: Media")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /necessary/i })).not.toBeInTheDocument();
    await act(async () => {
      finalizarAudio?.();
    });
    expect(screen.queryByRole("heading", { name: /necessary/i })).not.toBeInTheDocument();
  });

  it("revela la palabra de Muerte Súbita al abrirse la votación", async () => {
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      ...estadoBase,
      votacion_abierta: true,
      tipo_ronda: "muerte_subita",
      ronda_actual: 2,
      palabra: { ...estadoBase.palabra, nivel_mcer: "Media" },
    });
    mockEvaluacionApi.obtenerVotosTurno.mockResolvedValue([]);
    mockJuecesApi.listar.mockResolvedValue([]);

    renderWithTorneo(<ProyeccionPage />);

    expect(await screen.findByRole("heading", { name: /necessary/i })).toBeInTheDocument();
  });
});

describe("PT-31 [HUS-07, RF-17] Secuencia del Top 3", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      ...estadoBase,
      participante_actual_id: null,
      ronda_actual: 3,
      mostrando_resultados: true,
      secuencia_resultados: ["Celia", "Beto", "Ana"],
      indice_secuencia: 0,
    });
    mockEvaluacionApi.obtenerVotosTurno.mockResolvedValue([]);
    mockJuecesApi.listar.mockResolvedValue([]);
    mockEq.mockResolvedValue({ data: null, error: null });
  });

  it("revela posiciones en orden ascendente y avanza una persona por acción", async () => {
    renderWithTorneo(<ProyeccionPage />);

    expect(await screen.findByText("Tercer lugar")).toBeInTheDocument();
    expect(screen.getByText("Celia")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));

    expect(mockFrom).toHaveBeenCalledWith("estado_concurso");
    expect(mockUpdate).toHaveBeenCalledWith({ indice_secuencia: 1 });
    expect(mockEq).toHaveBeenCalledWith("torneo_id", "torneo-prueba");
  });

  it("muestra eliminados del intento de Muerte Súbita antes de reanudar el desempate", async () => {
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      ...estadoBase,
      participante_actual_id: null,
      tipo_ronda: "muerte_subita",
      ronda_actual: 2,
      mostrando_resultados: true,
      secuencia_resultados: ["Diego"],
      indice_secuencia: 0,
      cantidad_eliminados: 1,
    });

    renderWithTorneo(<ProyeccionPage />);

    expect(await screen.findByText("Resultados Ronda 2")).toBeInTheDocument();
    expect(screen.getByText("Diego")).toBeInTheDocument();
    expect(screen.getByText("Eliminado")).toBeInTheDocument();
  });

  it("presenta los eliminados antes del Top 3 en la ronda final", async () => {
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      ...estadoBase,
      participante_actual_id: null,
      ronda_actual: 3,
      mostrando_resultados: true,
      secuencia_resultados: ["Diego", "Celia", "Beto", "Ana"],
      indice_secuencia: 1,
      cantidad_eliminados: 1,
    });

    renderWithTorneo(<ProyeccionPage />);

    expect(await screen.findByText("Tercer lugar")).toBeInTheDocument();
    expect(screen.getByText("Celia")).toBeInTheDocument();
    expect(screen.getByText("Posición 3 de 3")).toBeInTheDocument();
  });

  it("reserva la posición de campeón para el último participante revelado", async () => {
    mockEvaluacionApi.obtenerEstado.mockResolvedValue({
      ...estadoBase,
      participante_actual_id: null,
      ronda_actual: 3,
      mostrando_resultados: true,
      secuencia_resultados: ["Celia", "Beto", "Ana"],
      indice_secuencia: 2,
    });

    renderWithTorneo(<ProyeccionPage />);

    expect(await screen.findByText("¡Campeón!")).toBeInTheDocument();
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("Posición 1 de 3")).toBeInTheDocument();
  });
});
