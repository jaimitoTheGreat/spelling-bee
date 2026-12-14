import { supabase } from "../lib/supabase";
import type { Juez, RespuestaCreacionJuez } from "../types";
import { crearJuezSchema } from "../schemas/juez";

function validarNombreJuez(nombre: string): string {
  const resultado = crearJuezSchema.safeParse({ nombre });
  if (!resultado.success) {
    throw new Error(resultado.error.issues[0]?.message ?? "Nombre de juez inválido.");
  }
  return resultado.data.nombre;
}

const CARACTERES_CODIGO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generarCodigoJuez(): string {
  const valores = crypto.getRandomValues(new Uint8Array(4));
  const sufijo = Array.from(valores, (valor) => CARACTERES_CODIGO[valor % CARACTERES_CODIGO.length]).join("");
  return `SB-${sufijo}`;
}

async function generarCodigoDisponible(codigosEnLote: Set<string>): Promise<string> {
  for (let intento = 0; intento < 100; intento += 1) {
    const codigo = generarCodigoJuez();
    if (codigosEnLote.has(codigo)) continue;

    const { data, error } = await supabase.from("jueces")
      .select("id")
      .eq("codigo", codigo)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) {
      codigosEnLote.add(codigo);
      return codigo;
    }
  }

  throw new Error("No se pudo generar un código de juez único. Intenta de nuevo.");
}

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
    nombre = validarNombreJuez(nombre);
    // 1. Validar límite de 5 jueces
    const { count, error: errorConteo } = await supabase.from("jueces")
      .select("*", { count: "exact", head: true })
      .eq("torneo_id", torneoId)
      .eq("estado", "activo");
    if (errorConteo) throw new Error(errorConteo.message);
    if ((count ?? 0) >= 5) throw new Error("Límite de 5 jueces activos alcanzado");

    // 2. Generar código único
    const codigo = await generarCodigoDisponible(new Set());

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

  importar: async (torneoId: string, nombres: string[]): Promise<RespuestaCreacionJuez[]> => {
    if (nombres.length === 0) throw new Error("No hay jueces para importar.");
    nombres = nombres.map(validarNombreJuez);

    const { count, error: errorConteo } = await supabase.from("jueces")
      .select("id", { count: "exact", head: true })
      .eq("torneo_id", torneoId)
      .eq("estado", "activo");
    if (errorConteo) throw new Error(errorConteo.message);
    if ((count ?? 0) + nombres.length > 5) {
      throw new Error(`El archivo contiene ${nombres.length} jueces, pero solo hay espacio para ${Math.max(0, 5 - (count ?? 0))}.`);
    }

    const codigosEnLote = new Set<string>();
    const registros = [];
    for (const nombre of nombres) {
      const codigo = await generarCodigoDisponible(codigosEnLote);
      registros.push({ nombre, codigo, estado: "activo" as const, torneo_id: torneoId });
    }

    const { data, error } = await supabase.from("jueces").insert(registros).select();
    if (error) throw new Error(error.message);
    if (!data || data.length !== registros.length) {
      throw new Error("No se pudo confirmar la creación de todos los jueces importados.");
    }

    return (data as Juez[]).map((juez) => ({ juez, codigo: juez.codigo }));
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
      throw new Error("No se puede eliminar al juez porque tiene votos históricos; se conservan para mantener el historial del torneo.");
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