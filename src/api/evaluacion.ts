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
  const cupos = ronda < 3
    ? Math.ceil(totalParticipantes / 3)
    : 3;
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

export function resolverCorteDesempate(
  puntajes: Array<{ id: string; total: number }>,
  cupos: number,
): { clasificados: string[]; eliminados: string[]; empatados: string[]; cuposRestantes: number } {
  const ordenados = [...puntajes].sort((a, b) => b.total - a.total);
  if (cupos <= 0) {
    return {
      clasificados: [],
      eliminados: ordenados.map(({ id }) => id),
      empatados: [],
      cuposRestantes: 0,
    };
  }
  if (ordenados.length <= cupos) {
    return {
      clasificados: ordenados.map(({ id }) => id),
      eliminados: [],
      empatados: [],
      cuposRestantes: 0,
    };
  }

  const puntajeCorte = ordenados[cupos - 1].total;
  const superiores = ordenados.filter(({ total }) => total > puntajeCorte);
  const enCorte = ordenados.filter(({ total }) => total === puntajeCorte);
  const inferiores = ordenados.filter(({ total }) => total < puntajeCorte);

  if (enCorte.length > 1) {
    return {
      clasificados: superiores.map(({ id }) => id),
      eliminados: inferiores.map(({ id }) => id),
      empatados: enCorte.map(({ id }) => id),
      cuposRestantes: cupos - superiores.length,
    };
  }

  return {
    clasificados: ordenados.slice(0, cupos).map(({ id }) => id),
    eliminados: ordenados.slice(cupos).map(({ id }) => id),
    empatados: [],
    cuposRestantes: 0,
  };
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
      .select("ronda_actual,tipo_ronda,muerte_subita_intento")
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
      const { data: palabraManual, error: errorPalabraManual } = await supabase
        .from("vocabulario")
        .select("id")
        .eq("id", palabraId)
        .eq("torneo_id", torneoId)
        .eq("nivel_mcer", nivelPalabra)
        .eq("usado", false)
        .maybeSingle();
      if (errorPalabraManual) throw new Error(errorPalabraManual.message);
      if (!palabraManual) {
        throw new Error(`La palabra seleccionada no está disponible para la ronda ${ronda} (${nivelPalabra})`);
      }
    } else {
      const { data: palabras, error: errorPalabras } = await supabase.from("vocabulario")
        .select("id")
        .eq("torneo_id", torneoId)
        .eq("nivel_mcer", nivelPalabra)
        .eq("usado", false)
        .limit(500);

      if (errorPalabras) throw new Error(errorPalabras.message);
      if (!palabras || palabras.length === 0) throw new Error(`No hay palabras sin usar para el nivel ${nivelPalabra}`);
      palabraId = seleccionarAleatorio(palabras).id;
    }

    const { error: errEstado } = await supabase.from("estado_concurso")
      .update({
        participante_actual_id: participanteId,
        palabra_actual_id: palabraId,
        votacion_abierta: false,
        ...(estado.tipo_ronda === "muerte_subita" && (estado.muerte_subita_intento ?? 0) < 1
          ? { muerte_subita_intento: 1 }
          : {}),
      })
      .eq("torneo_id", torneoId);
      
    if (errEstado) throw new Error(errEstado.message);
    const { error: errorPalabra } = await supabase.from("vocabulario")
      .update({ usado: true })
      .eq("id", palabraId)
      .eq("torneo_id", torneoId);
    if (errorPalabra) throw new Error(errorPalabra.message);
  },

  iniciarTurnoAutomatico: async (torneoId: string) => {
    const { data: estado, error: errorEstado } = await supabase
      .from("estado_concurso")
      .select("ronda_actual,tipo_ronda,muerte_subita_intento")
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
      .select("participante_id,enviado,muerte_subita_intento")
      .eq("torneo_id", torneoId)
      .eq("ronda_actual", ronda);
    if (errorEvaluaciones) throw new Error(errorEvaluaciones.message);

    const participantesYaEvaluados = new Set(
      (evaluaciones ?? [])
        .filter((evaluacion) =>
          evaluacion.enviado &&
          (estado.tipo_ronda === "muerte_subita"
            ? evaluacion.muerte_subita_intento === (estado.muerte_subita_intento ?? 1)
            : evaluacion.muerte_subita_intento == null)
        )
        .map((evaluacion) => evaluacion.participante_id)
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
      total_rondas: 3,
      ronda_actual: 1,
      tipo_ronda: "regular",
      muerte_subita_intento: 0,
    }).eq("torneo_id", torneoId);
    if (errEstado) throw new Error(errEstado.message);

    const { data: participantes, error: errorParticipantes } = await supabase.from("participantes")
      .select("id")
      .eq("torneo_id", torneoId)
      .eq("estado", "activo");
    if (errorParticipantes) throw new Error(errorParticipantes.message);
    if (participantes && participantes.length > 0) {
      const mezclados = [...participantes];
      for (let i = mezclados.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [mezclados[i], mezclados[j]] = [mezclados[j], mezclados[i]];
      }
      for (let i = 0; i < mezclados.length; i++) {
        const { error } = await supabase.from("participantes")
          .update({ orden_participacion: i + 1 })
          .eq("id", mezclados[i].id)
          .eq("torneo_id", torneoId);
        if (error) throw new Error(error.message);
      }
    }
  },

  procesarCorte: async (torneoId: string) => {
    const { data, error } = await supabase.rpc("procesar_corte_atomico", {
      p_torneo_id: torneoId,
    });
    if (error) throw new Error(error.message);
    if (!data || typeof data !== "object") {
      throw new Error("La base de datos no devolvió el resultado del corte.");
    }

    const resultado = data as {
      avanza: boolean;
      finalizado: boolean;
      empate: boolean;
      ronda: number;
    };
    if (resultado.finalizado) {
      await evaluacionApi.generarSecuenciaResultados(torneoId, resultado.ronda);
    }
    return resultado;
  },

  generarSecuenciaResultados: async (torneoId: string, ronda: number) => {
    const { data: clasificacion, error } = await supabase
      .from("participantes")
      .select(`*, evaluaciones (criterios, palabra_id, ronda_actual, enviado, muerte_subita_intento)`)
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
          (evaluacion: { palabra_id: string; ronda_actual?: number; enviado?: boolean; muerte_subita_intento?: number | null }) =>
            evaluacion.ronda_actual === ronda &&
            evaluacion.enviado &&
            (evaluacion.muerte_subita_intento == null || evaluacion.muerte_subita_intento === 0) &&
            palabrasDelNivel.has(evaluacion.palabra_id),
        )
      );
    } else {
      elegibles = clasificacion.filter((participante) => participante.estado === "clasificado");
    }

    const res = elegibles.map((p) => {
      const votos = (p.evaluaciones || []).filter(
        (voto: { ronda_actual?: number; enviado?: boolean; muerte_subita_intento?: number | null }) =>
          voto.ronda_actual === ronda &&
          voto.enviado &&
          (voto.muerte_subita_intento == null || voto.muerte_subita_intento === 0)
      );
      const puntajeTotal = votos.reduce(
        (acc: number, voto: { criterios: Record<string, unknown> }) => acc + sumarCriterios(voto.criterios),
        0,
      );
      return { participante: p, puntajeTotal };
    }).sort((a, b) => b.puntajeTotal - a.puntajeTotal);

    const eliminados = res
      .filter((resultado) => resultado.participante.estado === "eliminado")
      .map((resultado) => resultado.participante.nombre);
    let secuencia: string[];
    if (ronda === 3) {
      const top3 = res
        .filter((resultado) => resultado.participante.estado === "clasificado")
        .slice(0, 3)
        .reverse()
        .map((resultado) => resultado.participante.nombre);
      secuencia = [...eliminados, ...top3];
    } else {
      secuencia = eliminados;
    }

    const { error: errorEstado } = await supabase.from("estado_concurso").update({
      secuencia_resultados: secuencia,
      indice_secuencia: 0,
      cantidad_eliminados: eliminados.length,
      mostrando_resultados: secuencia.length > 0,
      participante_actual_id: null,
      votacion_abierta: false,
    }).eq("torneo_id", torneoId);
    if (errorEstado) throw new Error(errorEstado.message);
  },

  resolverDesempateAutomatico: async (torneoId: string) => {
    const { data, error } = await supabase.rpc("resolver_desempate_atomico", {
      p_torneo_id: torneoId,
    });
    if (error) throw new Error(error.message);
    if (!data || typeof data !== "object") {
      throw new Error("La base de datos no devolvió el resultado de Muerte Súbita.");
    }

    const resultado = data as {
      avanza?: boolean;
      empate: boolean;
      finalizado?: boolean;
      esperando?: boolean;
      ronda?: number;
    };
    if (resultado.esperando || resultado.empate) return resultado;
    if (resultado.finalizado) {
      await evaluacionApi.generarSecuenciaResultados(torneoId, resultado.ronda ?? 3);
      return resultado;
    }
    if (resultado.avanza) {
      if (resultado.ronda == null) {
        throw new Error("La base de datos no devolvió la ronda resuelta.");
      }
      await evaluacionApi.generarSecuenciaResultados(torneoId, resultado.ronda);
    }
    return resultado;
  },
};