import { supabase } from "../lib/supabase";

async function obtenerFilasDelTorneo(
  consultarPagina: (
    desde: number,
    hasta: number
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>
): Promise<unknown[]> {
  const filas: unknown[] = [];
  const tamanoPagina = 500;

  for (let desde = 0; ; desde += tamanoPagina) {
    const { data, error } = await consultarPagina(desde, desde + tamanoPagina - 1);
    if (error) throw new Error(error.message);

    const pagina = data ?? [];
    filas.push(...pagina);
    if (pagina.length < tamanoPagina) return filas;
  }
}

export const torneosApi = {
  obtenerRespaldoEliminacion: async (torneoId: string) => {
    const [
      torneoResult,
      jueces,
      participantes,
      vocabulario,
      evaluaciones,
      historialEventos,
      estadoConcurso,
    ] = await Promise.all([
      supabase.from("torneos").select("*").eq("id", torneoId).single(),
      obtenerFilasDelTorneo((desde, hasta) => supabase.from("jueces")
        .select("*").eq("torneo_id", torneoId).range(desde, hasta)),
      obtenerFilasDelTorneo((desde, hasta) => supabase.from("participantes")
        .select("*").eq("torneo_id", torneoId).range(desde, hasta)),
      obtenerFilasDelTorneo((desde, hasta) => supabase.from("vocabulario")
        .select("*").eq("torneo_id", torneoId).range(desde, hasta)),
      obtenerFilasDelTorneo((desde, hasta) => supabase.from("evaluaciones")
        .select("*").eq("torneo_id", torneoId).range(desde, hasta)),
      obtenerFilasDelTorneo((desde, hasta) => supabase.from("historial_eventos")
        .select("*").eq("torneo_id", torneoId).range(desde, hasta)),
      obtenerFilasDelTorneo((desde, hasta) => supabase.from("estado_concurso")
        .select("*").eq("torneo_id", torneoId).range(desde, hasta)),
    ]);

    if (torneoResult.error) throw new Error(torneoResult.error.message);

    return {
      torneo: torneoResult.data,
      jueces,
      participantes,
      vocabulario,
      evaluaciones,
      historial_eventos: historialEventos,
      estado_concurso: estadoConcurso,
    };
  },

  eliminar: async (torneoId: string): Promise<void> => {
    const { error } = await supabase.rpc("eliminar_torneo", {
      p_torneo_id: torneoId,
    });
    if (error) throw new Error(error.message);
  },
};
