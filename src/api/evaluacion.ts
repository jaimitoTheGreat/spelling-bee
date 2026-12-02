import { supabase } from "../lib/supabase";
import type { EstadoConcurso, Participante, Palabra, Evaluacion } from "../types";

export const evaluacionApi = {
  obtenerEstado: async (torneoId: string) => {
    const { data, error } = await supabase
      .from("estado_concurso")
      .select(`
        *,
        participante:participantes(*),
        palabra:vocabulario(*)
      `)
      .eq("torneo_id", torneoId)
      .single();
    
    if (error) throw new Error(error.message);
    return data as EstadoConcurso & { participante: Participante | null; palabra: Palabra | null };
  },

  iniciarTurno: async (torneoId: string, participanteId: string, palabraManualId?: string) => {
    const { data: estado } = await supabase.from("estado_concurso").select("ronda_actual").eq("torneo_id", torneoId).single();
    const ronda = estado?.ronda_actual || 1;
    
    let nivelPalabra = "Fácil";
    if (ronda === 2) nivelPalabra = "Media";
    if (ronda === 3) nivelPalabra = "Difícil";

    let palabraId = palabraManualId;

    if (!palabraId) {
      const { data: palabras } = await supabase.from("vocabulario")
        .select("id")
        .eq("torneo_id", torneoId)
        .eq("nivel_mcer", nivelPalabra)
        .eq("usado", false)
        .limit(20);

      if (!palabras || palabras.length === 0) throw new Error(`No hay palabras sin usar para el nivel ${nivelPalabra}`);
      palabraId = palabras[Math.floor(Math.random() * palabras.length)].id;
    }

    const { error: errEstado } = await supabase.from("estado_concurso")
      .update({ participante_actual_id: participanteId, palabra_actual_id: palabraId, votacion_abierta: false })
      .eq("torneo_id", torneoId);
      
    if (errEstado) throw new Error(errEstado.message);
    await supabase.from("vocabulario").update({ usado: true }).eq("id", palabraId);
  },

  iniciarTurnoAutomatico: async (torneoId: string) => {
    const { data: participantes } = await supabase.from("participantes")
      .select("id")
      .eq("torneo_id", torneoId)
      .eq("estado", "activo")
      .order("orden_participacion", { ascending: true })
      .limit(1);

    if (!participantes || participantes.length === 0) throw new Error("No hay participantes activos");
    
    await evaluacionApi.iniciarTurno(torneoId, participantes[0].id);
  },

  finalizarTurno: async (torneoId: string) => {
    const { error } = await supabase.from("estado_concurso").update({ votacion_abierta: true }).eq("torneo_id", torneoId);
    if (error) throw new Error(error.message);
  },

  obtenerMiVoto: async (juezId: string, participanteId: string) => {
    const { data, error } = await supabase
      .from("evaluaciones").select("*")
      .eq("juez_id", juezId)
      .eq("participante_id", participanteId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as Evaluacion | null;
  },

  guardarVoto: async (torneoId: string, voto: Omit<Evaluacion, "id" | "created_at" | "torneo_id">) => {
    const { error } = await supabase.from("evaluaciones").upsert(
      [{ ...voto, torneo_id: torneoId }],
      { onConflict: "juez_id, participante_id" } 
    );
    if (error) throw new Error(error.message);
  },

  obtenerVotosTurno: async (palabraId: string) => {
    const { data, error } = await supabase.from("evaluaciones").select("*").eq("palabra_id", palabraId);
    if (error) throw new Error(error.message);
    return data as Evaluacion[];
  },

  registrarEvento: async (torneoId: string, mensaje: string, tipo: string = 'info') => {
    await supabase.from("historial_eventos").insert([{ mensaje, tipo, torneo_id: torneoId }]);
  },

  avanzarTurno: async (torneoId: string) => {
    const { error } = await supabase.from("estado_concurso")
      .update({ participante_actual_id: null, palabra_actual_id: null, votacion_abierta: false })
      .eq("torneo_id", torneoId);
    if (error) throw new Error(error.message);
    await supabase.from("historial_eventos").insert([{ mensaje: "El organizador avanzó al siguiente turno", tipo: "ronda", torneo_id: torneoId }]);
  },

  cambiarRonda: async (torneoId: string, ronda: number, tipo: "regular" | "muerte_subita") => {
    const { error } = await supabase.from("estado_concurso")
      .update({ ronda_actual: ronda, tipo_ronda: tipo })
      .eq("torneo_id", torneoId);
    if (error) throw new Error(error.message);
  },

  reiniciarTurno: async (torneoId: string) => {
    const { data: estado } = await supabase.from("estado_concurso").select("*").eq("torneo_id", torneoId).single();
    if (estado?.participante_actual_id) {
      await supabase.from("evaluaciones").delete().eq("participante_id", estado.participante_actual_id);
      await supabase.from("estado_concurso").update({ votacion_abierta: false }).eq("torneo_id", torneoId);
      await supabase.from("historial_eventos").insert([{ mensaje: "Turno reiniciado. Votos borrados.", tipo: "alerta", torneo_id: torneoId }]);
    }
  },

  configurarRondas: async (torneoId: string) => {
    const { error: errEstado } = await supabase.from("estado_concurso").update({ 
      total_rondas: 3, ronda_actual: 1, tipo_ronda: "regular"
    }).eq("torneo_id", torneoId);
    if (errEstado) throw new Error(errEstado.message);

    const { data: participantes } = await supabase.from("participantes").select("id").eq("torneo_id", torneoId).eq("estado", "activo");
    if (participantes && participantes.length > 0) {
      const mezclados = [...participantes];
      for (let i = mezclados.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [mezclados[i], mezclados[j]] = [mezclados[j], mezclados[i]];
      }
      for (let i = 0; i < mezclados.length; i++) {
        await supabase.from("participantes").update({ orden_participacion: i + 1 }).eq("id", mezclados[i].id);
      }
    }
  },

  procesarCorte: async (torneoId: string) => {
    const { data: estado } = await supabase.from("estado_concurso").select("ronda_actual").eq("torneo_id", torneoId).single();
    const ronda = estado?.ronda_actual || 1;

    const { data: participantes } = await supabase.from("participantes").select(`id, nombre, evaluaciones (criterios)`).eq("torneo_id", torneoId).eq("estado", "activo");
    if (!participantes) return;

    const ranking = participantes.map(p => {
      const votos = p.evaluaciones || [];
      const total = votos.reduce((acc: number, v: any) => acc + (v.criterios.deletreo || 0) + (v.criterios.pronunciacion || 0) + (v.criterios.fluidez || 0), 0);
      return { id: p.id, total };
    }).sort((a, b) => b.total - a.total);

    const pasan = ronda === 1 ? Math.ceil(ranking.length / 3) : 3;
    const puntosCorte = ranking[pasan - 1]?.total || 0;
    
    let hayEmpate = false;

    for (let i = 0; i < ranking.length; i++) {
      const p = ranking[i];
      if (i >= pasan && p.total === puntosCorte) {
        hayEmpate = true;
        await supabase.from("participantes").update({ estado: "desempate" }).eq("id", p.id);
      } else if (i < pasan) {
        await supabase.from("participantes").update({ estado: "clasificado" }).eq("id", p.id);
      } else {
        await supabase.from("participantes").update({ estado: "eliminado" }).eq("id", p.id);
      }
    }

    if (!hayEmpate) {
      await supabase.from("estado_concurso").update({ ronda_actual: ronda + 1, participante_actual_id: null }).eq("torneo_id", torneoId);
      return { avanza: true, empate: false };
    } else {
      await supabase.from("estado_concurso").update({ tipo_ronda: 'muerte_subita', participante_actual_id: null }).eq("torneo_id", torneoId);
      return { avanza: false, empate: true };
    }
  },

  generarSecuenciaResultados: async (torneoId: string, ronda: number) => {
    const { data: clasificacion } = await supabase.from("participantes").select(`*, evaluaciones (criterios)`).eq("torneo_id", torneoId).neq("estado", "desempate");
    if (!clasificacion) return;

    const res = clasificacion.map((p) => {
      const votos = p.evaluaciones || [];
      const puntajeTotal = votos.reduce((acc: number, v: any) => acc + (v.criterios.deletreo || 0) + (v.criterios.pronunciacion || 0) + (v.criterios.fluidez || 0), 0);
      return { participante: p, puntajeTotal };
    }).sort((a, b) => b.puntajeTotal - a.puntajeTotal);

    let secuencia: string[] = [];
    if (ronda === 3) {
      const top3 = res.slice(0, 3);
      secuencia = [...top3].reverse().map(r => r.participante.nombre);
    } else {
      const pasan = ronda === 1 ? Math.ceil(res.length / 3) : 3;
      secuencia = res.slice(pasan).map(r => r.participante.nombre);
    }

    await supabase.from("estado_concurso").update({
      secuencia_resultados: secuencia, indice_secuencia: 0, mostrando_resultados: true, participante_actual_id: null, votacion_abierta: false
    }).eq("torneo_id", torneoId);
  },

  resolverDesempateAutomatico: async (torneoId: string) => {
    const { data: empatados } = await supabase.from("participantes").select("id, nombre").eq("torneo_id", torneoId).eq("estado", "desempate");
    const { data: evaluaciones } = await supabase.from("evaluaciones").select("*").eq("torneo_id", torneoId);
    
    // 1. Validamos que evaluaciones no sea nulo
    if (!empatados || empatados.length <= 1 || !evaluaciones) return; 

    let peorPuntaje = Infinity;
    let idEliminar = null;

    empatados.forEach(p => {
      const votos = evaluaciones.filter(e => e.participante_id === p.id);
      
      // 2. Casteamos los criterios a números para que TypeScript no se queje
      const total = votos.reduce((acc, v) => {
        const criterios = v.criterios as Record<string, number>;
        const suma = Object.values(criterios).reduce((a, b) => a + Number(b), 0);
        return acc + suma;
      }, 0);

      if (total < peorPuntaje) {
        peorPuntaje = total;
        idEliminar = p.id;
      }
    });

    if (idEliminar) {
      await supabase.from("participantes").update({ estado: "eliminado" }).eq("id", idEliminar);
    }

    const { data: restantes } = await supabase.from("participantes").select("id").eq("torneo_id", torneoId).eq("estado", "desempate");

    if (restantes && restantes.length === 1) {
      await supabase.from("participantes").update({ estado: "clasificado" }).eq("id", restantes[0].id);
      await supabase.from("estado_concurso").update({ tipo_ronda: 'regular', participante_actual_id: null, votacion_abierta: false }).eq("torneo_id", torneoId);
    } else if (restantes && restantes.length > 1) {
      await supabase.from("estado_concurso").update({ participante_actual_id: null, votacion_abierta: false }).eq("torneo_id", torneoId);
    }
  },
};