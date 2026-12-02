import { screen } from "@testing-library/react";
import { beforeEach, describe, it, expect, vi } from "vitest";
import { HistorialActividad } from "../components/HistorialActividad";
import { renderWithTorneo } from "./renderWithTorneo";

const { mockHistorialApi } = vi.hoisted(() => ({
  mockHistorialApi: { listar: vi.fn() }
}));
vi.mock("../api/historial", () => ({ historialApi: mockHistorialApi }));

describe("PT-32 [HUS-08, RF-04] Historial del torneo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("muestra los eventos en el orden cronológico recibido para el torneo activo", async () => {
    mockHistorialApi.listar.mockResolvedValue([
      { id: "2", mensaje: "Evento más reciente", tipo: "ronda", created_at: "2026-12-02T10:01:00.000Z" },
      { id: "1", mensaje: "Evento anterior", tipo: "voto", created_at: "2026-12-02T10:00:00.000Z" },
    ]);

    renderWithTorneo(<HistorialActividad />);

    expect(screen.getByText("Historial en Vivo")).toBeInTheDocument();
    const reciente = await screen.findByText("Evento más reciente");
    const anterior = await screen.findByText("Evento anterior");
    expect(reciente.compareDocumentPosition(anterior) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(mockHistorialApi.listar).toHaveBeenCalledWith("torneo-prueba");
  });
});