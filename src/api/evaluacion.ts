import { supabase } from "../lib/supabase";
import type { EstadoConcurso, Participante, Palabra, Evaluacion } from "../types";

export function obtenerNivelRonda(ronda: number): "Fácil" | "Media" | "Difícil" {
  if (ronda === 1) return "Fácil";
  if (ronda === 2) return "Media";
  if (ronda === 3) return "Difícil";
  throw new Error("El torneo finaliza después de la ronda 3");
}

export function calcularCuposCorte(ronda: number, totalParticipantes: number): number {
  obtenerNivelRonda(ronda);
  if (totalParticipantes <= 0) return 0;
  const cupos = ronda === 1 ? Math.ceil(totalParticipantes / 3) : 3;
  return Math.min(cupos, totalParticipantes);
}

export function hayEmpateEnCorte(puntajesOrdenados: number[], cupos: number): boolean {
  if (cupos <= 0 || cupos >= puntajesOrdenados.length) return false;
  const puntajeCorte = puntajesOrdenados[cupos - 1];
  const primerEmpate = puntajesOrdenados.findIndex((puntaje) => puntaje === puntajeCorte);
  return puntajesOrdenados.filter((puntaje) => puntaje === puntajeCorte).length > 1 && primerEmpate < cupos;
}

function seleccionarAleatorio<T>(items: T[]): T {
  if (items.length === 0) {
    throw new Error("No hay registros disponibles");
  }
  return items[Math.floor(Math.random() * items.length)];
}

function sumarCriterios(criterios: Record<string, unknown>): number {
  return ["deletreo", "pronunciacion", "fluidez"].reduce(
    (total, criterio) => total + (Number(criterios[criterio]) || 0),
    0,
  );
}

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
    const ronda = estado?.ronda_actual;
    if (!ronda) throw new Error("El torneo no tiene una ronda activa");
    const nivelPalabra = obtenerNivelRonda(ronda);

    const { data: participante } = await supabase
      .from("participantes")
      .select("id")
      .eq("id", participanteId)
      .eq("torneo_id", torneoId)
      .eq("estado", "activo")
      .maybeSingle();
    if (!participante) throw new Error("El participante no está activo en este torneo");

    let palabraId = palabraManualId;

    if (palabraId) {
      const { data: palabraManual } = await supabase
        .from("vocabulario")
        .select("id")
        .eq("id", palabraId)
        .eq("torneo_id", torneoId)
        .eq("nivel_mcer", nivelPalabra)
        .eq("usado", false)
        .maybeSingle();
      if (!palabraManual) {
        throw new Error(`La palabra seleccionada no está disponible para la ronda ${ronda} (${nivelPalabra})`);
      }
    } else {
      const { data: palabras } = await supabase.from("vocabulario")
        .select("id")
        .eq("torneo_id", torneoId)
        .eq("nivel_mcer", nivelPalabra)
        .eq("usado", false)
        .limit(20);

      if (!palabras || palabras.length === 0) throw new Error(`No hay palabras sin usar para el nivel ${nivelPalabra}`);
      palabraId = seleccionarAleatorio(palabras).id;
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
      .limit(50);

    if (!participantes || participantes.length === 0) throw new Error("No hay participantes activos");
    const participante = seleccionarAleatorio(participantes);
    await evaluacionApi.iniciarTurno(torneoId, participante.id);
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
    if (ronda < 1 || ronda > 3) throw new Error("La ronda actual no es válida");

    const { data: participantes } = await supabase.from("participantes").select(`id, nombre, evaluaciones (criterios)`).eq("torneo_id", torneoId).eq("estado", "activo");
    if (!participantes || participantes.length === 0) {
      throw new Error("No hay participantes activos para procesar el corte");
    }

    const ranking = participantes.map(p => {
      const votos = p.evaluaciones || [];
      const total = votos.reduce((acc: number, voto) => acc + sumarCriterios(voto.criterios), 0);
      return { id: p.id, total };
    }).sort((a, b) => b.total - a.total);

    const cupos = calcularCuposCorte(ronda, ranking.length);
    const puntosCorte = ranking[cupos - 1].total;
    const primerEmpate = ranking.findIndex(p => p.total === puntosCorte);
    const participantesEnCorte = ranking.filter(p => p.total === puntosCorte);
    const hayEmpate = hayEmpateEnCorte(ranking.map((participante) => participante.total), cupos);

    if (hayEmpate) {
      for (const participante of participantesEnCorte) {
        await supabase.from("participantes").update({ estado: "desempate" }).eq("id", participante.id).eq("torneo_id", torneoId);
      }

      for (const participante of ranking) {
        if (participante.total === puntosCorte) continue;
        const posicion = ranking.findIndex(p => p.id === participante.id);
        const estado = posicion < primerEmpate ? "clasificado" : "eliminado";
        await supabase.from("participantes").update({ estado }).eq("id", participante.id).eq("torneo_id", torneoId);
      }

      await supabase.from("estado_concurso").update({
        tipo_ronda: "muerte_subita",
        participante_actual_id: null,
        votacion_abierta: false,
      }).eq("torneo_id", torneoId);
      return { avanza: false, empate: true };
    }

    for (let i = 0; i < ranking.length; i++) {
      const estado = i < cupos ? "clasificado" : "eliminado";
      await supabase.from("participantes").update({ estado }).eq("id", ranking[i].id).eq("torneo_id", torneoId);
    }

    if (ronda === 3) {
      const { error: errorEstado } = await supabase.from("estado_concurso").update({
        ronda_actual: 3,
        tipo_ronda: "regular",
        participante_actual_id: null,
        votacion_abierta: false,
      }).eq("torneo_id", torneoId);
      if (errorEstado) throw new Error(errorEstado.message);
      const { error: errorTorneo } = await supabase.from("torneos")
        .update({ estado: "finalizado" })
        .eq("id", torneoId);
      if (errorTorneo) throw new Error(errorTorneo.message);
      await evaluacionApi.generarSecuenciaResultados(torneoId, 3);
      return { avanza: false, finalizado: true, empate: false };
    }

    await supabase.from("estado_concurso").update({
      ronda_actual: ronda + 1,
      tipo_ronda: "regular",
      participante_actual_id: null,
      votacion_abierta: false,
    }).eq("torneo_id", torneoId);
    return { avanza: true, finalizado: false, empate: false };
  },

  generarSecuenciaResultados: async (torneoId: string, ronda: number) => {
    const { data: clasificacion, error } = await supabase
      .from("participantes")
      .select(`*, evaluaciones (criterios, palabra_id)`)
      .eq("torneo_id", torneoId)
      .neq("estado", "desempate");
    if (error) throw new Error(error.message);
    if (!clasificacion) throw new Error("No se pudieron cargar los resultados del torneo");

    let elegibles = clasificacion;
    if (ronda < 3) {
      const nivel = obtenerNivelRonda(ronda);
      const { data: palabras, error: errorPalabras } = await supabase
        .from("vocabulario")
        .select("id")
        .eq("torneo_id", torneoId)
        .eq("nivel_mcer", nivel);
      if (errorPalabras) throw new Error(errorPalabras.message);

      const palabrasDelNivel = new Set((palabras ?? []).map((palabra) => palabra.id));
      elegibles = clasificacion.filter((participante) =>
        participante.evaluaciones?.some(
          (evaluacion: { palabra_id: string }) => palabrasDelNivel.has(evaluacion.palabra_id),
        )
      );
    } else {
      elegibles = clasificacion.filter((participante) => participante.estado === "clasificado");
    }

    const res = elegibles.map((p) => {
      const votos = p.evaluaciones || [];
      const puntajeTotal = votos.reduce(
        (acc: number, voto: { criterios: Record<string, unknown> }) => acc + sumarCriterios(voto.criterios),
        0,
      );
      return { participante: p, puntajeTotal };
    }).sort((a, b) => b.puntajeTotal - a.puntajeTotal);

    let secuencia: string[] = [];
    if (ronda === 3) {
      secuencia = [...res.slice(0, 3)].reverse().map((r) => r.participante.nombre);
    } else {
      const pasan = ronda === 1 ? Math.ceil(res.length / 3) : 3;
      secuencia = res
        .slice(pasan)
        .filter((r) => r.participante.estado === "eliminado")
        .map((r) => r.participante.nombre);
    }

    const { error: errorEstado } = await supabase.from("estado_concurso").update({
      secuencia_resultados: secuencia,
      indice_secuencia: 0,
      mostrando_resultados: secuencia.length > 0,
      participante_actual_id: null,
      votacion_abierta: false,
    }).eq("torneo_id", torneoId);
    if (errorEstado) throw new Error(errorEstado.message);
  },

  resolverDesempateAutomatico: async (torneoId: string) => {
    const { data: estado, error: errorEstado } = await supabase.from("estado_concurso")
      .select("ronda_actual")
      .eq("torneo_id", torneoId)
      .single();
    if (errorEstado) throw new Error(errorEstado.message);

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
      if (estado.ronda_actual === 3) {
        const { error: errorTorneo } = await supabase.from("torneos")
          .update({ estado: "finalizado" })
          .eq("id", torneoId);
        if (errorTorneo) throw new Error(errorTorneo.message);
      }
      await evaluacionApi.generarSecuenciaResultados(torneoId, estado.ronda_actual);
    } else if (restantes && restantes.length > 1) {
      await supabase.from("estado_concurso").update({ participante_actual_id: null, votacion_abierta: false }).eq("torneo_id", torneoId);
    }
  },
};