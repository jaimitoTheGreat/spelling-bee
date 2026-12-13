import { describe, expect, it, vi } from "vitest";
import { estadoElegibleParticipante, hayEmpateEnCorte } from "../api/evaluacion";

vi.mock("../lib/supabase", () => ({ supabase: {} }));

describe("Empates en el límite de clasificación [HUS-07, RF-16/RF-17]", () => {
  it("permite desempate solo a participantes marcados como desempate", () => {
    expect(estadoElegibleParticipante("regular")).toBe("activo");
    expect(estadoElegibleParticipante("muerte_subita")).toBe("desempate");
  });

  it("PT-18 activa desempate cuando la igualdad ocupa el último cupo", () => {
    expect(hayEmpateEnCorte([30, 25, 20, 20, 15], 3)).toBe(true);
  });

  it("PT-19 no activa desempate por una igualdad fuera del corte", () => {
    expect(hayEmpateEnCorte([30, 30, 20, 15], 3)).toBe(false);
    expect(hayEmpateEnCorte([30, 25, 20, 15, 15], 3)).toBe(false);
  });

  it("no activa desempate cuando todos los participantes clasifican", () => {
    expect(hayEmpateEnCorte([20, 20], 2)).toBe(false);
  });
});
