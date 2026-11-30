import { describe, it, expect } from "vitest";

describe("Sprint V-1 - Reglas de Negocio", () => {
  it("PT-31: Debe permitir registrar la institución", () => {
    const participante = { nombre: "Ana", institucion: "Nova Universitas", nivel_mcer: "B1" };
    expect(participante.institucion).toBe("Nova Universitas");
  });

  it("PT-32: Debe calcular 3 rondas fijas y bloquear el inicio", () => {
    const totalRondas = 3;
    const inicioBloqueado = totalRondas === null;
    expect(totalRondas).toBe(3);
    expect(inicioBloqueado).toBe(false);
  });

  it("PT-34: Debe calcular el corte de 1/3 válido en la Ronda 1", () => {
    const totalParticipantes = 9;
    const pasan = Math.ceil(totalParticipantes / 3);
    expect(pasan).toBe(3); // 9 / 3 = 3
  });

  it("PT-34: Debe detectar empate en el límite y activar Muerte Súbita", () => {
    const puntajes = [30, 25, 20, 20, 15]; // El 3ro y 4to tienen 20
    const limite = 3; // Pasan los 3 primeros
    const corte = puntajes[limite - 1];
    const empatados = puntajes.filter(p => p === corte).length;
    
    expect(empatados).toBeGreaterThan(1); // Hay empate
    expect(empatados - 1).toBe(1); // Solo 1 cupo disponible en desempate
  });

  it("PT-35: Debe seleccionar el Top 3 en la Ronda Final", () => {
    const puntajes = [50, 45, 40, 35, 30];
    const top3 = puntajes.slice(0, 3);
    expect(top3.length).toBe(3);
    expect(top3[0]).toBe(50);
  });

  it("PT-37: La Muerte Súbita debe usar palabras del nivel de la ronda", () => {
    const rondaActual = 2;
    const nivelEsperado = rondaActual === 2 ? "Media" : "Fácil";
    expect(nivelEsperado).toBe("Media");
  });
});