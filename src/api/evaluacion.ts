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

export function estadoElegibleParticipante(tipoRonda: "regular" | "muerte_subita"): "activo" | "desempate" {
  return tipoRonda === "muerte_subita" ? "desempate" : "activo";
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
    const { data: estado, error: errorEstadoLectura } = await supabase
      .from("estado_concurso")
      .select("ronda_actual,tipo_ronda")
      .eq("torneo_id", torneoId)
      .single();
    if (errorEstadoLectura) throw new Error(errorEstadoLectura.message);
    const ronda = estado?.ronda_actual;
    if (!ronda) throw new Error("El torneo no tiene una ronda activa");
    const nivelPalabra = obtenerNivelRonda(ronda);

    const estadoElegible = estadoElegibleParticipante(estado?.tipo_ronda ?? "regular");
    const { data: participante, error: errorParticipante } = await supabase
      .from("participantes")
      .select("id")
      .eq("id", participanteId)
      .eq("torneo_id", torneoId)
      .eq("estado", estadoElegible)
      .maybeSingle();
    if (errorParticipante) throw new Error(errorParticipante.message);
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
        .limit(500);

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
    const { data: estado, error: errorEstado } = await supabase
      .from("estado_concurso")
      .select("ronda_actual,tipo_ronda")
      .eq("torneo_id", torneoId)
      .single();
    if (errorEstado) throw new Error(errorEstado.message);
    const ronda = estado?.ronda_actual || 1;

    const { data: participantes, error } = await supabase.from("participantes")
      .select("id")
      .eq("torneo_id", torneoId)
      .eq("estado", estadoElegibleParticipante(estado.tipo_ronda))
      .order("orden_participacion", { ascending: true })
      .limit(50);

    if (error) throw new Error(error.message);
    if (!participantes || participantes.length === 0) throw new Error("No hay participantes activos");
    const { data: evaluaciones, error: errorEvaluaciones } = await supabase
      .from("evaluaciones")
      .select("participante_id")
      .eq("torneo_id", torneoId)
      .eq("ronda_actual", ronda);
    if (errorEvaluaciones) throw new Error(errorEvaluaciones.message);

    const participantesYaEvaluados = new Set(
      (evaluaciones ?? []).map((evaluacion: { participante_id: string }) => evaluacion.participante_id)
    );
    const pendientes = participantes.filter((participante) => !participantesYaEvaluados.has(participante.id));
    if (pendientes.length === 0) throw new Error("Todos los participantes activos ya tuvieron turno en esta ronda");
    const participante = seleccionarAleatorio(pendientes);
    await evaluacionApi.iniciarTurno(torneoId, participante.id);
  },

  finalizarTurno: async (torneoId: string) => {
    const { error } = await supabase.from("estado_concurso").update({ votacion_abierta: true }).eq("torneo_id", torneoId);
    if (error) throw new Error(error.message);
  },

  obtenerMiVoto: async (juezId: string, participanteId: string, palabraId?: string, rondaActual?: number) => {
    let query = supabase
      .from("evaluaciones")
      .select("*")
      .eq("juez_id", juezId)
      .eq("participante_id", participanteId);
    if (palabraId) query = query.eq("palabra_id", palabraId);
    if (rondaActual) query = query.eq("ronda_actual", rondaActual);

    const { data, error } = await query.maybeSingle();
    if (error) throw new Error(error.message);
    return data as Evaluacion | null;
  },

  guardarVoto: async (torneoId: string, voto: Omit<Evaluacion, "id" | "created_at" | "torneo_id">) => {
    const { error } = await supabase.from("evaluaciones").upsert(
      [{ ...voto, torneo_id: torneoId }],
      { onConflict: "juez_id,palabra_id" } 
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
    const { data: estado, error: errorEstado } = await supabase
      .from("estado_concurso")
      .select("participante_actual_id,palabra_actual_id,votacion_abierta")
      .eq("torneo_id", torneoId)
      .single();
    if (errorEstado) throw new Error(errorEstado.message);
    if (!estado?.participante_actual_id || !estado.palabra_actual_id) {
      throw new Error("No hay un turno activo que pueda avanzarse");
    }
    if (!estado.votacion_abierta) {
      throw new Error("Finaliza el turno antes de avanzar");
    }

    const [{ data: juecesActivos, error: errorJueces }, { data: votos, error: errorVotos }] =
      await Promise.all([
        supabase.from("jueces")
          .select("id")
          .eq("torneo_id", torneoId)
          .eq("estado", "activo"),
        supabase.from("evaluaciones")
          .select("juez_id,enviado")
          .eq("palabra_id", estado.palabra_actual_id),
      ]);
    if (errorJueces) throw new Error(errorJueces.message);
    if (errorVotos) throw new Error(errorVotos.message);
    if (!juecesActivos || juecesActivos.length === 0) {
      throw new Error("No hay jueces activos. El avance está bloqueado.");
    }

    const idsJuecesActivos = new Set(juecesActivos.map((juez) => juez.id));
    const idsConVoto = new Set(
      (votos ?? [])
        .filter((voto: { juez_id: string; enviado: boolean }) => voto.enviado && idsJuecesActivos.has(voto.juez_id))
        .map((voto: { juez_id: string }) => voto.juez_id)
    );
    if (idsConVoto.size !== idsJuecesActivos.size) {
      throw new Error(`Avance bloqueado: faltan ${idsJuecesActivos.size - idsConVoto.size} voto(s) de jueces activos.`);
    }

    const { error } = await supabase.rpc("avanzar_turno", {
      p_torneo_id: torneoId,
    });
    if (error) throw new Error(error.message);
  },

  cambiarRonda: async (torneoId: string, ronda: number, tipo: "regular" | "muerte_subita") => {
    const { error } = await supabase.from("estado_concurso")
      .update({ ronda_actual: ronda, tipo_ronda: tipo })
      .eq("torneo_id", torneoId);
    if (error) throw new Error(error.message);
  },

  reiniciarTurno: async (torneoId: string) => {
    const { data: estado, error: errorEstado } = await supabase
      .from("estado_concurso")
      .select("participante_actual_id,palabra_actual_id,ronda_actual")
      .eq("torneo_id", torneoId)
      .single();
    if (errorEstado) throw new Error(errorEstado.message);
    if (estado?.participante_actual_id) {
      let consulta = supabase
        .from("evaluaciones")
        .delete()
        .eq("torneo_id", torneoId)
        .eq("participante_id", estado.participante_actual_id);
      if (estado.palabra_actual_id) consulta = consulta.eq("palabra_id", estado.palabra_actual_id);
      if (estado.ronda_actual) consulta = consulta.eq("ronda_actual", estado.ronda_actual);
      const { error: errorVotos } = await consulta;
      if (errorVotos) throw new Error(errorVotos.message);

      const { error: errorEstadoActual } = await supabase
        .from("estado_concurso")
        .update({ votacion_abierta: false })
        .eq("torneo_id", torneoId);
      if (errorEstadoActual) throw new Error(errorEstadoActual.message);

      const { error: errorHistorial } = await supabase
        .from("historial_eventos")
        .insert([{ mensaje: "Turno reiniciado. Votos del turno borrados.", tipo: "alerta", torneo_id: torneoId }]);
      if (errorHistorial) throw new Error(errorHistorial.message);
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

    const { data: participantes, error: errorParticipantes } = await supabase
      .from("participantes")
      .select(`id, nombre, evaluaciones (juez_id, criterios, ronda_actual)`)
      .eq("torneo_id", torneoId)
      .eq("estado", "activo");
    if (errorParticipantes) throw new Error(errorParticipantes.message);
    if (!participantes || participantes.length === 0) {
      throw new Error("No hay participantes activos para procesar el corte");
    }

    const { data: juecesActivos, error: errorJueces } = await supabase
      .from("jueces")
      .select("id")
      .eq("torneo_id", torneoId)
      .eq("estado", "activo");
    if (errorJueces) throw new Error(errorJueces.message);
    if (!juecesActivos || juecesActivos.length === 0) {
      throw new Error("No hay jueces activos para procesar el corte");
    }

    const idsJuecesActivos = new Set(juecesActivos.map((juez) => juez.id));
    for (const participante of participantes) {
      const votosEnRonda = (participante.evaluaciones || []).filter(
        (voto: { ronda_actual?: number }) => !voto.ronda_actual || voto.ronda_actual === ronda
      );
      const idsVotaron = new Set(
        votosEnRonda
          .map((voto: { juez_id: string }) => voto.juez_id)
          .filter((juezId: string) => idsJuecesActivos.has(juezId))
      );
      if (idsVotaron.size < idsJuecesActivos.size) {
        throw new Error(`Falta el voto de ${idsJuecesActivos.size - idsVotaron.size} juez(es) para ${participante.nombre}.`);
      }
    }

    const ranking = participantes.map(p => {
      const votos = (p.evaluaciones || []).filter(
        (voto: { ronda_actual?: number }) => !voto.ronda_actual || voto.ronda_actual === ronda
      );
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
      for (const participante of ranking.slice(0, 3)) {
        await supabase.from("participantes")
          .update({ estado: "clasificado" })
          .eq("id", participante.id)
          .eq("torneo_id", torneoId);
      }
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

    for (const participante of ranking.slice(0, cupos)) {
      await supabase.from("participantes")
        .update({ estado: "activo" })
        .eq("id", participante.id)
        .eq("torneo_id", torneoId);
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
      const votos = (p.evaluaciones || []).filter(
        (voto: { ronda_actual?: number }) => !voto.ronda_actual || voto.ronda_actual === ronda
      );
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
    const { data: evaluaciones } = await supabase
      .from("evaluaciones")
      .select("*")
      .eq("torneo_id", torneoId)
      .eq("ronda_actual", estado.ronda_actual);
    const { data: juecesActivos } = await supabase
      .from("jueces")
      .select("id")
      .eq("torneo_id", torneoId)
      .eq("estado", "activo");
    
    // 1. Validamos que evaluaciones no sea nulo
    if (!empatados || empatados.length <= 1 || !evaluaciones) return; 
    if (!juecesActivos || juecesActivos.length === 0) return;

    let peorPuntaje = Infinity;
    let idEliminar = null;

    empatados.forEach(p => {
      const votos = evaluaciones.filter((e: Evaluacion & { juez_id: string }) =>
        e.participante_id === p.id &&
        juecesActivos.some((juez) => juez.id === e.juez_id)
      );
      if (votos.length < juecesActivos.length) return;
      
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
      if (estado.ronda_actual === 3) {
        await supabase.from("estado_concurso").update({ tipo_ronda: 'regular', participante_actual_id: null, votacion_abierta: false }).eq("torneo_id", torneoId);
        const { error: errorTorneo } = await supabase.from("torneos")
          .update({ estado: "finalizado" })
          .eq("id", torneoId);
        if (errorTorneo) throw new Error(errorTorneo.message);
        await evaluacionApi.generarSecuenciaResultados(torneoId, 3);
      } else {
        const { data: clasificados } = await supabase
          .from("participantes")
          .select("id")
          .eq("torneo_id", torneoId)
          .eq("estado", "clasificado");
        if (clasificados) {
          for (const clasificado of clasificados) {
            await supabase.from("participantes")
              .update({ estado: "activo" })
              .eq("id", clasificado.id)
              .eq("torneo_id", torneoId);
          }
        }
        await supabase.from("estado_concurso").update({
          ronda_actual: estado.ronda_actual + 1,
          tipo_ronda: "regular",
          participante_actual_id: null,
          votacion_abierta: false,
        }).eq("torneo_id", torneoId);
      }
    } else if (restantes && restantes.length > 1) {
      await supabase.from("estado_concurso").update({ participante_actual_id: null, votacion_abierta: false }).eq("torneo_id", torneoId);
    }
  },
};