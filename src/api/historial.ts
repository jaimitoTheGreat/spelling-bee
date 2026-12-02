import { supabase } from "../lib/supabase";

export interface EventoHistorial {
  id: string;
  mensaje: string;
  tipo: string;
  created_at: string;
}

export const historialApi = {
  listar: async (torneoId: string): Promise<EventoHistorial[]> => {
    const { data, error } = await supabase
      .from("historial_eventos")
      .select("*")
      .eq("torneo_id", torneoId) // <-- FILTRO POR TORNEO
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data as EventoHistorial[];
  },

  registrar: async (torneoId: string, mensaje: string, tipo: string = "info") => {
    await supabase.from("historial_eventos").insert([{ mensaje, tipo, torneo_id: torneoId }]);
  }
};