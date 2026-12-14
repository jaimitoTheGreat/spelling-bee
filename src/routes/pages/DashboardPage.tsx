import { MonitorPlay, Play, Square, RotateCcw, Volume2, Download, AlertTriangle, CheckCircle2, Lock, ArrowRight, Settings, ShieldAlert, Rocket, Skull } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { evaluacionApi } from "../../api/evaluacion";
import { participantesApi } from "../../api/participantes";
import { juecesApi } from "../../api/jueces";
import { vocabularioApi } from "../../api/vocabulario";
import { resultadosApi } from "../../api/resultados";
import { HistorialActividad } from "../../components/HistorialActividad";
import { reproducirPalabra } from "../../utils/audio";
import { useState, useEffect, useRef } from "react";
import { useTorneo } from "../../context/ToneoContext";
import { supabase } from "../../lib/supabase";

export function DashboardPage() {
  const { torneoActual, setTorneoActual } = useTorneo();
  const queryClient = useQueryClient();
  const [participanteSel, setParticipanteSel] = useState("");
  const [palabraSel, setPalabraSel] = useState("");
  const ultimoDesempateProcesado = useRef("");

  const { data: estado, isLoading } = useQuery({
    queryKey: ["estado-concurso", torneoActual?.id],
    queryFn: () => evaluacionApi.obtenerEstado(torneoActual!.id),
    enabled: !!torneoActual,
  });

  const { data: participantes } = useQuery({
    queryKey: ["participantes-ordenados", torneoActual?.id],
    queryFn: () => participantesApi.listar(torneoActual!.id, { estado: "activo", page: 1, limit: 50 }),
    enabled: !!torneoActual,
  });

  const { data: evaluacionesParticipantes } = useQuery({
    queryKey: ["participantes-evaluados-ronda", torneoActual?.id, estado?.ronda_actual],
    queryFn: async () => {
      const consulta = supabase
        .from("evaluaciones")
        .select("participante_id")
        .eq("torneo_id", torneoActual!.id)
        .eq("ronda_actual", estado?.ronda_actual || 1);
      const { data, error } = await consulta;
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    enabled: !!torneoActual && !!estado,
  });

  const { data: palabras } = useQuery({
    queryKey: ["vocabulario-sin-usar", torneoActual?.id, estado?.ronda_actual],
    queryFn: () => vocabularioApi.listar(torneoActual!.id, {
      page: 1,
      limit: 50,
      nivel: estado?.ronda_actual === 1 ? "Fácil" : estado?.ronda_actual === 2 ? "Media" : "Difícil",
    }),
    enabled: !!torneoActual && torneoActual.modo_automatizacion === 'manual',
  });

  const { data: jueces } = useQuery({
    queryKey: ["jueces-activos", torneoActual?.id],
    queryFn: () => juecesApi.listar(torneoActual!.id),
    enabled: !!torneoActual,
  });
  
  const { data: votosTurno } = useQuery({
    queryKey: ["votos-turno", estado?.palabra_actual_id],
    queryFn: () => evaluacionApi.obtenerVotosTurno(estado!.palabra_actual_id!),
    enabled: !!estado?.palabra_actual_id && estado.votacion_abierta,
    refetchInterval: 1000, 
  });

  const { data: clasificacion } = useQuery({
    queryKey: ["clasificacion", torneoActual?.id],
    queryFn: () => resultadosApi.obtenerTablaClasificacion(torneoActual!.id),
    enabled: !!torneoActual,
    refetchInterval: 3000,
  });

  const { data: empatados } = useQuery({
    queryKey: ["empatados", torneoActual?.id],
    queryFn: async () => {
      const { data } = await supabase.from("participantes").select("*").eq("torneo_id", torneoActual!.id).eq("estado", "desempate");
      return data || [];
    },
    enabled: !!torneoActual,
    refetchInterval: 2000,
  });

  const iniciarMutation = useMutation<void, Error, string>({
    mutationFn: (participanteId) => evaluacionApi.iniciarTurno(
      torneoActual!.id,
      participanteId,
      estado?.tipo_ronda === "muerte_subita" ? "" : palabraSel,
    ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["estado-concurso", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["vocabulario-sin-usar", torneoActual?.id] }),
      ]);
    },
  });

  const iniciarAutomaticoMutation = useMutation({
    mutationFn: () => evaluacionApi.iniciarTurnoAutomatico(torneoActual!.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["estado-concurso", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["vocabulario-sin-usar", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-evaluados-ronda", torneoActual?.id] }),
      ]);
    },
  });

  const finalizarMutation = useMutation({
    mutationFn: () => evaluacionApi.finalizarTurno(torneoActual!.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["estado-concurso"] }),
  });

  const avanzarMutation = useMutation({
    mutationFn: () => evaluacionApi.avanzarTurno(torneoActual!.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["estado-concurso", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-ordenados", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-evaluados-ronda", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["clasificacion", torneoActual?.id] }),
      ]);
    },
  });

  const reiniciarMutation = useMutation({
    mutationFn: () => evaluacionApi.reiniciarTurno(torneoActual!.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["estado-concurso"] }),
  });

  const toggleJuezMutation = useMutation({
    mutationFn: ({ id, estado }: { id: string, estado: "activo" | "inactivo" }) => juecesApi.toggleEstado(id, estado),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["jueces-activos"] }),
  });

  const configurarRondasMutation = useMutation({
    mutationFn: () => evaluacionApi.configurarRondas(torneoActual!.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["estado-concurso", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-ordenados", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-evaluados-ronda", torneoActual?.id] }),
      ]);
    },
  });

  const procesarCorteMutation = useMutation({
    mutationFn: async () => {
      const res = await evaluacionApi.procesarCorte(torneoActual!.id);
      if (res?.avanza) {
         await evaluacionApi.generarSecuenciaResultados(torneoActual!.id, estado?.ronda_actual || 1);
      }
      return res;
    },
    onSuccess: async (data) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["estado-concurso", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["empatados", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["clasificacion", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-ordenados", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-evaluados-ronda", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["torneos"] }),
        queryClient.invalidateQueries({ queryKey: ["torneos-ganadores"] }),
      ]);
      
      if (data?.empate) {
        alert("Se ha detectado un empate. Muerte Súbita activada. Inicia el turno del primer empatado.");
      } else {
        alert("Ronda procesada. Ve a la pantalla de proyección para ver los resultados.");
      }
    },
  });

  const resolverDesempateMutation = useMutation({
    mutationFn: () => evaluacionApi.resolverDesempateAutomatico(torneoActual!.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["estado-concurso", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["empatados", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["clasificacion", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-ordenados", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-evaluados-ronda", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["torneos"] }),
        queryClient.invalidateQueries({ queryKey: ["torneos-ganadores"] }),
      ]);
    },
  });

    const cambiarModoMutation = useMutation({
    mutationFn: async (nuevoModo: string) => {
      const { error } = await supabase.from("torneos").update({ modo_automatizacion: nuevoModo }).eq("id", torneoActual!.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: (_, nuevoModo) => {
      if (torneoActual) {
        const modoValido: "automatico" | "semiautomatico" | "manual" =
          nuevoModo === "automatico" || nuevoModo === "semiautomatico" || nuevoModo === "manual"
          ? nuevoModo
          : "semiautomatico";
        const torneoActualizado = { ...torneoActual, modo_automatizacion: modoValido };
        setTorneoActual(torneoActualizado); // Actualiza el contexto global
      }
    }
  });

  const juecesActivos = jueces?.filter(j => j.estado === "activo") || [];
  const idsJuecesActivos = new Set(juecesActivos.map(j => j.id));
  const votosOficialesTurno = (votosTurno ?? []).filter((voto) =>
    voto.enviado &&
    voto.participante_id === estado?.participante_actual_id &&
    idsJuecesActivos.has(voto.juez_id),
  );
  const idsQueYaVotaron = [...new Set(votosOficialesTurno.map((voto) => voto.juez_id))];
  const votosRecibidos = idsQueYaVotaron.length;
  const juecesFaltantes = juecesActivos.filter(j => !idsQueYaVotaron.includes(j.id));
  const votosValidos = idsQueYaVotaron.filter(id => idsJuecesActivos.has(id)).length;
  const votacionCompleta =
    juecesActivos.length > 0 &&
    juecesFaltantes.length === 0 &&
    votosValidos === juecesActivos.length;
  const enEspera = !estado?.participante_actual_id;
  const enTurno = estado?.participante_actual_id && !estado?.votacion_abierta;
  const enMuerteSubita = estado?.tipo_ronda === "muerte_subita";
  const idsParticipantesEvaluados = new Set(
    (evaluacionesParticipantes ?? []).map((evaluacion: { participante_id: string }) => evaluacion.participante_id)
  );
  const participantesPendientes = participantes?.data.filter(
    (participante) => !idsParticipantesEvaluados.has(participante.id)
  ) ?? [];
  const puntajePromedioTurno = votosOficialesTurno.length > 0
    ? (
      votosOficialesTurno.reduce(
        (total, voto) => total + Object.values(voto.criterios).reduce((suma, criterio) => suma + Number(criterio || 0), 0),
        0,
      ) / votosOficialesTurno.length
    ).toFixed(1)
    : null;

  const resolverDesempate = resolverDesempateMutation.mutate;
  useEffect(() => {
    if (
      estado?.tipo_ronda !== "muerte_subita" ||
      !estado.votacion_abierta ||
      !estado.participante_actual_id ||
      !estado.palabra_actual_id ||
      !votacionCompleta ||
      resolverDesempateMutation.isPending
    ) {
      return;
    }

    const claveTurno = `${estado.muerte_subita_intento ?? 0}:${estado.participante_actual_id}:${estado.palabra_actual_id}`;
    if (ultimoDesempateProcesado.current === claveTurno) return;
    ultimoDesempateProcesado.current = claveTurno;
    resolverDesempate();
  }, [
    estado?.tipo_ronda,
    estado?.votacion_abierta,
    estado?.participante_actual_id,
    estado?.palabra_actual_id,
    estado?.muerte_subita_intento,
    votacionCompleta,
    resolverDesempateMutation.isPending,
    resolverDesempate,
    torneoActual,
  ]);

  const errorOperacion = [
    configurarRondasMutation.error,
    iniciarMutation.error,
    iniciarAutomaticoMutation.error,
    avanzarMutation.error,
    procesarCorteMutation.error,
    resolverDesempateMutation.error,
  ].find((error): error is Error => error instanceof Error);

  let hayEmpateLider = false;
  if (clasificacion && clasificacion.length >= 2) {
    hayEmpateLider = clasificacion[0].puntajeTotal > 0 && clasificacion[0].puntajeTotal === clasificacion[1].puntajeTotal;
  }

  if (isLoading) return <div className="p-6 sb-mono">Cargando...</div>;

  const exportarCSV = () => {
    if (!clasificacion || clasificacion.length === 0) return;
    const headers = ["Posicion", "Nombre", "Institucion", "Nivel", "Puntos Totales"];
    const escapar = (valor: string | number) => `"${String(valor).replaceAll('"', '""').replaceAll("\r\n", "\n").replaceAll("\r", "\n")}"`;
    const filas = clasificacion.map((res, idx) => [
      idx + 1,
      res.participante.nombre,
      res.participante.institucion,
      res.participante.nivel_academico,
      res.puntajeTotal,
    ]);
    const csvContent = [headers, ...filas].map((fila) => fila.map(escapar).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `resultados_${torneoActual?.nombre}_ronda_${estado?.ronda_actual}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-20 animate-fade-in">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 animate-slide-down">
        <div>
          <h1 className="sb-display text-3xl sb-champagne">Control de Turnos</h1>
          <p className="sb-mono sb-faint mt-1">Panel General en Tiempo Real</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <a href="/proyeccion" target="_blank" rel="noreferrer" className="sb-btn sb-btn-secondary sb-btn-sm">
            <MonitorPlay size={16} className="mr-2"/> Proyección
          </a>
          
          {/* SELECTOR DE MODALIDAD */}
          <div className="flex items-center gap-2 bg-[var(--deep)] px-3 py-1.5 rounded-md border border-[var(--rule)]">
            <span className="text-xs font-bold text-[var(--faint)] uppercase">Modo:</span>
            <select 
              className="bg-transparent text-sm font-bold text-[var(--gold)] outline-none cursor-pointer"
              value={torneoActual?.modo_automatizacion || 'semiautomatico'}
              onChange={(e) => cambiarModoMutation.mutate(e.target.value)}
            >
              <option value="automatico">Automático</option>
              <option value="semiautomatico">Semiautomático</option>
              <option value="manual">Manual</option>
            </select>
          </div>
        </div>
      </div>

      {errorOperacion && (
        <div role="alert" className="sb-panel flex flex-wrap items-center gap-3 border border-[var(--vermilion)] p-4 font-semibold text-[var(--vermilion)]">
          <span>{errorOperacion.message}</span>
          {resolverDesempateMutation.error && estado?.tipo_ronda === "muerte_subita" && (
            <button
              className="sb-btn sb-btn-secondary ml-3"
              onClick={() => {
                ultimoDesempateProcesado.current = "";
                resolverDesempateMutation.reset();
                resolverDesempate();
              }}
            >
              Reintentar Muerte Súbita
            </button>
          )}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6 animate-slide-up delay-100 opacity-0">
          <div className={`sb-panel p-6 space-y-4 transition-colors ${enMuerteSubita ? 'border-[var(--vermilion)] bg-[var(--vermilion)]/5' : ''}`}>
            
            {empatados && empatados.length > 0 ? (
              <div className="space-y-4 border-2 border-[var(--vermilion)] p-4 rounded-lg bg-[var(--vermilion)]/5">
                <div className="text-center mb-4">
                  <Skull size={48} className="mx-auto text-[var(--vermilion)] animate-pulse mb-2" />
                  <h2 className="text-2xl font-bold text-[var(--vermilion)] uppercase tracking-widest">Muerte Súbita</h2>
                  <p className="text-sm text-[var(--muted)] mt-1">Cada participante empatado tendrá un nuevo turno. Se compararán sus puntajes de Muerte Súbita.</p>
                </div>
                <div className="space-y-2">
                  {empatados.map((p) => (
                    <div key={p.id} className="flex justify-between items-center bg-[var(--deep)] p-3 rounded border border-[var(--vermilion)]/30">
                      <span className="font-semibold text-[var(--champagne)]">{p.nombre}</span>
                      {estado?.participante_actual_id === p.id ? (
                        <span className="text-sm font-bold text-[var(--patina)] animate-pulse">Deletreando...</span>
                      ) : torneoActual?.modo_automatizacion === "automatico" ? (
                        <span className="text-sm text-[var(--muted)]">Pendiente de selección automática</span>
                      ) : (
                        <button
                          onClick={() => iniciarMutation.mutate(p.id)}
                          className="sb-btn sb-btn-secondary sb-btn-sm"
                          disabled={!!estado?.participante_actual_id || iniciarMutation.isPending}
                        >
                          Poner en Turno
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {!estado?.participante_actual_id && torneoActual?.modo_automatizacion === "automatico" && (
                  <button
                    onClick={() => iniciarAutomaticoMutation.mutate()}
                    disabled={iniciarAutomaticoMutation.isPending}
                    className="sb-btn sb-btn-primary w-full"
                  >
                    {iniciarAutomaticoMutation.isPending ? "Seleccionando..." : "Siguiente participante empatado (Auto)"}
                  </button>
                )}
              </div>
            ) : !estado?.total_rondas ? (
              <div className="text-center space-y-6 py-6">
                <Settings size={56} className="mx-auto text-[var(--gold)]" />
                <h2 className="text-2xl font-bold sb-champagne">Confirmar Inicio del Torneo</h2>
                <p className="text-sm text-[var(--muted)] max-w-md mx-auto">El torneo consta de 3 rondas. El orden de participación se asignará al azar.</p>
                <button onClick={() => configurarRondasMutation.mutate()} disabled={configurarRondasMutation.isPending} className="sb-btn sb-btn-primary text-xl px-12 py-4 mt-4 flex items-center justify-center gap-2 mx-auto">
                  {configurarRondasMutation.isPending ? "Iniciando..." : <><Rocket size={24} /> Iniciar Torneo Oficial</>}
                </button>
              </div>
            ) : enEspera ? (
              <div className="space-y-3">
                <div className="flex justify-between items-center mb-2">
                  <h2 className="text-lg font-semibold sb-champagne flex items-center"><Play size={18} className="mr-2 text-[var(--gold)]"/> Iniciar Turno</h2>
                  <span className="sb-chip sb-chip-patina font-bold">Ronda {estado.ronda_actual} de 3</span>
                </div>

                {torneoActual?.modo_automatizacion !== 'automatico' && (
                  <select className="sb-input" value={participanteSel} onChange={e => setParticipanteSel(e.target.value)}>
                    <option value="">Selecciona participante...</option>
                    {participantesPendientes.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                )}

                {torneoActual?.modo_automatizacion === 'manual' && (
                  <select className="sb-input" value={palabraSel} onChange={e => setPalabraSel(e.target.value)}>
                    <option value="">Selecciona palabra...</option>
                    {palabras?.data.filter(p => !p.usado).map(p => <option key={p.id} value={p.id}>{p.palabra} ({p.nivel_mcer})</option>)}
                  </select>
                )}

                <div className="flex flex-col sm:flex-row gap-2 mt-2">
                  <button 
                    className="sb-btn sb-btn-primary flex-1" 
                    disabled={
                      iniciarMutation.isPending ||
                      iniciarAutomaticoMutation.isPending ||
                      (torneoActual?.modo_automatizacion !== 'automatico' && !participanteSel) ||
                      (torneoActual?.modo_automatizacion === 'manual' && !palabraSel)
                    }
                    onClick={() => torneoActual?.modo_automatizacion === 'automatico' ? iniciarAutomaticoMutation.mutate() : iniciarMutation.mutate(participanteSel)}
                  >
                    <Play size={16} className="mr-2"/> 
                    {torneoActual?.modo_automatizacion === 'automatico' ? "Siguiente Alumno (Auto)" : "Iniciar Turno"}
                  </button>
                  <button className="sb-btn sb-btn-secondary flex-1 text-[var(--vermilion)] border-[var(--vermilion)]" onClick={() => { if(confirm("¿Finalizar la ronda actual y calcular quiénes pasan?")) procesarCorteMutation.mutate(); }} disabled={procesarCorteMutation.isPending}>
                    <ShieldAlert size={16} className="mr-2"/> {procesarCorteMutation.isPending ? "Calculando..." : "Finalizar Ronda"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {enMuerteSubita && (
                  <div role="status" className="flex items-center justify-center gap-2 rounded-lg border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-4 py-3 text-center font-bold tracking-wider text-[var(--vermilion)]">
                    <Skull size={20} />
                    MUERTE SÚBITA · INTENTO {estado?.muerte_subita_intento ?? 1}
                  </div>
                )}
                <div className="sb-inset p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div>
                    <p className="sb-mono sb-faint">Alumno en turno</p>
                    <p className="text-xl font-bold sb-champagne">{estado?.participante?.nombre}</p>
                    <p className="text-xl font-bold sb-gold mt-2">{estado?.palabra?.palabra}</p>
                  </div>
                  <button onClick={() => reproducirPalabra(estado!.palabra!.palabra, estado!.palabra!.audio_url)} className="sb-btn sb-btn-secondary sb-btn-sm w-full sm:w-auto">
                    <Volume2 size={16} className="mr-2"/> Escuchar
                  </button>
                </div>
                {enTurno ? (
                  <button className="sb-btn sb-btn-secondary w-full" onClick={() => finalizarMutation.mutate()}><Square size={16} className="mr-2"/> Finalizar Turno</button>
                ) : (
                  <div className="space-y-4">
                    <div className={`p-4 rounded border ${votacionCompleta ? 'bg-green-500/10 border-green-500/50' : 'bg-red-500/10 border-red-500/50'}`}>
                      <p className={`text-sm font-bold flex items-center gap-2 ${votacionCompleta ? 'text-green-500' : 'text-red-500'}`}>
                        {juecesActivos.length === 0 ? <><Lock size={16}/> Bloqueo de avance: no hay jueces activos</> : enMuerteSubita && resolverDesempateMutation.isPending ? <><Skull size={16}/> Calculando resultado de Muerte Súbita...</> : votacionCompleta ? <><CheckCircle2 size={16}/> Votación 100% completada</> : <><Lock size={16}/> Bloqueo de avance activo</>}
                      </p>
                      <p className="text-xs text-[var(--muted)] mt-1">Votos: {votosRecibidos} / {juecesActivos.length}</p>
                      {!votacionCompleta && juecesFaltantes.length > 0 && <p className="text-xs text-[var(--vermilion)] mt-2">Faltan: {juecesFaltantes.map(j => j.nombre).join(", ")}</p>}
                    </div>
                    
                    {estado?.tipo_ronda !== 'muerte_subita' && (
                      <button className="sb-btn sb-btn-primary w-full" disabled={!votacionCompleta || avanzarMutation.isPending} onClick={() => avanzarMutation.mutate()}>Siguiente Turno <ArrowRight size={16} className="ml-2"/></button>
                    )}
                  </div>
                )}
                
                <button className="sb-btn sb-btn-secondary w-full text-[var(--vermilion)] border-[var(--vermilion)] mt-2" onClick={() => { if(confirm("¿Reiniciar turno? Se borrarán los votos.")) reiniciarMutation.mutate(); }}>
                  <RotateCcw size={16} className="mr-2"/> Reiniciar Turno
                </button>
              </div>
            )}
          </div>

          <div className="sb-panel p-6">
            <h2 className="text-lg font-semibold sb-champagne mb-4">Jueces en Sala</h2>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-2">
              {jueces?.map(j => (
                <div key={j.id} className="flex justify-between items-center bg-[var(--deep)] p-3 rounded border border-[var(--rule)]">
                  <span className="text-sm text-[var(--champagne)]">{j.nombre}</span>
                  <button onClick={() => toggleJuezMutation.mutate({ id: j.id, estado: j.estado === 'activo' ? 'inactivo' : 'activo' })} className={`sb-chip ${j.estado === 'activo' ? 'sb-chip-patina' : ''}`}>
                    {j.estado === 'activo' ? 'Activo' : 'Inactivo'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6 animate-slide-up delay-200 opacity-0">
          <div className="sb-panel p-6 flex flex-col items-center justify-center min-h-[200px]">
             <h2 className="text-lg font-semibold sb-champagne mb-4">Resultados del Turno</h2>
             {votosRecibidos > 0 ? (
               <div className="text-center">
                 <p className="sb-display text-6xl sb-gold">{puntajePromedioTurno}</p>
                 <p className="text-sm text-[var(--muted)] mt-2">Promedio de {votosRecibidos} jueces</p>
               </div>
             ) : (
               <p className="text-sm text-[var(--muted)]">Sin votos registrados.</p>
             )}
          </div>

          <div className="sb-panel p-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
              <h2 className="text-lg font-semibold sb-champagne">Clasificación</h2>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <button onClick={exportarCSV} className="sb-btn sb-btn-secondary sb-btn-sm flex-1 sm:flex-none"><Download size={16} className="mr-2"/> CSV</button>
              </div>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="border-b border-[var(--rule)]">
                  <tr>
                    <th className="p-2 sb-mono text-[var(--faint)]">Pos</th>
                    <th className="p-2 sb-mono text-[var(--faint)]">Participante</th>
                    <th className="p-2 sb-mono text-[var(--faint)] text-right">Puntos</th>
                  </tr>
                </thead>
                <tbody>
                  {clasificacion?.map((res, idx) => {
                    const esEmpate = hayEmpateLider && idx < 2;
                    return (
                      <tr key={res.participante.id} className={`border-b border-[var(--rule)] ${esEmpate ? 'bg-[var(--vermilion)]/10' : ''}`}>
                        <td className="p-2 font-mono font-bold">{idx + 1}</td>
                        <td className="p-2 font-semibold sb-champagne">
                          {res.participante.nombre}
                          {esEmpate && <span className="ml-2 text-xs text-[var(--vermilion)] inline-flex items-center gap-1"><AlertTriangle size={12}/> Empate</span>}
                        </td>
                        <td className="p-2 text-right font-bold sb-gold">{res.puntajeTotal}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <HistorialActividad />
        </div>
      </div>
    </div>
  );
}