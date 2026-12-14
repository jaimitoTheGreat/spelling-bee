/* eslint-disable react-hooks/set-state-in-effect */
import { Lock, CheckCircle, Volume2, Check, LogOut, User, GraduationCap, Flame } from "lucide-react";
import { useState, useEffect } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { evaluacionApi } from "../../api/evaluacion";
import { CRITERIOS } from "../../types";
import { reproducirPalabra } from "../../utils/audio";
import { historialApi } from "../../api/historial";
import { LogoNova } from "../../components/LogoNova";

export function PanelJuezPage() {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const torneoId = user?.torneo_id; 
  
  const [puntos, setPuntos] = useState<Record<string, number>>({});
  const [editando, setEditando] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [cargadoInicial, setCargadoInicial] = useState(false);

  const { data: estado, isLoading } = useQuery({
    queryKey: ["estado-concurso-juez", torneoId],
    queryFn: () => evaluacionApi.obtenerEstado(torneoId!),
    enabled: !!torneoId,
    refetchInterval: 2000, 
  });

  const { data: miVoto } = useQuery({
    queryKey: ["mi-voto", user?.id, estado?.participante_actual_id, estado?.palabra_actual_id, estado?.ronda_actual],
    queryFn: () => evaluacionApi.obtenerMiVoto(
      user!.id,
      estado!.participante_actual_id!,
      estado!.palabra_actual_id!,
      estado!.ronda_actual,
    ),
    enabled: !!user?.id && !!estado?.participante_actual_id,
  });

  useEffect(() => {
    setPuntos({});
    setEditando(false);
    setErrorMsg("");
    setCargadoInicial(false);
  }, [
    estado?.participante_actual_id,
    estado?.palabra_actual_id,
    estado?.ronda_actual,
    estado?.muerte_subita_intento,
  ]);

  useEffect(() => {
    if (miVoto && miVoto.criterios && !cargadoInicial) {
      const criteriosParseados: Record<string, number> = {};
      Object.keys(miVoto.criterios).forEach((key) => {
        criteriosParseados[key] = Number(miVoto.criterios[key]);
      });
      setPuntos(criteriosParseados);
      setCargadoInicial(true);
    }
  }, [miVoto, cargadoInicial]);

  const enviarMutation = useMutation({
    mutationFn: () => {
      if (!estado?.votacion_abierta) {
        throw new Error("La votación está bloqueada mientras el participante está deletreando");
      }

      const completa = CRITERIOS.every(([id]) => puntos[id] !== undefined);
      if (!completa) {
        throw new Error("Completa los tres criterios antes de enviar el voto");
      }

      if (miVoto?.enviado && !editando) {
        throw new Error("El voto ya fue registrado");
      }

      if (!torneoId || !estado.participante_actual_id || !estado.palabra_actual_id) {
        throw new Error("No hay un turno activo");
      }

      return evaluacionApi.guardarVoto(torneoId, {
        juez_id: user!.id,
        participante_id: estado.participante_actual_id,
        palabra_id: estado.palabra_actual_id,
        criterios: puntos,
        enviado: true,
        ronda_actual: estado.ronda_actual,
        muerte_subita_intento: estado.tipo_ronda === "muerte_subita"
          ? estado.muerte_subita_intento ?? null
          : null,
      });
    },
    onSuccess: async () => {
      await historialApi.registrar(
        torneoId!,
        `Juez ${user?.nombre} emitió su voto para ${estado?.participante?.nombre}`,
        "voto"
      );

      await queryClient.invalidateQueries({
        queryKey: ["mi-voto"],
      });

      setEditando(false);
      setErrorMsg("");
    },
    onError: (error: Error) => {
      console.error(error);
      setErrorMsg(error.message || "Error al guardar el voto");
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--lacquer)]">
        <p className="sb-display text-2xl sb-champagne animate-pulse">Conectando con la mesa de control...</p>
      </div>
    );
  }

  if (!estado?.participante_actual_id) {
    return (
      <div className="min-h-screen bg-[var(--lacquer)] flex flex-col animate-fade-in">
        <header className="bg-[var(--raised)] border-b border-[var(--rule)] p-2 sm:p-4 flex justify-between items-center gap-2 shadow-sm">
          <span className="sm:hidden"><LogoNova size="sm" /></span>
          <span className="hidden sm:block"><LogoNova size="md" /></span>
          <div className="flex min-w-0 items-center gap-3">
            <span className="max-w-[30vw] break-words text-right text-xs font-bold text-[var(--champagne)] sm:max-w-none sm:text-sm">
              {user?.nombre}
            </span>
            <button
              onClick={logout}
              className="sb-btn sb-btn-sm flex shrink-0 items-center gap-2 border border-[var(--vermilion)] px-2 text-[var(--vermilion)] hover:bg-[var(--vermilion)]/10 sm:px-3"
              aria-label="Cerrar sesión"
            >
              <LogOut size={16} aria-hidden="true" /> <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="sb-panel p-12 max-w-2xl w-full animate-scale-in">
            {estado?.tipo_ronda === "muerte_subita" && (
              <div role="status" className="mb-6 flex items-center justify-center gap-2 rounded-lg border border-[var(--vermilion)] bg-[var(--vermilion)]/15 px-4 py-3 font-bold tracking-wider text-[var(--vermilion)]">
                <Flame size={20} /> MUERTE SÚBITA · RONDA {estado.ronda_actual}
              </div>
            )}
            <GraduationCap size={80} className="mx-auto text-[var(--faint)] mb-6 opacity-50" />
            <h1 className="sb-display text-4xl sb-champagne mb-2">Esperando Turno</h1>
            <p className="text-lg text-[var(--muted)]">El organizador aún no ha iniciado la participación del siguiente alumno.</p>
            <div className="mt-8 flex justify-center">
              <span className="sb-chip sb-chip-patina animate-pulse">En espera de instrucciones...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const abierta = estado.votacion_abierta;
  const votado = miVoto?.enviado && !editando;
  const totalSel = CRITERIOS.reduce((total, [id]) => total + (puntos[id] ?? 0), 0);
  const completa = CRITERIOS.every(([id]) => puntos[id] !== undefined);

  return (
    <div className="min-h-screen bg-[var(--lacquer)] flex flex-col animate-fade-in">
      <header className="bg-[var(--raised)] border-b border-[var(--rule)] p-2 sm:p-4 flex justify-between items-center gap-2 shadow-sm relative z-10">
        <span className="sm:hidden"><LogoNova size="sm" /></span>
        <span className="hidden sm:block"><LogoNova size="md" /></span>
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <div className="min-w-0 max-w-[30vw] text-right sm:max-w-none">
            <p className="break-words text-xs font-bold text-[var(--champagne)] sm:flex sm:items-center sm:justify-end sm:gap-2 sm:text-sm">
              <User size={16} className="hidden sm:inline" /> {user?.nombre}
            </p>
            <p className="hidden text-xs text-[var(--gold)] font-mono uppercase tracking-widest sm:block">Juez Evaluador</p>
          </div>
          <button
            onClick={logout}
            className="sb-btn sb-btn-sm flex shrink-0 items-center gap-2 border border-[var(--vermilion)] px-2 text-[var(--vermilion)] hover:bg-[var(--vermilion)]/10 sm:px-3"
            aria-label="Cerrar sesión"
          >
            <LogOut size={16} aria-hidden="true" /> <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 max-w-[1400px] w-full mx-auto grid content-start gap-4 md:grid-cols-2 items-start">
        
        <div className="sb-panel h-fit self-start flex flex-col gap-4 p-4 md:p-5 animate-slide-up delay-100 opacity-0">
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 font-bold tracking-wider ${
              estado.tipo_ronda === "muerte_subita"
                ? "border-[var(--vermilion)] bg-[var(--vermilion)]/15 text-[var(--vermilion)]"
                : "border-[var(--patina)] bg-[var(--patina)]/10 text-[var(--patina)]"
            }`}
          >
            <span className="flex items-center gap-2 text-sm sm:text-base">
              {estado.tipo_ronda === "muerte_subita" ? <Flame size={20} /> : <CheckCircle size={20} />}
              {estado.tipo_ronda === "muerte_subita" ? "MUERTE SÚBITA" : "RONDA REGULAR"}
            </span>
            <span className="text-xs sm:text-sm">
              {estado.palabra?.nivel_mcer ?? `Ronda ${estado.ronda_actual}`}
            </span>
          </div>

          <div>
            <p className="sb-mono text-[var(--faint)] mb-3">Participante en turno</p>
            <div className="flex flex-col sm:flex-row items-center gap-4 mb-4">
              <div className="flex h-24 w-24 items-center justify-center rounded-xl text-4xl font-black shrink-0" style={{ background: "var(--gold)", color: "var(--ink)" }}>
                {estado.participante?.nombre.substring(0, 2).toUpperCase()}
              </div>
              <div className="text-center sm:text-left">
                <h2 className="text-xl font-semibold text-[var(--champagne)]">
                  {estado.participante?.nombre ?? "Participante"}
                </h2>
                {estado.participante?.institucion && (
                  <p className="text-sm text-[var(--muted)] mt-1">{estado.participante.institucion}</p>
                )}
              </div>
            </div>
            <div className="sb-inset p-4 md:p-5 relative rounded-xl border border-[var(--rule-gold)] bg-[var(--deep)]">
              <p className="sb-mono text-[var(--faint)] mb-2">Palabra a deletrear</p>
              <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
                <div className="text-center sm:text-left w-full">
                  <p className="sb-display text-6xl md:text-7xl text-[var(--gold)] break-words">{estado.palabra?.palabra}</p>
                  <p className="text-2xl font-mono text-[var(--champagne)] mt-3 opacity-70">{estado.palabra?.ipa}</p>
                </div>
                <button onClick={() => reproducirPalabra(estado.palabra!.palabra, estado.palabra!.audio_url)} className="sb-btn sb-btn-secondary flex items-center justify-center shrink-0 w-16 h-16 rounded-full" title="Escuchar pronunciación">
                  <Volume2 size={32} className="text-[var(--patina)]" />
                </button>
              </div>
            </div>
          </div>
          <div className={`p-3 rounded-lg flex items-center justify-center gap-3 font-bold border ${!abierta ? 'bg-[var(--vermilion)]/10 border-[var(--vermilion)] text-[var(--vermilion)]' : 'bg-[var(--patina)]/10 border-[var(--patina)] text-[var(--patina)]'}`}>
            {!abierta ? <><Lock size={24} /> El participante está deletreando. Votación bloqueada.</> : <><CheckCircle size={24} /> Participación finalizada. Puedes emitir tu voto.</>}
          </div>
        </div>

        <div className="sb-panel h-fit self-start flex flex-col p-4 md:p-5 bg-[var(--raised)] animate-slide-up delay-200 opacity-0">
          <div className="mb-4">
            <h2 className="sb-display text-2xl text-[var(--champagne)]">Rúbrica de Evaluación</h2>
            <p className="sb-mono text-[var(--faint)] mt-1">Asigna un valor de 0 a 3 por criterio</p>
          </div>
          <div className="space-y-4">
            {CRITERIOS.map(([id, nombre]) => (
              <div key={id} className="bg-[var(--deep)] p-3 rounded-xl border border-[var(--rule)]">
                <span className="text-base font-bold text-[var(--champagne)] block mb-3">{nombre}</span>
                <div className="grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((p) => (
                    <button
                      key={p}
                      className={`h-12 md:h-14 rounded-lg text-xl font-black transition-all ${Number(puntos[id]) === p ? "bg-[var(--gold)] text-[var(--ink)] shadow-lg scale-105 border-2 border-[var(--gold-rich)]" : "bg-[var(--graphite)] text-[var(--champagne)] border border-[var(--rule)] hover:border-[var(--gold)] opacity-80"} disabled:opacity-30 disabled:cursor-not-allowed`}
                      disabled={!abierta || votado}
                      onClick={() => setPuntos((prev) => ({ ...prev, [id]: Number(p) }))}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 pt-4 border-t border-[var(--rule)]">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xl font-bold text-[var(--muted)]">Puntaje Total</span>
              <span className="text-4xl font-black text-[var(--gold)]">{totalSel} <span className="text-xl text-[var(--faint)]">/ 9</span></span>
            </div>
            {errorMsg && <p className="text-sm text-[var(--vermilion)] font-bold text-center mb-4">{errorMsg}</p>}
            {votado ? (
              <div className="bg-[var(--patina)]/10 border border-[var(--patina)] p-4 rounded-xl flex flex-col items-center justify-center gap-3">
                <span className="text-xl font-bold text-[var(--patina)] flex items-center gap-2"><Check size={28} /> Voto Registrado</span>
                <button className="sb-btn sb-btn-secondary w-full" onClick={() => setEditando(true)}>Corregir mi voto</button>
              </div>
            ) : (
              <button className="sb-btn sb-btn-primary w-full text-xl h-16 rounded-xl shadow-xl disabled:opacity-50 disabled:grayscale" disabled={!abierta || !completa || enviarMutation.isPending} onClick={() => enviarMutation.mutate()}>
                {enviarMutation.isPending ? "Guardando Voto..." : "ENVIAR VOTO OFICIAL"}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}