import { Lock, CheckCircle, Volume2, Check, LogOut, User, GraduationCap } from "lucide-react";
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
  
  const [puntos, setPuntos] = useState<Record<string, number>>({});
  const [editando, setEditando] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [cargadoInicial, setCargadoInicial] = useState(false);

  const { data: estado, isLoading } = useQuery({
    queryKey: ["estado-concurso-juez"],
    queryFn: evaluacionApi.obtenerEstado,
    refetchInterval: 2000, 
  });

  const { data: miVoto } = useQuery({
    queryKey: ["mi-voto", user?.id, estado?.participante_actual_id],
    queryFn: () => evaluacionApi.obtenerMiVoto(user!.id, estado!.participante_actual_id!),
    enabled: !!user?.id && !!estado?.participante_actual_id,
  });

  useEffect(() => {
    setPuntos({});
    setEditando(false);
    setErrorMsg("");
    setCargadoInicial(false);
  }, [estado?.participante_actual_id]);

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
    mutationFn: () => evaluacionApi.guardarVoto({
      juez_id: user!.id,
      participante_id: estado!.participante_actual_id!,
      palabra_id: estado!.palabra_actual_id!,
      criterios: puntos,
      enviado: true,
    }),
    onSuccess: async () => {
      await historialApi.registrar(`Juez ${user?.nombre} emitió su voto para ${estado?.participante?.nombre}`, "voto");
      queryClient.invalidateQueries({ queryKey: ["mi-voto"] });
      setEditando(false);
    },
    onError: (error: any) => {
      console.error(error);
      setErrorMsg(error.message || "Error al guardar el voto");
    }
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--lacquer)]">
        <p className="sb-display text-2xl sb-champagne animate-pulse">Conectando con la mesa de control...</p>
      </div>
    );
  }

  // --- VISTA DE ESPERA ---
  if (!estado?.participante_actual_id) {
    return (
      <div className="min-h-screen bg-[var(--lacquer)] flex flex-col">
        <header className="bg-[var(--raised)] border-b border-[var(--rule)] p-4 flex justify-between items-center shadow-sm">
          <LogoNova size="md" />
          <button onClick={logout} className="sb-btn sb-btn-secondary sb-btn-sm flex items-center gap-2">
            <LogOut size={16} /> Salir
          </button>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="sb-panel p-12 max-w-2xl w-full">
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

  // --- VISTA DE EVALUACIÓN ACTIVA ---
  const abierta = estado.votacion_abierta;
  const votado = miVoto?.enviado && !editando;
  const totalSel = Object.values(puntos).reduce((a, b) => a + b, 0);
  const completa = CRITERIOS.every(([id]) => puntos[id] !== undefined);

  return (
    <div className="min-h-screen bg-[var(--lacquer)] flex flex-col">
      {/* HEADER INSTITUCIONAL */}
      <header className="bg-[var(--raised)] border-b border-[var(--rule)] p-4 flex justify-between items-center shadow-sm relative z-10">
        <LogoNova size="md" />
        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-bold text-[var(--champagne)] flex items-center justify-end gap-2">
              <User size={16} /> {user?.nombre}
            </p>
            <p className="text-xs text-[var(--gold)] font-mono uppercase tracking-widest">Juez Evaluador</p>
          </div>
          <button onClick={logout} className="sb-btn sb-btn-secondary sb-btn-sm flex items-center gap-2">
            <LogOut size={16} /> Salir
          </button>
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL EXPANDIDO */}
      <main className="flex-1 p-4 md:p-8 max-w-[1400px] w-full mx-auto grid gap-6 md:grid-cols-2 items-stretch animate-fade-in">
        
        {/* COLUMNA IZQUIERDA: BANNER GIGANTE DEL ALUMNO */}
        <div className="sb-panel flex flex-col justify-between p-6 md:p-8 animate-slide-up delay-100 opacity-0">
          <div>
            <p className="sb-mono text-[var(--faint)] mb-4">Participante en turno</p>
            <div className="flex flex-col sm:flex-row items-center gap-6 mb-8">
              <div className="flex h-32 w-32 items-center justify-center rounded-xl text-5xl font-black shrink-0" style={{ background: "var(--gold)", color: "var(--ink)" }}>
                {estado.participante?.nombre.substring(0, 2).toUpperCase()}
              </div>
              <div className="text-center sm:text-left">
                <h1 className="sb-display text-4xl md:text-5xl text-[var(--champagne)] leading-tight mb-2">
                  {estado.participante?.nombre}
                </h1>
                <p className="text-lg text-[var(--muted)]">{estado.participante?.institucion}</p>
                <span className="sb-chip sb-chip-gold mt-3 inline-block text-sm px-4 py-1">Nivel {estado.participante?.nivel_mcer}</span>
              </div>
            </div>

            <div className="sb-inset p-6 md:p-8 relative rounded-xl border border-[var(--rule-gold)] bg-[var(--deep)]">
              <p className="sb-mono text-[var(--faint)] mb-2">Palabra a deletrear</p>
              <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="text-center sm:text-left w-full">
                  <p className="sb-display text-6xl md:text-7xl text-[var(--gold)] break-words">
                    {estado.palabra?.palabra}
                  </p>
                  <p className="text-2xl font-mono text-[var(--champagne)] mt-3 opacity-70">
                    {estado.palabra?.ipa}
                  </p>
                </div>
                <button 
                  onClick={() => reproducirPalabra(estado.palabra!.palabra, estado.palabra!.audio_url)} 
                  className="sb-btn sb-btn-secondary flex items-center justify-center shrink-0 w-20 h-20 rounded-full" 
                  title="Escuchar pronunciación"
                >
                  <Volume2 size={40} className="text-[var(--patina)]" />
                </button>
              </div>
            </div>
          </div>

          {/* ESTADO DE LA VOTACIÓN */}
          <div className={`mt-6 p-4 rounded-lg flex items-center justify-center gap-3 font-bold border ${!abierta ? 'bg-[var(--vermilion)]/10 border-[var(--vermilion)] text-[var(--vermilion)]' : 'bg-[var(--patina)]/10 border-[var(--patina)] text-[var(--patina)]'}`}>
            {!abierta ? (
              <><Lock size={24} /> El participante está deletreando. Votación bloqueada.</>
            ) : (
              <><CheckCircle size={24} /> Participación finalizada. Puedes emitir tu voto.</>
            )}
          </div>
        </div>

        {/* COLUMNA DERECHA: RÚBRICA TÁCTIL */}
        <div className="sb-panel flex flex-col p-6 md:p-8 bg-[var(--raised)] animate-slide-up delay-200 opacity">
          <div className="mb-6">
            <h2 className="sb-display text-2xl text-[var(--champagne)]">Rúbrica de Evaluación</h2>
            <p className="sb-mono text-[var(--faint)] mt-1">Asigna un valor de 0 a 3 por criterio</p>
          </div>
          
          <div className="flex-1 space-y-6">
            {CRITERIOS.map(([id, nombre]) => (
              <div key={id} className="bg-[var(--deep)] p-4 rounded-xl border border-[var(--rule)]">
                <span className="text-lg font-bold text-[var(--champagne)] block mb-4">{nombre}</span>
                <div className="grid grid-cols-4 gap-3">
                  {[0, 1, 2, 3].map((p) => (
                    <button
                      key={p}
                      className={`h-16 md:h-20 rounded-lg text-2xl font-black transition-all ${
                        Number(puntos[id]) === p 
                          ? "bg-[var(--gold)] text-[var(--ink)] shadow-lg scale-105 border-2 border-[var(--gold-rich)]" 
                          : "bg-[var(--graphite)] text-[var(--champagne)] border border-[var(--rule)] hover:border-[var(--gold)] opacity-80"
                      } disabled:opacity-30 disabled:cursor-not-allowed`}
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

          <div className="mt-8 pt-6 border-t border-[var(--rule)]">
            <div className="flex items-center justify-between mb-6">
              <span className="text-xl font-bold text-[var(--muted)]">Puntaje Total</span>
              <span className="text-5xl font-black text-[var(--gold)]">{totalSel} <span className="text-2xl text-[var(--faint)]">/ 9</span></span>
            </div>

            {errorMsg && (
              <p className="text-sm text-[var(--vermilion)] font-bold text-center mb-4">{errorMsg}</p>
            )}

            {votado ? (
              <div className="bg-[var(--patina)]/10 border border-[var(--patina)] p-6 rounded-xl flex flex-col items-center justify-center gap-4">
                <span className="text-xl font-bold text-[var(--patina)] flex items-center gap-2">
                  <Check size={28} /> Voto Registrado
                </span>
                <button className="sb-btn sb-btn-secondary w-full" onClick={() => setEditando(true)}>
                  Corregir mi voto
                </button>
              </div>
            ) : (
              <button
                className="sb-btn sb-btn-primary w-full text-2xl h-20 rounded-xl shadow-xl disabled:opacity-50 disabled:grayscale"
                disabled={!abierta || !completa || enviarMutation.isPending}
                onClick={() => enviarMutation.mutate()}
              >
                {enviarMutation.isPending ? "Guardando Voto..." : "ENVIAR VOTO OFICIAL"}
              </button>
            )}
          </div>
        </div>

      </main>
    </div>
  );
}