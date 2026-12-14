import { beforeEach, describe, expect, it, vi } from "vitest";
import { evaluacionApi } from "../api/evaluacion";

const { mockFrom, mockUpdate, mockRpc } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockUpdate: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("../lib/supabase", () => ({ supabase: { from: mockFrom, rpc: mockRpc } }));

let estadoPrueba: Record<string, unknown>;
let participantesPrueba: Array<{ id: string }>;
let evaluacionesPrueba: Array<Record<string, unknown>>;
let palabrasPrueba: Array<{ id: string }>;

function createQuery(table: string) {
  const query = {
    select: vi.fn(),
    update: vi.fn((values: unknown) => {
      mockUpdate(table, values);
      return query;
    }),
    eq: vi.fn(),
    order: vi.fn(),
    single: vi.fn(),
    maybeSingle: vi.fn(),
    limit: vi.fn(),
    then: (resolve: (result: { data: unknown[] | null; error: null }) => unknown) =>
      Promise.resolve({
        data: table === "evaluaciones" ? evaluacionesPrueba : null,
        error: null,
      }).then(resolve),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.order.mockReturnValue(query);
  query.single.mockResolvedValue({
    data: estadoPrueba,
    error: null,
  });
  query.maybeSingle.mockResolvedValue({
    data: participantesPrueba[0] ?? null,
    error: null,
  });
  query.limit.mockResolvedValue({
    data: table === "participantes" ? participantesPrueba : palabrasPrueba,
    error: null,
  });
  return query;
}

describe("Recuperación del intento de Muerte Súbita", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    estadoPrueba = {
      ronda_actual: 2,
      tipo_ronda: "muerte_subita",
      participante_actual_id: "participante-1",
      palabra_actual_id: "palabra-1",
      votacion_abierta: true,
      muerte_subita_intento: 0,
    };
    participantesPrueba = [{ id: "participante-1" }];
    evaluacionesPrueba = [];
    palabrasPrueba = [{ id: "palabra-1" }];
    mockFrom.mockImplementation((table: string) => createQuery(table));
    mockRpc.mockResolvedValue({
      data: { esperando: true, reiniciado: true },
      error: null,
    });
  });

  it("delega la resolución y recuperación del intento a la transacción de Supabase", async () => {
    await expect(evaluacionApi.resolverDesempateAutomatico("torneo-1"))
      .resolves.toEqual({ esperando: true, reiniciado: true });

    expect(mockRpc).toHaveBeenCalledWith("resolver_desempate_atomico", {
      p_torneo_id: "torneo-1",
    });
  });

  it("delega el corte completo a una transacción de Supabase", async () => {
    mockRpc.mockResolvedValueOnce({
      data: { avanza: true, empate: false, finalizado: false, ronda: 1 },
      error: null,
    });

    await expect(evaluacionApi.procesarCorte("torneo-1"))
      .resolves.toEqual({ avanza: true, empate: false, finalizado: false, ronda: 1 });
    expect(mockRpc).toHaveBeenCalledWith("procesar_corte_atomico", {
      p_torneo_id: "torneo-1",
    });
  });

  it("activa el primer intento al iniciar un turno de un desempate antiguo", async () => {
    await evaluacionApi.iniciarTurno("torneo-1", "participante-1");

    expect(mockUpdate).toHaveBeenCalledWith("estado_concurso", expect.objectContaining({
      participante_actual_id: "participante-1",
      muerte_subita_intento: 1,
    }));
  });

  it("selecciona solo empatados sin voto oficial en el intento actual", async () => {
    estadoPrueba = {
      ...estadoPrueba,
      muerte_subita_intento: 2,
      participante_actual_id: null,
      palabra_actual_id: null,
      votacion_abierta: false,
    };
    participantesPrueba = [{ id: "p1" }, { id: "p2" }];
    evaluacionesPrueba = [
      { participante_id: "p1", enviado: true, muerte_subita_intento: 1 },
      { participante_id: "p2", enviado: true, muerte_subita_intento: 2 },
    ];

    await evaluacionApi.iniciarTurnoAutomatico("torneo-1");

    expect(mockUpdate).toHaveBeenCalledWith("estado_concurso", expect.objectContaining({
      participante_actual_id: "p1",
    }));
  });

  it("no marca un voto no enviado como turno ya atendido", async () => {
    estadoPrueba = {
      ...estadoPrueba,
      muerte_subita_intento: 2,
      participante_actual_id: null,
      palabra_actual_id: null,
      votacion_abierta: false,
    };
    participantesPrueba = [{ id: "p1" }, { id: "p2" }];
    evaluacionesPrueba = [
      { participante_id: "p1", enviado: false, muerte_subita_intento: 2 },
      { participante_id: "p2", enviado: true, muerte_subita_intento: 2 },
    ];
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      await evaluacionApi.iniciarTurnoAutomatico("torneo-1");

      expect(mockUpdate).toHaveBeenCalledWith("estado_concurso", expect.objectContaining({
        participante_actual_id: "p1",
      }));
    } finally {
      random.mockRestore();
    }
  });
});
