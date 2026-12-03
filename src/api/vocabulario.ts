import { supabase } from "../lib/supabase";
import type { Palabra, NivelDificultad } from "../types";
import type { PalabraImportada } from "../utils/fileParser";
import { palabraSchema } from "../schemas/common";

const NIVELES_VALIDOS: NivelDificultad[] = ["Fácil", "Media", "Difícil"];

function validarNivel(nivel: string): asserts nivel is NivelDificultad {
  if (!NIVELES_VALIDOS.includes(nivel as NivelDificultad)) {
    throw new Error(`Nivel de vocabulario inválido: ${nivel}`);
  }
}

export const vocabularioApi = {
  listar: async (torneoId: string, params: {
    search?: string;
    nivel?: NivelDificultad | "";
    page: number;
    limit: number;
  }) => {
    let query = supabase.from("vocabulario").select("*", { count: "exact" })
      .eq("torneo_id", torneoId)
      .in("nivel_mcer", NIVELES_VALIDOS);

    if (params.search) query = query.ilike("palabra", `%${params.search}%`);
    if (params.nivel) query = query.eq("nivel_mcer", params.nivel);

    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;
    
    query = query.range(from, to).order("created_at", { ascending: false });

    const { data, count, error } = await query;
    if (error) throw new Error(error.message);
    
    return { data: data as Palabra[], total: count || 0 };
  },

  obtenerMetricas: async (torneoId: string) => {
    const { data, error } = await supabase.from("vocabulario")
      .select("usado")
      .eq("torneo_id", torneoId)
      .in("nivel_mcer", NIVELES_VALIDOS);
    if (error) throw new Error(error.message);

    return {
      total: data.length,
      usadas: data.filter((v) => v.usado).length,
      sinUsar: data.filter((v) => !v.usado).length,
    };
  },

  crear: async (torneoId: string, palabra: Omit<Palabra, "id" | "created_at" | "usado">) => {
    validarNivel(palabra.nivel_mcer);
    const resultadoPalabra = palabraSchema.safeParse(palabra.palabra);
    if (!resultadoPalabra.success) throw new Error(resultadoPalabra.error.issues[0]?.message ?? "Palabra inválida.");
    const palabraNormalizada = resultadoPalabra.data;
    const { data: existentes, error: errorConsulta } = await supabase
      .from("vocabulario")
      .select("id")
      .eq("torneo_id", torneoId)
      .ilike("palabra", palabraNormalizada)
      .limit(1);
    if (errorConsulta) throw new Error(errorConsulta.message);
    if (existentes && existentes.length > 0) {
      throw new Error(`La palabra "${palabraNormalizada}" ya existe en este concurso.`);
    }

    const { error } = await supabase.from("vocabulario").insert([{ 
      ...palabra, 
      usado: false,
      torneo_id: torneoId // <-- INYECTAMOS TORNEO
    }]);
    if (error) {
      if (error.code === "23505") {
        throw new Error(`La palabra "${palabraNormalizada}" ya existe. No se permiten palabras repetidas.`);
      }
      throw new Error(error.message);
    }
  },

  importar: async (torneoId: string, lista: PalabraImportada[]) => {
    lista.forEach((palabra) => validarNivel(palabra.nivel_mcer));
    lista.forEach((palabra, index) => {
      const resultado = palabraSchema.safeParse(palabra.palabra);
      if (!resultado.success) {
        throw new Error(`Fila ${index + 1}: ${resultado.error.issues[0]?.message ?? "Palabra inválida."}`);
      }
    });

    const palabrasEnArchivo = new Map<string, string>();
    for (const palabra of lista) {
      const normalizada = palabra.palabra.normalize("NFKC").trim().toLocaleLowerCase();
      if (palabrasEnArchivo.has(normalizada)) {
        throw new Error(`La palabra "${palabra.palabra}" aparece más de una vez en el archivo.`);
      }
      palabrasEnArchivo.set(normalizada, palabra.palabra);
    }

    const nombres = lista.map((palabra) => palabra.palabra.trim());
    const { data: existentes, error: errorConsulta } = await supabase
      .from("vocabulario")
      .select("palabra")
      .eq("torneo_id", torneoId)
      .in("palabra", nombres);
    if (errorConsulta) throw new Error(errorConsulta.message);

    if (existentes && existentes.length > 0) {
      const existentesNormalizadas = new Set(
        existentes.map((fila: { palabra: string }) =>
          fila.palabra.normalize("NFKC").trim().toLocaleLowerCase()
        )
      );
      const coincidencias = lista
        .map((palabra) => palabra.palabra)
        .filter((palabra) =>
          existentesNormalizadas.has(palabra.normalize("NFKC").trim().toLocaleLowerCase())
        );
      if (coincidencias.length > 0) {
        const muestra = [...new Set(coincidencias)].slice(0, 5).join(", ");
        throw new Error(
          `No se importó nada. Estas palabras ya existen: ${muestra}${coincidencias.length > 5 ? "..." : "."}`
        );
      }
    }

    const { error } = await supabase.from("vocabulario").insert(
      lista.map(p => ({ ...p, audio_url: p.audio_url ?? null, usado: false, torneo_id: torneoId }))
    );
    if (error) {
      if (error.code === "23505") {
        throw new Error("No se importó nada porque una palabra ya existe en la base de datos.");
      }
      throw new Error(error.message);
    }
  },

  obtenerRespaldoEliminacion: async (torneoId: string, palabraId: string) => {
    const { data: palabra, error } = await supabase.from("vocabulario")
      .select("*")
      .eq("id", palabraId)
      .eq("torneo_id", torneoId)
      .single();
    if (error) throw new Error(error.message);
    if (palabra.usado) {
      throw new Error("La palabra ya fue utilizada y no se puede eliminar.");
    }

    const { data: estado, error: errorEstado } = await supabase.from("estado_concurso")
      .select("palabra_actual_id")
      .eq("torneo_id", torneoId)
      .maybeSingle();
    if (errorEstado) throw new Error(errorEstado.message);
    if (estado?.palabra_actual_id === palabraId) {
      throw new Error("No se puede eliminar la palabra asignada al turno actual.");
    }

    const { data: evaluaciones, error: errorEvaluaciones } = await supabase.from("evaluaciones")
      .select("id")
      .eq("palabra_id", palabraId)
      .eq("torneo_id", torneoId)
      .limit(1);
    if (errorEvaluaciones) throw new Error(errorEvaluaciones.message);
    if ((evaluaciones ?? []).length > 0) {
      throw new Error("La palabra tiene evaluaciones históricas y no se puede eliminar.");
    }

    return { palabra };
  },

  eliminar: async (torneoId: string, palabraId: string): Promise<void> => {
    const { error } = await supabase.rpc("eliminar_palabra", {
      p_torneo_id: torneoId,
      p_palabra_id: palabraId,
    });
    if (error) throw new Error(error.message);
  },
};