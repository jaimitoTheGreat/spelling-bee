import { Lock, CheckCircle, Volume2, Check } from "lucide-react";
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

  // 1. Cuando cambia el participante, reseteamos todo
  useEffect(() => {
    setPuntos({});
    setEditando(false);
    setErrorMsg("");
    setCargadoInicial(false);
  }, [estado?.participante_actual_id]);

  // 2. Solo cargamos el voto de la BD la primera vez, para no sobrescribir los clics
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

  if (isLoading){
    return <div className="p-6 sb-mono text-center min-h-screen flex items-center justify-center">
      Conectando con la mesa de control...
    </div>
  }
  if (!estado?.participante_actual_id) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-[var(--lacquer)]">
        {/* LOGO INSTITUCIONAL AGREGADO AQUÍ */}
        <div className="mb-12">
          <LogoNova size="lg" vertical={true} />
        </div>
        
        <h1 className="sb-display text-3xl sb-champagne mb-2">Esperando Turno</h1>
        <p className="text-[var(--muted)] mb-6">El organizador aún no ha iniciado la participación.</p>
        <button onClick={logout} className="sb-btn sb-btn-secondary">Salir</button>
      </div>
    );
  }

  const abierta = estado.votacion_abierta;
  const votado = miVoto?.enviado && !editando;
  const totalSel = Object.values(puntos).reduce((a, b) => a + b, 0);
  const completa = CRITERIOS.every(([id]) => puntos[id] !== undefined);

  return (
    <div className="min-h-screen bg-[var(--lacquer)] p-4 md:p-6 pb-24">
      <header className="mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 max-w-4xl mx-auto">
        <div>
          <h1 className="sb-display text-2xl md:text-3xl text-[var(--champagne)]">Panel del Juez</h1>
          <p className="sb-mono text-[var(--faint)] mt-1">Sesión de {user?.nombre}</p>
        </div>
        <button onClick={logout} className="sb-btn sb-btn-secondary sb-btn-sm w-full md:w-auto">Salir</button>
      </header>

      <div className="mx-auto grid max-w-4xl gap-5 md:grid-cols-2">
        {/* Tarjeta del Alumno */}
        <div className="sb-panel space-y-4 p-5 md:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-md text-xl font-bold" style={{ background: "var(--gold)", color: "var(--ink)" }}>
              {estado.participante?.nombre.substring(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="text-lg font-semibold sb-champagne leading-tight">{estado.participante?.nombre}</p>
              <p className="text-xs sb-muted mt-1">{estado.participante?.institucion}</p>
            </div>
          </div>

          <div className="sb-inset p-4 relative">
            <p className="sb-mono sb-faint">Palabra a evaluar</p>
            <div className="flex justify-between items-center mt-2">
              <div>
                <p className="sb-display text-4xl md:text-5xl sb-gold">{estado.palabra?.palabra}</p>
                <p className="text-sm font-mono text-[var(--muted)] mt-1">{estado.palabra?.ipa}</p>
              </div>
              <button 
                onClick={() => reproducirPalabra(estado.palabra!.palabra, estado.palabra!.audio_url)} 
                className="sb-btn sb-btn-secondary !p-0 flex items-center justify-center shrink-0" 
                style={{ width: '48px', height: '48px', borderRadius: '50%' }}
                title="Escuchar pronunciación"
              >
                <Volume2 size={24} className="text-[var(--patina)]" />
              </button>
            </div>
          </div>
          
          {!abierta ? (
            <p className="sb-inset p-3 text-xs text-[var(--vermilion)] flex items-center justify-center gap-2 font-semibold border border-[var(--vermilion)]/30 bg-[var(--vermilion)]/5 rounded">
              <Lock size={16} /> El participante está deletreando. Votación bloqueada.
            </p>
          ) : (
            <p className="sb-inset p-3 text-xs text-[var(--patina)] flex items-center justify-center gap-2 font-semibold border border-[var(--patina)]/30 bg-[var(--patina)]/5 rounded">
              <CheckCircle size={16} /> Participación finalizada. Puedes emitir tu voto.
            </p>
          )}
        </div>

        {/* Rúbrica */}
        <div className="sb-panel space-y-5 p-5 md:p-6 flex flex-col justify-between">
          <div>
            <p className="sb-mono sb-faint mb-4">Rúbrica de evaluación · 0–3</p>
            
            {CRITERIOS.map(([id, nombre]) => (
              <div key={id} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
                <span className="text-sm sb-champagne font-medium">{nombre}</span>
                <div className="flex gap-2 w-full sm:w-auto">
                  {[0, 1, 2, 3].map((p) => (
                    <button
                      key={p}
                      className="sb-rubro flex-1 sm:flex-none"
                      style={{
                        background: Number(puntos[id]) === p ? "var(--gold)" : "var(--graphite)",
                        color: Number(puntos[id]) === p ? "var(--ink)" : "var(--champagne)",
                        borderColor: Number(puntos[id]) === p ? "var(--gold-rich)" : "var(--rule)",
                        opacity: (!abierta || votado) ? 0.5 : 1
                      }}
                      disabled={!abierta || votado}
                      onClick={() => {
                        console.log(`Clic en ${id}: ${p}`);
                        setPuntos((prev) => ({ ...prev, [id]: Number(p) }));
                      }}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between border-t pt-4 mb-4" style={{ borderColor: "var(--rule)" }}>
              <span className="text-sm sb-muted font-semibold">Total del voto</span>
              <span className="text-2xl font-bold sb-gold">{totalSel} / 9</span>
            </div>

            {errorMsg && (
              <p className="text-xs text-[var(--vermilion)] text-center mb-3">{errorMsg}</p>
            )}

            {!abierta && (
              <p className="text-xs text-[var(--vermilion)] text-center mb-3 font-semibold">
                Debes esperar a que el organizador habilite la votación.
              </p>
            )}

            {votado ? (
              <div className="sb-inset flex items-center justify-between p-4 rounded-md" style={{ borderColor: "var(--patina)", background: "var(--patina)" + "10" }}>
                <span className="text-sm font-bold sb-patina flex items-center gap-2">
                  Voto enviado <Check size={16} />
                </span>
                <button className="sb-link" onClick={() => setEditando(true)}>Editar voto</button>
              </div>
            ) : (
              <button
                className="sb-btn sb-btn-primary w-full text-lg h-14"
                disabled={!abierta || !completa || enviarMutation.isPending}
                onClick={() => enviarMutation.mutate()}
              >
                {enviarMutation.isPending ? "Guardando..." : "Enviar voto"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}