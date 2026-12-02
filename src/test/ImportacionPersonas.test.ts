import { beforeEach, describe, expect, it, vi } from "vitest";
import { juecesApi } from "../api/jueces";
import { participantesApi } from "../api/participantes";

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));
vi.mock("../lib/supabase", () => ({ supabase: { from: mockFrom } }));

describe("Importación por lote de personas", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rechaza el lote de jueces antes de insertar si supera el cupo activo", async () => {
    const consultaConteo = { select: vi.fn(), eq: vi.fn() };
    consultaConteo.select.mockReturnValue(consultaConteo);
    consultaConteo.eq
      .mockReturnValueOnce(consultaConteo)
      .mockResolvedValueOnce({ count: 5, error: null });
    mockFrom.mockReturnValue(consultaConteo);

    await expect(juecesApi.importar("torneo-1", ["Juez adicional"]))
      .rejects.toThrow(/solo hay espacio para 0/i);

    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith("jueces");
  });

  it("guarda los participantes en una sola inserción con orden consecutivo", async () => {
    const consultaOrden = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      limit: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { orden_participacion: 7 },
        error: null,
      }),
    };
    consultaOrden.select.mockReturnValue(consultaOrden);
    consultaOrden.eq.mockReturnValue(consultaOrden);
    consultaOrden.order.mockReturnValue(consultaOrden);
    consultaOrden.limit.mockReturnValue(consultaOrden);

    const consultaInsercion = { insert: vi.fn().mockResolvedValue({ error: null }) };
    mockFrom
      .mockReturnValueOnce(consultaOrden)
      .mockReturnValueOnce(consultaInsercion);

    const total = await participantesApi.importar("torneo-1", [
      { nombre: "Ana López", institucion: "Nova", nivel_academico: "Licenciatura" },
      { nombre: "Luis Pérez", institucion: "Nova", nivel_academico: "Preparatoria" },
    ]);

    expect(total).toBe(2);
    expect(consultaInsercion.insert).toHaveBeenCalledTimes(1);
    expect(consultaInsercion.insert).toHaveBeenCalledWith([
      {
        nombre: "Ana López",
        institucion: "Nova",
        nivel_academico: "Licenciatura",
        estado: "activo",
        orden_participacion: 8,
        torneo_id: "torneo-1",
      },
      {
        nombre: "Luis Pérez",
        institucion: "Nova",
        nivel_academico: "Preparatoria",
        estado: "activo",
        orden_participacion: 9,
        torneo_id: "torneo-1",
      },
    ]);
  });
});
