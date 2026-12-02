import { useQuery } from "@tanstack/react-query";
import { evaluacionApi } from "../../api/evaluacion";
import { reproducirPalabra } from "../../utils/audio";
import { useState, useEffect, useRef } from "react";
import { VolumeX, Mic, Volume2, Trophy, XCircle } from "lucide-react";
import { LogoNova } from "../../components/LogoNova";
import { supabase } from "../../lib/supabase";
import { ProyeccionMuerteSubita } from "../../components/ProyeccionMuerteSubita";
import { juecesApi } from "../../api/jueces";
import { useTorneo } from "../../context/ToneoContext";

export function ProyeccionPage() {
  const { torneoActual } = useTorneo(); // <-- Obtener Torneo
  
  const { data: estado } = useQuery({
    queryKey: ["estado-concurso-juez", torneoActual?.id],
    queryFn: () => evaluacionApi.obtenerEstado(torneoActual!.id),
    enabled: !!torneoActual,
    refetchInterval: 1000,
  });

  const { data: votosTurno } = useQuery({
    queryKey: ["votos-turno", estado?.palabra_actual_id],
    queryFn: () => evaluacionApi.obtenerVotosTurno(estado!.palabra_actual_id!),
    enabled: !!estado?.palabra_actual_id,
    refetchInterval: 1000, 
  });

  const { data: jueces } = useQuery({
    queryKey: ["jueces-activos", torneoActual?.id],
    queryFn: () => juecesApi.listar(torneoActual!.id),
    enabled: !!torneoActual,
  });

  const votosRecibidos = votosTurno?.length || 0;
  const totalJueces = jueces?.filter(j => j.estado === 'activo').length || 0;

  const [countdown, setCountdown] = useState<number | null>(null);
  const [audioDesbloqueado, setAudioDesbloqueado] = useState(false);
  const ultimoTurnoId = useRef<string | null>(null);

  const desbloquearAudio = () => {
    if (!audioDesbloqueado) {
      const utter = new SpeechSynthesisUtterance("");
      window.speechSynthesis.speak(utter); 
      setAudioDesbloqueado(true);
    }
  };

  useEffect(() => {
    if (estado?.participante_actual_id && !estado.votacion_abierta) {
      if (ultimoTurnoId.current !== estado.updated_at) {
        setCountdown(5);
        ultimoTurnoId.current = estado.updated_at;
      }
    } else {
      setCountdown(null);
    }
  }, [estado?.participante_actual_id, estado?.votacion_abierta, estado?.updated_at]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    } else if (countdown === 0) {
      if (estado?.palabra) {
        reproducirPalabra(estado.palabra.palabra, estado.palabra.audio_url);
      }
    }
  }, [countdown, estado?.palabra]);

  if (estado?.mostrando_resultados) {
    const nombreActual = estado.secuencia_resultados[estado.indice_secuencia];
    const esRondaFinal = estado.ronda_actual === 3;
    const esGanador = esRondaFinal; 

    const avanzarSecuencia = async () => {
      if (estado.indice_secuencia < estado.secuencia_resultados.length - 1) {
        // CORREGIDO: .eq("torneo_id", ...)
        await supabase.from("estado_concurso").update({ indice_secuencia: estado.indice_secuencia + 1 }).eq("torneo_id", torneoActual!.id);
      } else {
        await supabase.from("estado_concurso").update({ mostrando_resultados: false }).eq("torneo_id", torneoActual!.id);
      }
    };

    const retrocederSecuencia = async () => {
      if (estado.indice_secuencia > 0) {
        await supabase.from("estado_concurso").update({ indice_secuencia: estado.indice_secuencia - 1 }).eq("torneo_id", torneoActual!.id);
      }
    };

    return (
      <div className="flex h-screen flex-col bg-[var(--lacquer)] p-8 items-center justify-center text-center animate-fade-in">
        <div className="absolute top-8 left-8"><LogoNova size="md" /></div>
        
        <h1 className="sb-display text-4xl md:text-6xl text-[var(--champagne)] mb-16 animate-slide-down">
          {esRondaFinal ? "Top 3 Ganadores" : `Resultados Ronda ${estado.ronda_actual}`}
        </h1>

        <div className="mb-12 animate-scale-in">
          {esGanador ? <Trophy size={120} className="text-[var(--gold)] mx-auto mb-6" /> : <XCircle size={120} className="text-[var(--vermilion)] mx-auto mb-6" />}
          <p className="text-3xl md:text-5xl text-[var(--muted)] font-semibold mb-4">{esGanador ? "¡Clasificado!" : "Eliminado"}</p>
          <h2 className="sb-display text-7xl md:text-9xl sb-champagne">{nombreActual}</h2>
        </div>

        <div className="flex gap-4 mt-auto">
          <button onClick={retrocederSecuencia} disabled={estado.indice_secuencia === 0} className="sb-btn sb-btn-secondary text-xl px-8 py-4">Anterior</button>
          <button onClick={avanzarSecuencia} className="sb-btn sb-btn-primary text-xl px-12 py-4">{estado.indice_secuencia < estado.secuencia_resultados.length - 1 ? "Siguiente →" : "Finalizar"}</button>
        </div>
      </div>
    );
  }

  if (estado?.tipo_ronda === 'muerte_subita' && estado?.participante_actual_id) {
    return <ProyeccionMuerteSubita estado={estado as any} votosRecibidos={votosRecibidos} totalJueces={totalJueces} />;
  }

  if (!estado?.participante_actual_id) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-[var(--lacquer)] p-8 relative animate-fade-in" onClick={desbloquearAudio}>
        <div className="absolute top-8 left-8"><LogoNova size="lg" /></div>
        <h1 className="sb-display text-5xl md:text-7xl sb-champagne animate-pulse text-center">Preparando siguiente turno...</h1>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[var(--lacquer)] p-8 animate-fade-in" onClick={desbloquearAudio}>
      <div className="flex justify-between items-start">
        <LogoNova size="xl" vertical={false}/>
        <div className="sb-chip sb-chip-patina text-sm md:text-base">Ronda {estado.ronda_actual}</div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="flex h-24 w-24 md:h-32 md:w-32 items-center justify-center rounded-md text-3xl md:text-5xl font-black mb-6 md:mb-8 animate-scale-in" style={{ background: "var(--gold)", color: "var(--ink)" }}>
          {estado.participante?.nombre.substring(0, 2).toUpperCase()}
        </div>
        
        <h2 className="sb-display text-5xl md:text-7xl lg:text-8xl xl:text-9xl sb-champagne mb-4 leading-tight animate-slide-up">
          {estado.participante?.nombre}
        </h2>
        
        <p className="text-lg md:text-2xl lg:text-3xl sb-muted mb-8 md:mb-12 animate-slide-up delay-100">
          {estado.participante?.institucion} · Nivel {estado.participante?.nivel_mcer}
        </p>

        {!estado.votacion_abierta ? (
          <div className="space-y-8 w-full max-w-4xl animate-slide-up delay-200">
            {countdown !== null && countdown > 0 ? (
              <div className="space-y-6 animate-pulse flex flex-col items-center">
                <VolumeX size={80} className="text-[var(--vermilion)] md:w-32 md:h-32" />
                <p className="text-5xl md:text-7xl lg:text-9xl text-[var(--vermilion)] font-black tracking-tighter">GUARDEN SILENCIO</p>
                <p className="text-3xl md:text-5xl text-[var(--champagne)] font-semibold">Comenzando en {countdown}...</p>
              </div>
            ) : (
              <div className="space-y-6 flex flex-col items-center">
                <Mic size={64} className="text-[var(--patina)] md:w-24 md:h-24 animate-pulse" />
                <p className="text-4xl md:text-6xl lg:text-7xl text-[var(--patina)] font-bold animate-pulse">Escuchando...</p>
                <button onClick={() => reproducirPalabra(estado.palabra!.palabra, estado.palabra!.audio_url)} className="sb-btn sb-btn-secondary text-xl px-8 py-4 flex items-center gap-2 mt-4">
                  <Volume2 size={24} /> Repetir Audio
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6 animate-slide-up delay-200">
            <p className="text-4xl md:text-6xl lg:text-7xl text-[var(--patina)] font-semibold animate-pulse">El jurado está deliberando...</p>
          </div>
        )}
      </div>
    </div>
  );
}