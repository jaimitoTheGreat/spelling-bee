import { useQuery } from "@tanstack/react-query";
import { evaluacionApi } from "../../api/evaluacion";
import { reproducirPalabra } from "../../utils/audio";
import { useState, useEffect, useRef, useCallback } from "react";
import { Mic, Volume2, XCircle, Medal } from "lucide-react";
import { LogoNova } from "../../components/LogoNova";
import { supabase } from "../../lib/supabase";
import { ProyeccionMuerteSubita } from "../../components/ProyeccionMuerteSubita.tsx";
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

  const [audioDesbloqueado, setAudioDesbloqueado] = useState(false);
  const [actualizandoSecuencia, setActualizandoSecuencia] = useState(false);
  const [palabraReveladaClave, setPalabraReveladaClave] = useState<string | null>(null);
  const [audioRepeticionEnCurso, setAudioRepeticionEnCurso] = useState(false);
  const turnoEnCurso = !!estado?.participante_actual_id && !estado.votacion_abierta;
  const ultimoAudioTurno = useRef<string | null>(null);
  const generacionAudio = useRef(0);
  const claveTurno = estado?.participante_actual_id && estado.palabra_actual_id
    ? `${estado.ronda_actual}:${estado.participante_actual_id}:${estado.palabra_actual_id}`
    : null;
  const claveAudioTurno = claveTurno && estado?.updated_at
    ? `${claveTurno}:${estado.updated_at}`
    : null;
  const palabraRevelada = !!claveTurno && palabraReveladaClave === claveTurno;
  const mostrarPalabra = !!estado?.votacion_abierta && !audioRepeticionEnCurso;

  const desbloquearAudio = () => {
    if (!audioDesbloqueado) {
      const utter = new SpeechSynthesisUtterance("");
      window.speechSynthesis.speak(utter); 
      setAudioDesbloqueado(true);
    }
  };

  const reproducirYRevelar = useCallback((texto: string, audioUrl: string | null, clave: string) => {
    const generacionActual = ++generacionAudio.current;
    void reproducirPalabra(texto, audioUrl)
      .then(() => {
        if (generacionAudio.current === generacionActual) {
          setPalabraReveladaClave(clave);
          setAudioRepeticionEnCurso(false);
        }
      });
  }, []);

  const repetirAudio = (texto: string, audioUrl: string | null, clave: string) => {
    setPalabraReveladaClave(null);
    setAudioRepeticionEnCurso(true);
    reproducirYRevelar(texto, audioUrl, clave);
  };

  useEffect(() => {
    if (!turnoEnCurso || !claveAudioTurno || !estado?.palabra || ultimoAudioTurno.current === claveAudioTurno) return;
    ultimoAudioTurno.current = claveAudioTurno;
    if (claveTurno) {
      reproducirYRevelar(estado.palabra.palabra, estado.palabra.audio_url, claveTurno);
    }
  }, [claveAudioTurno, claveTurno, estado?.palabra, reproducirYRevelar, turnoEnCurso]);

  if (estado?.mostrando_resultados) {
    const nombreActual = estado.secuencia_resultados[estado.indice_secuencia];
    const cantidadEliminados = estado.cantidad_eliminados
      ?? (estado.ronda_actual < 3 ? estado.secuencia_resultados.length : 0);
    const esEliminacion = estado.indice_secuencia < cantidadEliminados;
    const cantidadTop3 = estado.secuencia_resultados.length - cantidadEliminados;
    const lugarTop3 = cantidadTop3 - (estado.indice_secuencia - cantidadEliminados);
    const tituloTop3 = lugarTop3 === 1 ? "¡Campeón!" : lugarTop3 === 2 ? "Segundo lugar" : "Tercer lugar";

    const avanzarSecuencia = async () => {
      if (!torneoActual || actualizandoSecuencia) return;
      setActualizandoSecuencia(true);
      try {
        const actualizacion = estado.indice_secuencia < estado.secuencia_resultados.length - 1
          ? { indice_secuencia: estado.indice_secuencia + 1 }
          : { mostrando_resultados: false };
        const { error } = await supabase.from("estado_concurso")
          .update(actualizacion)
          .eq("torneo_id", torneoActual.id);
        if (error) throw new Error(error.message);
      } catch (error) {
        alert(error instanceof Error ? error.message : "No se pudo avanzar la proyección.");
      } finally {
        setActualizandoSecuencia(false);
      }
    };

    const retrocederSecuencia = async () => {
      if (!torneoActual || actualizandoSecuencia || estado.indice_secuencia === 0) return;
      setActualizandoSecuencia(true);
      try {
        const { error } = await supabase.from("estado_concurso")
          .update({ indice_secuencia: estado.indice_secuencia - 1 })
          .eq("torneo_id", torneoActual.id);
        if (error) throw new Error(error.message);
      } catch (error) {
        alert(error instanceof Error ? error.message : "No se pudo retroceder la proyección.");
      } finally {
        setActualizandoSecuencia(false);
      }
    };

    return (
      <div className="min-h-screen min-h-dvh bg-[var(--lacquer)] px-4 py-5 md:p-8 text-center animate-fade-in flex flex-col">
        <header className="w-full max-w-7xl mx-auto flex justify-start">
          <LogoNova size="md" />
        </header>

        <main className="flex-1 w-full flex flex-col items-center justify-center py-8">
          <h1 className="sb-display text-3xl sm:text-4xl md:text-6xl text-[var(--champagne)] mb-8 md:mb-14 animate-slide-down">
            {estado.ronda_actual === 3 && !esEliminacion ? "Top 3 Ganadores" : `Resultados Ronda ${estado.ronda_actual}`}
          </h1>

          {nombreActual ? (
            <div className="animate-scale-in">
              {!esEliminacion ? (
                <Medal size={88} className="text-[var(--gold)] mx-auto mb-5 md:w-28 md:h-28" />
              ) : (
                <XCircle size={88} className="text-[var(--vermilion)] mx-auto mb-5 md:w-28 md:h-28" />
              )}
              <p className="text-xl sm:text-3xl md:text-5xl text-[var(--muted)] font-semibold mb-4">
                {esEliminacion ? "Eliminado" : tituloTop3}
              </p>
              <h2 className="sb-display text-5xl sm:text-7xl md:text-9xl sb-champagne break-words">
                {nombreActual}
              </h2>
              {!esEliminacion && estado.ronda_actual === 3 && (
                <p className="sb-mono text-[var(--gold)] mt-4">
                  Posición {lugarTop3} de {cantidadTop3}
                </p>
              )}
            </div>
          ) : (
            <p className="sb-display text-2xl md:text-4xl text-[var(--muted)]">
              No hay resultados para proyectar.
            </p>
          )}
        </main>

        <nav className="w-full flex justify-center gap-3 sm:gap-4">
          <button
            onClick={retrocederSecuencia}
            disabled={estado.indice_secuencia === 0 || actualizandoSecuencia}
            className="sb-btn sb-btn-secondary text-base sm:text-xl px-5 sm:px-8 py-3 sm:py-4 disabled:opacity-40"
          >
            Anterior
          </button>
          <button
            onClick={avanzarSecuencia}
            disabled={actualizandoSecuencia}
            className="sb-btn sb-btn-primary text-base sm:text-xl px-6 sm:px-12 py-3 sm:py-4 disabled:opacity-50"
          >
            {estado.indice_secuencia < estado.secuencia_resultados.length - 1 ? "Siguiente →" : "Finalizar"}
          </button>
        </nav>
      </div>
    );
  }

  if (estado?.tipo_ronda === 'muerte_subita') {
    return (
      <ProyeccionMuerteSubita
        estado={estado}
        votosRecibidos={votosRecibidos}
        totalJueces={totalJueces}
        palabraRevelada={mostrarPalabra}
        onInteract={desbloquearAudio}
        onRepeatAudio={() => {
          if (estado.palabra && claveTurno) {
            repetirAudio(estado.palabra.palabra, estado.palabra.audio_url, claveTurno);
          }
        }}
      />
    );
  }

  if (!estado?.participante_actual_id) {
    return (
      <div className="min-h-screen min-h-dvh flex flex-col items-center justify-center bg-[var(--lacquer)] p-5 md:p-8 relative animate-fade-in" onClick={desbloquearAudio}>
        <div className="absolute top-5 left-5 md:top-8 md:left-8">
          <span className="md:hidden"><LogoNova size="sm" /></span>
          <span className="hidden md:block"><LogoNova size="lg" /></span>
        </div>
        <h1 className="sb-display text-3xl sm:text-5xl md:text-7xl sb-champagne animate-pulse text-center">Preparando siguiente turno...</h1>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-h-dvh flex flex-col bg-[var(--lacquer)] p-4 sm:p-6 md:p-8 animate-fade-in" onClick={desbloquearAudio}>
      <div className="flex justify-between items-start gap-3">
        <span className="md:hidden"><LogoNova size="sm" /></span>
        <span className="hidden md:block"><LogoNova size="xl" vertical={false} /></span>
        <div className="sb-chip sb-chip-patina text-sm md:text-base">Ronda {estado.ronda_actual}</div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="flex h-24 w-24 md:h-32 md:w-32 items-center justify-center rounded-md text-3xl md:text-5xl font-black mb-6 md:mb-8 animate-scale-in" style={{ background: "var(--gold)", color: "var(--ink)" }}>
          {estado.participante?.nombre.substring(0, 2).toUpperCase()}
        </div>
        
        <h2 className="sb-display text-4xl sm:text-5xl md:text-7xl lg:text-8xl xl:text-9xl sb-champagne mb-4 leading-tight break-words px-2 animate-slide-up">
          {estado.participante?.nombre ?? "Participante"}
        </h2>
        
        <p className="text-lg md:text-2xl lg:text-3xl sb-muted mb-8 md:mb-12 animate-slide-up delay-100">
          {estado.participante?.institucion}
        </p>

        {!mostrarPalabra && (!estado.votacion_abierta || audioRepeticionEnCurso) ? (
          <div className="space-y-8 w-full max-w-4xl animate-slide-up delay-200">
            <div className="space-y-6 flex flex-col items-center">
              <Mic size={64} className="text-[var(--patina)] md:w-24 md:h-24 animate-pulse" />
              <p className="text-4xl md:text-6xl lg:text-7xl text-[var(--patina)] font-bold animate-pulse">
                {audioRepeticionEnCurso || !palabraRevelada ? "Pronunciando..." : "El participante está deletreando..."}
              </p>
              <button
                disabled={!estado.palabra}
                onClick={() => {
                  if (estado.palabra && claveTurno) {
                    repetirAudio(estado.palabra.palabra, estado.palabra.audio_url, claveTurno);
                  }
                }}
                className="sb-btn sb-btn-secondary text-lg sm:text-xl px-6 sm:px-8 py-4 flex items-center gap-2 mt-4 disabled:opacity-50"
                aria-label="Repetir audio de la palabra"
              >
                <Volume2 size={24} /> Repetir Audio
              </button>
            </div>
          </div>
        ) : mostrarPalabra ? (
          <div className="w-full max-w-6xl animate-scale-in">
            <h1 className="sb-display text-6xl sm:text-8xl md:text-9xl lg:text-[12rem] font-black leading-none tracking-wide text-[var(--gold)] break-words">
              {estado.palabra?.palabra.toUpperCase()}
            </h1>
            <button
              disabled={!estado.palabra}
              onClick={() => {
                if (estado.palabra && claveTurno) {
                  repetirAudio(estado.palabra.palabra, estado.palabra.audio_url, claveTurno);
                }
              }}
              className="sb-btn sb-btn-secondary text-lg sm:text-xl px-6 sm:px-8 py-4 flex items-center gap-2 mx-auto mt-8 disabled:opacity-50"
              aria-label="Repetir audio de la palabra"
            >
              <Volume2 size={24} /> Repetir Audio
            </button>
          </div>
        ) : (
          <div className="space-y-6 animate-slide-up delay-200">
            <p className="text-4xl md:text-6xl lg:text-7xl text-[var(--patina)] font-semibold animate-pulse">
              {estado.votacion_abierta && !audioRepeticionEnCurso
                ? "El jurado está deliberando..."
                : palabraRevelada
                  ? "El participante está deletreando..."
                  : "Pronunciando..."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}