import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProyeccionPage } from "../routes/pages/ProyeccionPage";
import { renderWithTorneo } from "./renderWithTorneo";

const { mockEvaluacionApi, mockJuecesApi, mockFrom, mockUpdate, mockEq } = vi.hoisted(() => {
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
  };
});

vi.mock("../api/evaluacion", () => ({ evaluacionApi: mockEvaluacionApi }));
vi.mock("../api/jueces", () => ({ juecesApi: mockJuecesApi }));
vi.mock("../lib/supabase", () => ({ supabase: { from: mockFrom } }));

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
  beforeEach(() => {
    vi.clearAllMocks();
    mockEvaluacionApi.obtenerEstado.mockResolvedValue(estadoBase);
    mockEvaluacionApi.obtenerVotosTurno.mockResolvedValue([]);
    mockJuecesApi.listar.mockResolvedValue([]);
    mockEq.mockResolvedValue({ data: null, error: null });
  });

  it("muestra al participante, oculta la palabra y permite repetir el audio", async () => {
    renderWithTorneo(<ProyeccionPage />);

    expect(await screen.findByText("Ana Sofía")).toBeInTheDocument();
    expect(screen.queryByText("necessary")).not.toBeInTheDocument();
    expect(await screen.findByText("Escuchando...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Repetir audio de la palabra" })).toBeInTheDocument();
  });
});

describe("PT-30 [HUS-07, RF-16, RIU-06] Proyección de Muerte Súbita", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    expect(screen.getByRole("heading", { name: /necessary/i })).toBeInTheDocument();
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
