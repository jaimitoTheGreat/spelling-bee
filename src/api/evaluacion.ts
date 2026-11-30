import { supabase } from "../lib/supabase";
import type { EstadoConcurso, Participante, Palabra, Evaluacion } from "../types";

export const evaluacionApi = {
  // ─── Para el Organizador y el Juez ───
  obtenerEstado: async () => {
    const { data, error } = await supabase
      .from("estado_concurso")
      .select(`
        *,
        participante:participantes(*),
        palabra:vocabulario(*)
      `)
      .eq("id", 1)
      .single();
    
    if (error) throw new Error(error.message);
    return data as EstadoConcurso & { participante: Participante | null; palabra: Palabra | null };
  },

  // ─── Para el Organizador ───
  iniciarTurno: async (participanteId: string) => {
    // 1. Averiguar en qué ronda estamos para elegir el nivel de palabra
    const { data: estado } = await supabase.from("estado_concurso").select("ronda_actual, tipo_ronda").eq("id", 1).single();
    const ronda = estado?.ronda_actual || 1;
    
    let nivelPalabra = "Fácil";
    if (ronda === 2) nivelPalabra = "Media";
    if (ronda === 3) nivelPalabra = "Difícil";

    // 2. Seleccionar una palabra AL AZAR del nivel correspondiente
    const { data: palabras } = await supabase.from("vocabulario")
      .select("id")
      .eq("nivel_mcer", nivelPalabra)
      .limit(20); // Traemos varias para elegir una al azar

    if (!palabras || palabras.length === 0) throw new Error(`No hay palabras registradas para el nivel ${nivelPalabra}`);
    
    const palabraAlAzar = palabras[Math.floor(Math.random() * palabras.length)];

    // 3. Iniciar el turno con la palabra elegida
    const { error: errEstado } = await supabase.from("estado_concurso")
      .update({ participante_actual_id: participanteId, palabra_actual_id: palabraAlAzar.id, votacion_abierta: false })
      .eq("id", 1);
      
    if (errEstado) throw new Error(errEstado.message);

    // 4. Marcar la palabra como usada
    await supabase.from("vocabulario").update({ usado: true }).eq("id", palabraAlAzar.id);
  },

  finalizarTurno: async () => {
    const { error } = await supabase
      .from("estado_concurso")
      .update({ votacion_abierta: true })
      .eq("id", 1);
    if (error) throw new Error(error.message);
  },

  // ─── Para el Juez ───
    obtenerMiVoto: async (juezId: string, participanteId: string) => {
        const { data, error } = await supabase
        .from("evaluaciones")
        .select("*")
        .eq("juez_id", juezId)
        .eq("participante_id", participanteId) // <-- Filtramos por el turno actual
        .maybeSingle(); // <-- maybeSingle permite 0 o 1 fila sin lanzar error 406
        
        if (error) throw new Error(error.message);
        return data as Evaluacion | null;
    },

    guardarVoto: async (voto: Omit<Evaluacion, "id" | "created_at">) => {
        const { error } = await supabase.from("evaluaciones").upsert(
        [{ 
            juez_id: voto.juez_id, 
            participante_id: voto.participante_id, 
            palabra_id: voto.palabra_id, 
            criterios: voto.criterios, 
            enviado: voto.enviado 
        }], 
        { onConflict: "juez_id, participante_id" } 
        );
        
        if (error) {
        console.error("Error de Supabase al guardar voto:", error);
        throw new Error(error.message);
        }
    },
    obtenerVotosTurno: async (palabraId: string) => {
    const { data, error } = await supabase
      .from("evaluaciones")
      .select("*")
      .eq("palabra_id", palabraId);
    if (error) throw new Error(error.message);
    return data as Evaluacion[];
  },

    registrarEvento: async (mensaje: string, tipo: string = 'info') => {
    await supabase.from("historial_eventos").insert([{ mensaje, tipo }]);
  },

  avanzarTurno: async () => {
    const { error } = await supabase.rpc("avanzar_turno");
    if (error) throw new Error(error.message);
    await supabase.from("historial_eventos").insert([{ mensaje: "El organizador avanzó al siguiente turno", tipo: "ronda" }]);
  },

  cambiarRonda: async (ronda: number, tipo: "regular" | "muerte_subita") => {
    const { error } = await supabase
      .from("estado_concurso")
      .update({ ronda_actual: ronda, tipo_ronda: tipo })
      .eq("id", 1);
    if (error) throw new Error(error.message);
  },

  reiniciarTurno: async () => {
    // 1. Obtenemos el estado actual para saber a quién borrarle los votos
    const { data: estado } = await supabase.from("estado_concurso").select("*").eq("id", 1).single();
    
    if (estado?.participante_actual_id) {
      // 2. Borramos los votos emitidos para este participante
      await supabase.from("evaluaciones").delete().eq("participante_id", estado.participante_actual_id);
      
      // 3. Cerramos la votación (volvemos a bloquear)
      await supabase.from("estado_concurso").update({ votacion_abierta: false }).eq("id", 1);
      
      // 4. Registramos en el historial
      await supabase.from("historial_eventos").insert([{ mensaje: "Turno reiniciado. Votos borrados.", tipo: "alerta" }]);
    }
  },

  configurarRondas: async () => {
    // 1. Configuramos las 3 rondas
    const { error: errEstado } = await supabase.from("estado_concurso").update({ 
      total_rondas: 3, 
      ronda_actual: 1,
      tipo_ronda: "regular"
    }).eq("id", 1);
    if (errEstado) throw new Error(errEstado.message);

    // 2. Traemos a todos los participantes activos
    const { data: participantes } = await supabase.from("participantes").select("id").eq("estado", "activo");
    
    if (participantes && participantes.length > 0) {
      // 3. Mezclamos el arreglo (Algoritmo Fisher-Yates)
      const mezclados = [...participantes];
      for (let i = mezclados.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [mezclados[i], mezclados[j]] = [mezclados[j], mezclados[i]];
      }

      // 4. Actualizamos el orden en la base de datos
      for (let i = 0; i < mezclados.length; i++) {
        await supabase.from("participantes").update({ orden_participacion: i + 1 }).eq("id", mezclados[i].id);
      }
    }
  },

  procesarCorte: async () => {
    const { error } = await supabase.rpc("procesar_corte_ronda");
    if (error) throw new Error(error.message);
  },

  generarSecuenciaResultados: async (ronda: number) => {
    // 1. Traer a TODOS los participantes con su puntaje total
    const { data: clasificacion } = await supabase
      .from("participantes")
      .select(`*, evaluaciones (criterios)`)
      .neq("estado", "desempate"); // Excluimos a los que van a muerte súbita

    if (!clasificacion) return;

    // 2. Calcular puntos y ordenar
    const res = clasificacion.map((p) => {
      const votos = p.evaluaciones || [];
      const puntajeTotal = votos.reduce((acc: number, v: any) => 
        acc + (v.criterios.deletreo || 0) + (v.criterios.pronunciacion || 0) + (v.criterios.fluidez || 0), 0);
      return { participante: p, puntajeTotal };
    }).sort((a, b) => b.puntajeTotal - a.puntajeTotal);

    // 3. Definir el Top 3 y los Eliminados
    let secuencia: string[] = [];

    if (ronda === 3) {
      // Ronda 3: Solo mostramos el Top 3 (del 3ro al 1ro para suspenso)
      const top3 = res.slice(0, 3);
      secuencia = [...top3].reverse().map(r => r.participante.nombre);
    } else {
      // Rondas 1 y 2: Mostramos primero a los eliminados
      const pasan = ronda === 1 ? Math.ceil(res.length / 3) : 3;
      const eliminados = res.slice(pasan).map(r => r.participante.nombre);
      
      // Los ordenamos alfabéticamente o al azar para que no sea predecible
      secuencia = [...eliminados];
    }

    // 4. Guardar la secuencia en la BD y activar el modo "Mostrando Resultados"
    const { error } = await supabase.from("estado_concurso").update({
      secuencia_resultados: secuencia,
      indice_secuencia: 0,
      mostrando_resultados: true,
      participante_actual_id: null, // Quitamos al alumno del turno
      votacion_abierta: false
    }).eq("id", 1);

    if (error) throw new Error(error.message);
  },
};