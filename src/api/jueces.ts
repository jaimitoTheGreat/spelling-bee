import { supabase } from "../lib/supabase";
import type { Juez, RespuestaCreacionJuez } from "../types";

export const juecesApi = {
  listar: async (torneoId: string): Promise<Juez[]> => {
    const { data, error } = await supabase
      .from("jueces")
      .select("*")
      .eq("torneo_id", torneoId) // <-- FILTRO
      .order("created_at", { ascending: true });
    
    if (error) throw new Error(error.message);
    return data as Juez[];
  },

  crear: async (torneoId: string, nombre: string): Promise<RespuestaCreacionJuez> => {
    // 1. Validar límite de 5 jueces
    const { count } = await supabase.from("jueces")
      .select("*", { count: "exact", head: true })
      .eq("torneo_id", torneoId)
      .eq("estado", "activo");
      
    if (count && count >= 5) throw new Error("Límite de 5 jueces activos alcanzado");

    // 2. Generar código único
    let codigo = "";
    let existe = true;
    while (existe) {
      codigo = `SB-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const { data } = await supabase.from("jueces").select("id").eq("codigo", codigo).maybeSingle();
      existe = !!data;
    }

    // 3. Crear juez
    const { data, error } = await supabase.from("jueces").insert([{
      nombre,
      codigo,
      estado: "activo",
      torneo_id: torneoId // <-- INYECTAMOS TORNEO
    }]).select().single();
    
    if (error) throw new Error(error.message);
    return { juez: data as Juez, codigo: data.codigo };
  },

  desactivar: async (id: string): Promise<void> => {
    const { error } = await supabase.from("jueces").update({ estado: "inactivo" }).eq("id", id);
    if (error) throw new Error(error.message);
  },

  toggleEstado: async (id: string, nuevoEstado: "activo" | "inactivo") => {
    const { error } = await supabase.from("jueces").update({ estado: nuevoEstado }).eq("id", id);
    if (error) throw new Error(error.message);
  },

  obtenerRespaldoEliminacion: async (torneoId: string, juezId: string) => {
    const { data: juez, error } = await supabase.from("jueces")
      .select("*")
      .eq("id", juezId)
      .eq("torneo_id", torneoId)
      .single();
    if (error) throw new Error(error.message);
    if (juez.estado !== "inactivo") {
      throw new Error("Desactiva el juez antes de eliminarlo.");
    }

    const { data: votos, error: errorVotos } = await supabase.from("evaluaciones")
      .select("id")
      .eq("juez_id", juezId)
      .eq("torneo_id", torneoId)
      .limit(1);
    if (errorVotos) throw new Error(errorVotos.message);
    if ((votos ?? []).length > 0) {
      throw new Error("El juez tiene votos históricos. Desactívalo para conservarlos.");
    }

    return { juez };
  },

  eliminar: async (torneoId: string, juezId: string): Promise<void> => {
    const { error } = await supabase.rpc("eliminar_juez", {
      p_torneo_id: torneoId,
      p_juez_id: juezId,
    });
    if (error) throw new Error(error.message);
  },
};