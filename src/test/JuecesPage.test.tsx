import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { JuecesPage } from "../routes/pages/JuecesPage";
import { renderWithTorneo } from "./renderWithTorneo";

const { mockJuecesApi } = vi.hoisted(() => {
  return {
    mockJuecesApi: {
      listar: vi.fn(),
      crear: vi.fn(),
      desactivar: vi.fn(),
      toggleEstado: vi.fn(),
      obtenerRespaldoEliminacion: vi.fn(),
      eliminar: vi.fn(),
    },
  };
});

vi.mock("../api/jueces", () => ({ juecesApi: mockJuecesApi }));
const { mockDescargarRespaldo } = vi.hoisted(() => ({ mockDescargarRespaldo: vi.fn() }));
vi.mock("../utils/backup", () => ({ descargarRespaldo: mockDescargarRespaldo }));

describe("PT-04 [HUS-01, RF-05] Gestión del límite de jueces", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => vi.restoreAllMocks());

  it("bloquea la creación cuando ya hay cinco jueces activos", async () => {
    mockJuecesApi.listar.mockResolvedValue([
      { id: "1", nombre: "J1", estado: "activo", codigo: "A" },
      { id: "2", nombre: "J2", estado: "activo", codigo: "B" },
      { id: "3", nombre: "J3", estado: "activo", codigo: "C" },
      { id: "4", nombre: "J4", estado: "activo", codigo: "D" },
      { id: "5", nombre: "J5", estado: "activo", codigo: "E" },
    ]);

    renderWithTorneo(<JuecesPage />);

    const btnCrear = await screen.findByRole("button", { name: /Crear Juez/i });
    expect(btnCrear).toBeDisabled();
    expect(
      screen.getByText(/límite máximo de 5 jueces activos/i)
    ).toBeInTheDocument();
    expect(mockJuecesApi.listar).toHaveBeenCalledWith("torneo-prueba");
  });

});

describe("PT-32 [HUS-10] Eliminación protegida por respaldo", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("solicita y descarga el respaldo antes de confirmar la eliminación", async () => {
    mockJuecesApi.listar.mockResolvedValue([
      { id: "1", nombre: "Juez Inactivo", estado: "inactivo", codigo: "SB-1234" },
    ]);
    mockJuecesApi.obtenerRespaldoEliminacion.mockResolvedValue({ juez: { id: "1" } });
    mockJuecesApi.eliminar.mockResolvedValue(undefined);
    mockDescargarRespaldo.mockImplementation(() => undefined);
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(true);

    renderWithTorneo(<JuecesPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar" }));

    expect(await screen.findByText("Eliminar")).toBeInTheDocument();
    expect(mockJuecesApi.obtenerRespaldoEliminacion).toHaveBeenCalledWith("torneo-prueba", "1");
    expect(mockDescargarRespaldo).toHaveBeenCalledWith(
      "respaldo-juez-Juez Inactivo-1",
      { juez: { id: "1" } },
    );
    expect(confirmar).toHaveBeenCalledTimes(2);
    expect(mockJuecesApi.eliminar).toHaveBeenCalledWith("torneo-prueba", "1");
  });

  it("explica que los votos históricos impiden eliminar al juez", async () => {
    mockJuecesApi.listar.mockResolvedValue([
      { id: "1", nombre: "Juez Inactivo", estado: "inactivo", codigo: "SB-1234" },
    ]);
    mockJuecesApi.obtenerRespaldoEliminacion.mockRejectedValue(
      new Error("No se puede eliminar al juez porque tiene votos históricos; se conservan para mantener el historial del torneo."),
    );
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(true);
    const alertar = vi.spyOn(window, "alert").mockImplementation(() => undefined);

    renderWithTorneo(<JuecesPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar" }));

    expect(await screen.findByRole("button", { name: "Eliminar" })).toBeInTheDocument();
    expect(alertar).toHaveBeenCalledWith(
      "No se puede eliminar al juez porque tiene votos históricos; se conservan para mantener el historial del torneo.",
    );
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(mockDescargarRespaldo).not.toHaveBeenCalled();
    expect(mockJuecesApi.eliminar).not.toHaveBeenCalled();
  });
});
