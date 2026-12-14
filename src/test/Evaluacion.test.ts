import { beforeEach, describe, expect, it, vi } from "vitest";
import { evaluacionApi } from "../api/evaluacion";

const { mockFrom, mockUpdate } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockUpdate: vi.fn(),
}));

vi.mock("../lib/supabase", () => ({ supabase: { from: mockFrom } }));

function createQuery(table: string) {
  const query = {
    select: vi.fn(),
    update: vi.fn((values: unknown) => {
      mockUpdate(table, values);
      return query;
    }),
    eq: vi.fn(),
    single: vi.fn(),
    maybeSingle: vi.fn(),
    limit: vi.fn(),
    then: (resolve: (result: { data: null; error: null }) => unknown) =>
      Promise.resolve({ data: null, error: null }).then(resolve),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.single.mockResolvedValue({
    data: {
      ronda_actual: 2,
      tipo_ronda: "muerte_subita",
      participante_actual_id: "participante-1",
      palabra_actual_id: "palabra-1",
      votacion_abierta: true,
      muerte_subita_intento: 0,
    },
    error: null,
  });
  query.maybeSingle.mockResolvedValue({
    data: { id: "participante-1" },
    error: null,
  });
  query.limit.mockResolvedValue({
    data: [{ id: "palabra-1" }],
    error: null,
  });
  return query;
}

describe("Recuperación del intento de Muerte Súbita", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockImplementation((table: string) => createQuery(table));
  });

  it("reinicia un desempate antiguo sin volver a procesar el corte", async () => {
    await expect(evaluacionApi.resolverDesempateAutomatico("torneo-1"))
      .resolves.toEqual({ esperando: true, reiniciado: true });

    expect(mockFrom).toHaveBeenCalledTimes(2);
    expect(mockUpdate).toHaveBeenCalledWith("estado_concurso", {
      muerte_subita_intento: 1,
      participante_actual_id: null,
      palabra_actual_id: null,
      votacion_abierta: false,
    });
  });

  it("activa el primer intento al iniciar un turno de un desempate antiguo", async () => {
    await evaluacionApi.iniciarTurno("torneo-1", "participante-1");

    expect(mockUpdate).toHaveBeenCalledWith("estado_concurso", expect.objectContaining({
      participante_actual_id: "participante-1",
      muerte_subita_intento: 1,
    }));
  });
});
