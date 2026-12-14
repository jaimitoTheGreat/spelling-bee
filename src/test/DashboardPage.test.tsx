import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DashboardPage } from "../routes/pages/DashboardPage";
import { renderWithTorneo, torneoPrueba } from "./renderWithTorneo";

const {
  mockEvaluacionApi,
  mockParticipantesApi,
  mockJuecesApi,
  mockVocabularioApi,
  mockResultadosApi,
  mockFrom,
} = vi.hoisted(() => ({
  mockEvaluacionApi: {
    obtenerEstado: vi.fn(),
    obtenerVotosTurno: vi.fn(),
    iniciarTurno: vi.fn(),
    iniciarTurnoAutomatico: vi.fn(),
    finalizarTurno: vi.fn(),
    avanzarTurno: vi.fn(),
    reiniciarTurno: vi.fn(),
    configurarRondas: vi.fn(),
    procesarCorte: vi.fn(),
    generarSecuenciaResultados: vi.fn(),
    resolverDesempateAutomatico: vi.fn(),
  },
  mockParticipantesApi: { listar: vi.fn() },
  mockJuecesApi: { listar: vi.fn(), toggleEstado: vi.fn() },
  mockVocabularioApi: { listar: vi.fn() },
  mockResultadosApi: { obtenerTablaClasificacion: vi.fn() },
  mockFrom: vi.fn(),
}));

vi.mock("../api/evaluacion", () => ({ evaluacionApi: mockEvaluacionApi }));
vi.mock("../api/participantes", () => ({ participantesApi: mockParticipantesApi }));
vi.mock("../api/jueces", () => ({ juecesApi: mockJuecesApi }));
vi.mock("../api/vocabulario", () => ({ vocabularioApi: mockVocabularioApi }));
vi.mock("../api/resultados", () => ({ resultadosApi: mockResultadosApi }));
vi.mock("../components/HistorialActividad", () => ({ HistorialActividad: () => null }));
vi.mock("../lib/supabase", () => ({ supabase: { from: mockFrom } }));

const estadoBase = {
  participante_actual_id: null,
  palabra_actual_id: null,
  votacion_abierta: false,
  tipo_ronda: "regular",
  ronda_actual: 1,
  updated_at: "2026-12-02T10:00:00.000Z",
  total_rondas: 3,
  secuencia_resultados: [],
  indice_secuencia: 0,
  mostrando_resultados: false,
  muerte_subita_intento: 0,
  participante: null,
  palabra: null,
};

const participantes = {
  data: [{ id: "p1", nombre: "Ana", institucion: "Nova", nivel_academico: "Licenciatura" }],
  total: 1,
};

const palabras = {
  data: [{ id: "w1", palabra: "example", nivel_mcer: "Fácil" }],
  total: 1,
};

function configureMocks({
  modo = "semiautomatico",
  estado = estadoBase,
  jueces = [],
  votos = [],
  empatados = [],
}: {
  modo?: "automatico" | "semiautomatico" | "manual";
  estado?: typeof estadoBase | Record<string, unknown>;
  jueces?: Array<{ id: string; nombre: string; estado: "activo" | "inactivo"; codigo: string }>;
  votos?: Array<{
    juez_id: string;
    participante_id?: string;
    enviado?: boolean;
    criterios: Record<string, number>;
  }>;
  empatados?: Array<{ id: string; nombre: string }>;
} = {}) {
  vi.clearAllMocks();
  mockEvaluacionApi.obtenerEstado.mockResolvedValue(estado);
  mockEvaluacionApi.obtenerVotosTurno.mockResolvedValue(votos);
  mockEvaluacionApi.iniciarTurno.mockResolvedValue(undefined);
  mockEvaluacionApi.iniciarTurnoAutomatico.mockResolvedValue(undefined);
  mockEvaluacionApi.resolverDesempateAutomatico.mockResolvedValue(undefined);
  mockParticipantesApi.listar.mockResolvedValue(participantes);
  mockJuecesApi.listar.mockResolvedValue(jueces);
  mockVocabularioApi.listar.mockResolvedValue(palabras);
  mockResultadosApi.obtenerTablaClasificacion.mockResolvedValue([]);

  mockFrom.mockImplementation((table: string) => {
    const secondEq = vi.fn().mockResolvedValue({
      data: table === "participantes" ? empatados : [],
      error: null,
    });
    const updateEq = vi.fn().mockResolvedValue({ data: null, error: null });
    return {
      select: vi.fn(() => ({ eq: vi.fn(() => ({ eq: secondEq })) })),
      update: vi.fn(() => ({ eq: updateEq })),
    };
  });

  return renderWithTorneo(
    <DashboardPage />,
    { ...torneoPrueba, modo_automatizacion: modo },
  );
}

describe("PT-20 [HUS-06, RF-02/RF-03] Cambio de modo", () => {
  it("actualiza el modo del torneo y habilita los controles correspondientes", async () => {
    configureMocks();
    const selectorModo = await screen.findByDisplayValue("Semiautomático");

    fireEvent.change(selectorModo, { target: { value: "manual" } });

    expect(await screen.findByText("Selecciona palabra...")).toBeInTheDocument();
    expect(mockFrom).toHaveBeenCalledWith("torneos");
  });
});

describe("PT-21 [HUS-06, RF-02/RF-03] Modo automático", () => {
  it("inicia el turno automático sin selectores manuales", async () => {
    configureMocks({ modo: "automatico" });

    const boton = await screen.findByRole("button", { name: /Siguiente Alumno \(Auto\)/i });
    expect(boton).toBeEnabled();
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    fireEvent.click(boton);
    await waitFor(() => expect(mockEvaluacionApi.iniciarTurnoAutomatico).toHaveBeenCalledWith("torneo-prueba"));
  });

  it("inicializa la ronda y renueva las listas usadas por la selección automática", async () => {
    const view = configureMocks({
      modo: "automatico",
      estado: { ...estadoBase, total_rondas: null },
    });
    const invalidar = vi.spyOn(view.queryClient, "invalidateQueries");
    mockEvaluacionApi.configurarRondas.mockResolvedValue(undefined);

    fireEvent.click(await screen.findByRole("button", { name: /Iniciar Torneo Oficial/i }));

    await waitFor(() => expect(mockEvaluacionApi.configurarRondas).toHaveBeenCalledWith("torneo-prueba"));
    await waitFor(() => expect(invalidar).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ["participantes-evaluados-ronda", "torneo-prueba"] }),
    ));
    expect(invalidar).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ["participantes-ordenados", "torneo-prueba"] }),
    );
  });
});

describe("PT-22 [HUS-06, RF-02/RF-03] Modo semiautomático", () => {
  it("permite elegir participante y deja la palabra al sorteo", async () => {
    configureMocks({ modo: "semiautomatico" });
    await screen.findByRole("option", { name: "Ana" });

    const selectores = screen.getAllByRole("combobox");
    expect(selectores).toHaveLength(2);
    expect(screen.queryByText("Selecciona palabra...")).not.toBeInTheDocument();

    fireEvent.change(selectores[1], { target: { value: "p1" } });
    fireEvent.click(screen.getByRole("button", { name: "Iniciar Turno" }));
    await waitFor(() => expect(mockEvaluacionApi.iniciarTurno).toHaveBeenCalledWith("torneo-prueba", "p1", ""));
  });
});

describe("PT-23 [HUS-06, RF-02/RF-03] Modo manual", () => {
  it("requiere seleccionar participante y palabra", async () => {
    configureMocks({ modo: "manual" });
    await screen.findByRole("option", { name: /example \(Fácil\)/i });
    const boton = screen.getByRole("button", { name: "Iniciar Turno" });
    expect(boton).toBeDisabled();

    const selectores = screen.getAllByRole("combobox");
    expect(selectores).toHaveLength(3);
    fireEvent.change(selectores[1], { target: { value: "p1" } });
    fireEvent.change(selectores[2], { target: { value: "w1" } });

    expect(boton).toBeEnabled();
    fireEvent.click(boton);
    await waitFor(() => expect(mockEvaluacionApi.iniciarTurno).toHaveBeenCalledWith("torneo-prueba", "p1", "w1"));
  });
});

describe("Bloqueo de avance al 100 % [HUS-05, RF-13]", () => {
  const estadoConVotacion = {
    ...estadoBase,
    participante_actual_id: "p1",
    palabra_actual_id: "w1",
    votacion_abierta: true,
    participante: participantes.data[0],
    palabra: palabras.data[0],
  };
  const cincoJueces = Array.from({ length: 5 }, (_, index) => ({
    id: `j${index + 1}`,
    nombre: `Juez ${index + 1}`,
    estado: "activo" as const,
    codigo: `SB-000${index + 1}`,
  }));
  const votosDeCuatro = cincoJueces.slice(0, 4).map((juez) => ({
    juez_id: juez.id,
    participante_id: "p1",
    enviado: true,
    criterios: { deletreo: 3, pronunciacion: 3, fluidez: 3 },
  }));
  const votosDeCinco = cincoJueces.map((juez) => ({
    juez_id: juez.id,
    participante_id: "p1",
    enviado: true,
    criterios: { deletreo: 3, pronunciacion: 3, fluidez: 3 },
  }));

  it("PT-24 bloquea el avance si falta el voto de un juez activo", async () => {
    configureMocks({ estado: estadoConVotacion, jueces: cincoJueces, votos: votosDeCuatro });

    const siguiente = await screen.findByRole("button", { name: /Siguiente Turno/i });
    await waitFor(() => expect(screen.getByText(/Votos:\s*4\s*\/\s*5/)).toBeInTheDocument());
    expect(siguiente).toBeDisabled();
  });

  it("PT-25 habilita el avance solo cuando están los cinco votos activos", async () => {
    configureMocks({ estado: estadoConVotacion, jueces: cincoJueces, votos: votosDeCinco });

    const siguiente = await screen.findByRole("button", { name: /Siguiente Turno/i });
    await waitFor(() => expect(siguiente).toBeEnabled());
    expect(screen.getByText("Votación 100% completada")).toBeInTheDocument();
  });

  it("PT-26 mantiene el bloqueo cuando no hay jueces activos", async () => {
    configureMocks({ estado: estadoConVotacion, jueces: [], votos: [] });

    const siguiente = await screen.findByRole("button", { name: /Siguiente Turno/i });
    expect(siguiente).toBeDisabled();
    expect(screen.getByText(/no hay jueces activos/i)).toBeInTheDocument();
  });
});

describe("Muerte Súbita automática", () => {
  const juez = { id: "j1", nombre: "Juez 1", estado: "activo" as const, codigo: "SB-1234" };
  const estadoMuerteSubita = {
    ...estadoBase,
    participante_actual_id: "p1",
    palabra_actual_id: "w1",
    votacion_abierta: true,
    tipo_ronda: "muerte_subita",
    muerte_subita_intento: 1,
  };

  it("resuelve solo cuando el voto oficial del turno está completo", async () => {
    configureMocks({
      estado: estadoMuerteSubita,
      jueces: [juez],
      votos: [{
        juez_id: juez.id,
        participante_id: "p1",
        enviado: true,
        criterios: { deletreo: 3, pronunciacion: 3, fluidez: 3 },
      }],
    });

    await waitFor(() => expect(mockEvaluacionApi.resolverDesempateAutomatico)
      .toHaveBeenCalledWith("torneo-prueba"));
  });

  it("no resuelve con votos incompletos o no oficiales", async () => {
    configureMocks({
      estado: estadoMuerteSubita,
      jueces: [juez],
      votos: [{
        juez_id: juez.id,
        participante_id: "p1",
        enviado: false,
        criterios: { deletreo: 3, pronunciacion: 3, fluidez: 3 },
      }],
    });

    await screen.findByRole("heading", { name: "Control de Turnos" });
    expect(mockEvaluacionApi.resolverDesempateAutomatico).not.toHaveBeenCalled();
  });

  it("marca la Muerte Súbita y solo reintenta una resolución fallida bajo petición", async () => {
    configureMocks({
      estado: estadoMuerteSubita,
      jueces: [juez],
      votos: [{
        juez_id: juez.id,
        participante_id: "p1",
        enviado: true,
        criterios: { deletreo: 3, pronunciacion: 3, fluidez: 3 },
      }],
    });
    mockEvaluacionApi.resolverDesempateAutomatico
      .mockRejectedValueOnce(new Error("No se pudo resolver el empate"))
      .mockResolvedValueOnce(undefined);

    expect(await screen.findByText("MUERTE SÚBITA · INTENTO 1")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Reintentar Muerte Súbita" })).toBeInTheDocument();
    expect(mockEvaluacionApi.resolverDesempateAutomatico).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar Muerte Súbita" }));

    await waitFor(() => expect(mockEvaluacionApi.resolverDesempateAutomatico).toHaveBeenCalledTimes(2));
  });

  it("inicia exactamente al participante empatado que se seleccionó", async () => {
    configureMocks({
      estado: {
        ...estadoBase,
        tipo_ronda: "muerte_subita",
        muerte_subita_intento: 1,
      },
      empatados: [
        { id: "p1", nombre: "Ana" },
        { id: "p2", nombre: "Luis" },
      ],
    });

    fireEvent.click((await screen.findAllByRole("button", { name: "Poner en Turno" }))[0]);

    await waitFor(() => expect(mockEvaluacionApi.iniciarTurno)
      .toHaveBeenCalledWith("torneo-prueba", "p1", ""));
  });

  it("ofrece iniciar el siguiente empatado automáticamente en modo automático", async () => {
    configureMocks({
      modo: "automatico",
      estado: {
        ...estadoBase,
        tipo_ronda: "muerte_subita",
        muerte_subita_intento: 1,
      },
      empatados: [
        { id: "p1", nombre: "Ana" },
        { id: "p2", nombre: "Luis" },
      ],
    });

    fireEvent.click(await screen.findByRole("button", { name: /Siguiente participante empatado \(Auto\)/i }));

    await waitFor(() => expect(mockEvaluacionApi.iniciarTurnoAutomatico)
      .toHaveBeenCalledWith("torneo-prueba"));
  });
});
