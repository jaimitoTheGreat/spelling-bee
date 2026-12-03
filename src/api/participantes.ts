import { supabase } from "../lib/supabase";
import type { Participante, EstadoParticipante } from "../types";
import { participanteSchema } from "../schemas/participante";

function validarParticipante(
  participante: Pick<Participante, "nombre" | "institucion" | "nivel_academico">
) {
  const resultado = participanteSchema.safeParse(participante);
  if (!resultado.success) {
    throw new Error(resultado.error.issues[0]?.message ?? "Datos de participante inválidos.");
  }
}

export const participantesApi = {
  listar: async (torneoId: string, params: {
    search?: string;
    estado?: EstadoParticipante | "";
    page: number;
    limit: number;
  }) => {
    let query = supabase.from("participantes").select("*", { count: "exact" }).eq("torneo_id", torneoId);

    if (params.search) query = query.ilike("nombre", `%${params.search}%`);
    if (params.estado) query = query.eq("estado", params.estado);

    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;
    
    query = query.range(from, to).order("orden_participacion", { ascending: true });

    const { data, count, error } = await query;
    if (error) throw new Error(error.message);
    
    return { data: data as Participante[], total: count || 0 };
  },

  obtenerMetricas: async (torneoId: string) => {
    // Obtenemos todos los estados para contarlos
    const { data, error } = await supabase.from("participantes").select("estado").eq("torneo_id", torneoId);
    if (error) throw new Error(error.message);

    return {
      total: data.length,
      activos: data.filter((p) => p.estado === "activo").length,
      clasificados: data.filter((p) => p.estado === "clasificado").length,
      eliminados: data.filter((p) => p.estado === "eliminado").length,
    };
  },

  crear: async (torneoId: string, participante: Pick<Participante, "nombre" | "institucion" | "nivel_academico">) => {
    validarParticipante(participante);
    // 1. Buscamos cuál es el número de orden más alto actualmente
    const { data: ultimo } = await supabase
      .from("participantes")
      .select("orden_participacion")
      .order("orden_participacion", { ascending: false })
      .limit(1)
      .maybeSingle();

    // 2. Le sumamos 1 (si la tabla está vacía, empezará en 1)
    const nuevoOrden = (ultimo?.orden_participacion || 0) + 1;

    // 3. Insertamos al participante con su nuevo orden
    const { data, error } = await supabase
      .from("participantes")
      .insert([{ ...participante, estado: "activo", orden_participacion: nuevoOrden, torneo_id: torneoId }])
      .select()
      .single();
      
    if (error) throw new Error(error.message);
    return data;
  },

  importar: async (
    torneoId: string,
    participantes: Pick<Participante, "nombre" | "institucion" | "nivel_academico">[]
  ): Promise<number> => {
    if (participantes.length === 0) throw new Error("No hay participantes para importar.");
    participantes.forEach(validarParticipante);

    const { data: ultimo, error: errorOrden } = await supabase
      .from("participantes")
      .select("orden_participacion")
      .eq("torneo_id", torneoId)
      .order("orden_participacion", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (errorOrden) throw new Error(errorOrden.message);

    const ordenInicial = ultimo?.orden_participacion ?? 0;
    const registros = participantes.map((participante, index) => ({
      ...participante,
      estado: "activo" as const,
      orden_participacion: ordenInicial + index + 1,
      torneo_id: torneoId,
    }));
    const { error } = await supabase.from("participantes").insert(registros);
    if (error) throw new Error(error.message);

    return registros.length;
  },

    actualizarOrden: async (id: string, nuevoOrden: number) => {
    const { error } = await supabase.from("participantes").update({ orden_participacion: nuevoOrden }).eq("id", id);
    if (error) throw new Error(error.message);
  },

  intercambiarOrden: async (id1: string, orden1: number, id2: string, orden2: number) => {
    const { error: e1 } = await supabase.from("participantes").update({ orden_participacion: orden2 }).eq("id", id1);
    const { error: e2 } = await supabase.from("participantes").update({ orden_participacion: orden1 }).eq("id", id2);
    if (e1 || e2) throw new Error("Error al actualizar el orden");
  },

  actualizar: async (id: string, datos: Pick<Participante, "nombre" | "institucion" | "nivel_academico">) => {
    validarParticipante(datos);
    const { error } = await supabase.from("participantes").update(datos).eq("id", id);
    if (error) throw new Error(error.message);
  },

  obtenerRespaldoEliminacion: async (torneoId: string, participanteId: string) => {
    const { data: participante, error } = await supabase.from("participantes")
      .select("*")
      .eq("id", participanteId)
      .eq("torneo_id", torneoId)
      .single();
    if (error) throw new Error(error.message);

    const { data: estado, error: errorEstado } = await supabase.from("estado_concurso")
      .select("participante_actual_id")
      .eq("torneo_id", torneoId)
      .maybeSingle();
    if (errorEstado) throw new Error(errorEstado.message);
    if (estado?.participante_actual_id === participanteId) {
      throw new Error("No se puede eliminar al participante que está en turno.");
    }

    const { data: evaluaciones, error: errorEvaluaciones } = await supabase.from("evaluaciones")
      .select("id")
      .eq("participante_id", participanteId)
      .eq("torneo_id", torneoId)
      .limit(1);
    if (errorEvaluaciones) throw new Error(errorEvaluaciones.message);
    if ((evaluaciones ?? []).length > 0) {
      throw new Error("El participante tiene evaluaciones históricas. Actualiza su estado para conservar los resultados.");
    }

    return { participante };
  },

  eliminar: async (torneoId: string, participanteId: string): Promise<void> => {
    const { error } = await supabase.rpc("eliminar_participante", {
      p_torneo_id: torneoId,
      p_participante_id: participanteId,
    });
    if (error) throw new Error(error.message);
  },
  
};