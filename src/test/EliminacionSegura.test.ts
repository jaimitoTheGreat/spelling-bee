import { beforeEach, describe, expect, it, vi } from "vitest";
import { juecesApi } from "../api/jueces";

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));
vi.mock("../lib/supabase", () => ({ supabase: { from: mockFrom } }));

describe("PT-32 [HUS-10] Respaldo y eliminación segura", () => {
  const juez = {
    id: "juez-1",
    nombre: "Juez",
    estado: "inactivo",
    codigo: "SB-1234",
    torneo_id: "torneo-1",
  };
  let votos: Array<{ id: string }>;

  beforeEach(() => {
    vi.clearAllMocks();
    votos = [];
    mockFrom.mockImplementation((tabla: string) => {
      const consulta = {
        select: vi.fn(),
        eq: vi.fn(),
        single: vi.fn(),
        limit: vi.fn(),
      };
      consulta.select.mockReturnValue(consulta);
      consulta.eq.mockReturnValue(consulta);
      consulta.single.mockResolvedValue({
        data: tabla === "jueces" ? juez : null,
        error: null,
      });
      consulta.limit.mockResolvedValue({ data: votos, error: null });
      return consulta;
    });
  });

  it("impide generar respaldo mientras el juez siga activo", async () => {
    mockFrom.mockImplementation(() => {
      const consulta = {
        select: vi.fn(),
        eq: vi.fn(),
        single: vi.fn(),
        limit: vi.fn(),
      };
      consulta.select.mockReturnValue(consulta);
      consulta.eq.mockReturnValue(consulta);
      consulta.single.mockResolvedValue({
        data: { ...juez, estado: "activo" },
        error: null,
      });
      consulta.limit.mockResolvedValue({ data: [], error: null });
      return consulta;
    });

    await expect(juecesApi.obtenerRespaldoEliminacion("torneo-1", "juez-1"))
      .rejects.toThrow(/Desactiva el juez/i);
    expect(mockFrom).toHaveBeenCalledTimes(1);
  });

  it("preserva la relación cuando existen votos históricos", async () => {
    votos = [{ id: "voto-1" }];

    await expect(juecesApi.obtenerRespaldoEliminacion("torneo-1", "juez-1"))
      .rejects.toThrow(/votos históricos/i);
  });

  it("prepara el respaldo JSON solo para un juez inactivo sin votos", async () => {
    await expect(juecesApi.obtenerRespaldoEliminacion("torneo-1", "juez-1"))
      .resolves.toEqual({ juez });
    expect(mockFrom).toHaveBeenNthCalledWith(1, "jueces");
    expect(mockFrom).toHaveBeenNthCalledWith(2, "evaluaciones");
  });
});
