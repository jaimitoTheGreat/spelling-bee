import { supabase } from "../lib/supabase";
import type { Participante } from "../types";

export interface ResultadoParticipante {
  participante: Participante;
  puntajeTotal: number;
  rondasJugadas: number;
}

export const resultadosApi = {
  obtenerTablaClasificacion: async (torneoId: string): Promise<ResultadoParticipante[]> => {
    const { data: participantes, error: errP } = await supabase
      .from("participantes")
      .select("*")
      .eq("torneo_id", torneoId) // <-- FILTRO
      .neq("estado", "eliminado");
      
    if (errP) throw new Error(errP.message);

    const { data: evaluaciones, error: errE } = await supabase
      .from("evaluaciones")
      .select("*")
      .eq("torneo_id", torneoId); // <-- FILTRO
      
    if (errE) throw new Error(errE.message);

    const resultados = participantes.map((p) => {
      const votosDelAlumno = evaluaciones.filter((e) =>
        e.participante_id === p.id &&
        e.enviado &&
        (e.muerte_subita_intento == null || e.muerte_subita_intento === 0)
      );
      const puntajeTotal = votosDelAlumno.reduce((acc, voto) => {
        const sumaVoto = Object.values(voto.criterios as Record<string, number>).reduce((a, b) => a + b, 0);
        return acc + sumaVoto;
      }, 0);
      const rondasUnicas = new Set(votosDelAlumno.map((v) => v.palabra_id)).size;
      return { participante: p, puntajeTotal, rondasJugadas: rondasUnicas };
    });

    return resultados.sort((a, b) => b.puntajeTotal - a.puntajeTotal);
  },

  obtenerGanador: async (torneoId: string): Promise<string | null> => {
    const { data: torneo, error } = await supabase.from("torneos")
      .select("estado")
      .eq("id", torneoId)
      .single();
    if (error) throw new Error(error.message);
    if (torneo.estado !== "finalizado") return null;

    const resultados = await resultadosApi.obtenerTablaClasificacion(torneoId);
    if (!resultados.length || resultados[0].puntajeTotal <= 0) return null;

    if (resultados[1]?.puntajeTotal === resultados[0].puntajeTotal) {
      const empatados = resultados
        .filter((resultado) => resultado.puntajeTotal === resultados[0].puntajeTotal)
        .map((resultado) => resultado.participante.nombre);
      return `Empate: ${empatados.join(", ")}`;
    }

    return resultados[0].participante.nombre;
  },
};