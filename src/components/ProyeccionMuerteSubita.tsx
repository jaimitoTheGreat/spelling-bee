import type { EstadoConcurso, Participante, Palabra } from "../types";
import { reproducirPalabra } from "../utils/audio";
import { Volume2 } from "lucide-react";
import { LogoNova } from "./LogoNova";
import styles from "../styles/muerteSubita.module.css";

interface ProyeccionMuerteSubitaProps {
  estado: EstadoConcurso & { participante: Participante | null; palabra: Palabra | null };
  votosRecibidos: number;
  totalJueces: number;
  onInteract: () => void;
}

export function ProyeccionMuerteSubita({
  estado,
  votosRecibidos,
  totalJueces,
  onInteract,
}: ProyeccionMuerteSubitaProps) {
  const reproducirAudio = () => {
    onInteract();
    if (estado.palabra) {
      reproducirPalabra(estado.palabra.palabra, estado.palabra.audio_url);
    }
  };

  return (
    <div className={styles.container} onClick={onInteract}>
      <div className={styles.topBar} />

      <div className={styles.layout}>
        <header className={styles.header}>
          <LogoNova size="sm" lightText />
          <div className={styles.roundInfo}>
            <span className={styles.roundBadge}>MUERTE SÚBITA</span>
            <span className={styles.roundLabel}>
              RONDA {String(estado.ronda_actual).padStart(2, "0")} / 03
            </span>
          </div>
        </header>

        <main className={styles.main}>
          <div className={styles.infoRow}>
            <p className={styles.infoText}>
              EN TURNO: {estado.participante?.nombre.toUpperCase() ?? "PENDIENTE"}
            </p>
            {totalJueces > 0 ? (
              <p className={styles.infoTextGrey}>
                JUECES: {votosRecibidos} / {totalJueces}
              </p>
            ) : (
              <p className={styles.noJudges} role="alert">SIN JUECES ACTIVOS</p>
            )}
          </div>

          <p className={styles.levelLabel}>
            NIVEL ACTIVO: {estado.palabra?.nivel_mcer ?? "PENDIENTE"}
          </p>

          <h1 className={styles.word} aria-label={`Palabra: ${estado.palabra?.palabra ?? "pendiente"}`}>
            {estado.palabra?.palabra.toUpperCase().split("").map((character, index) => (
              <span key={`${character}-${index}`} className={index % 2 === 1 ? styles.wordLetterAlt : undefined}>
                {character}
              </span>
            )) ?? "Palabra pendiente"}
          </h1>

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              reproducirAudio();
            }}
            className={styles.audioBtn}
            disabled={!estado.palabra}
            aria-label="Repetir pronunciación de la palabra"
          >
            <Volume2 size={20} aria-hidden="true" /> REPETIR AUDIO
          </button>

          <div className={styles.accentLine} />

          <div className={styles.statusContainer} aria-live="polite">
            {!estado.participante_actual_id ? (
              <p className={styles.statusWaiting}>PREPARANDO SIGUIENTE TURNO...</p>
            ) : estado.votacion_abierta ? (
              <p className={styles.statusWaiting}>ESPERANDO VOTOS DEL JURADO...</p>
            ) : (
              <p className={styles.statusSpelling}>PARTICIPANTE DELETREANDO...</p>
            )}
          </div>
        </main>

        <footer className={styles.footer}>
          <p className={styles.footerTitle}>SPELLING BEE · CENTRO DE LENGUAS</p>
          <p className={styles.footerRound}>
            RONDA {String(estado.ronda_actual).padStart(2, "0")} / 03
          </p>
        </footer>
      </div>
    </div>
  );
}
