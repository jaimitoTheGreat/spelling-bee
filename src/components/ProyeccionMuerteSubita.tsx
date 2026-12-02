import type { EstadoConcurso } from "../types";
import { reproducirPalabra } from "../utils/audio";
import { Volume2 } from "lucide-react";
import styles from "../styles/muerteSubita.module.css"; // <-- Importamos el módulo

export function ProyeccionMuerteSubita({ estado, votosRecibidos, totalJueces }: { 
  estado: EstadoConcurso & { participante: any, palabra: any }; 
  votosRecibidos: number; 
  totalJueces: number; 
}) {
  return (
    <div className={styles.container}>
      <div className={styles.topBar} />

      <div className={styles.layout}>
        {/* HEADER */}
        <header className={styles.header}>
          <div className={styles.headerTitles}>
            <p className={styles.title}>SPELLING BEE</p>
            <p className={styles.subtitle}>CENTRO DE LENGUAS&ensp;/&ensp;2026</p>
          </div>
          <div className={styles.roundBadge}>
            MUERTE SÚBITA&ensp;/&ensp;RONDA {String(estado.ronda_actual).padStart(2, "0")}
          </div>
        </header>

        {/* CONTENIDO CENTRAL */}
        <section className={styles.main}>
          <div className={styles.infoRow}>
            <div style={{ width: "4rem" }} /> {/* Espaciador */}
            <p className={styles.infoText}>
              EN TURNO: {estado.participante?.nombre.toUpperCase()}
            </p>
            <p className={styles.infoTextGrey}>
              JUECES: {votosRecibidos} / {totalJueces}
            </p>
          </div>

          {/* La Palabra */}
          <h1 className={styles.word}>
            {estado.palabra?.palabra.toUpperCase().split("").map((ch: string, i: number) => (
              <span key={i} className={i % 2 === 1 ? styles.wordLetterAlt : ""}>
                {ch}
              </span>
            ))}
          </h1>

          {/* Botón de Repetir Audio */}
          <button 
            onClick={() => reproducirPalabra(estado.palabra?.palabra, estado.palabra?.audio_url)}
            className={styles.audioBtn}
          >
            <Volume2 size={20} /> REPETIR AUDIO
          </button>

          <div className={styles.accentLine} />

          {/* Estado de la votación */}
          <div className={styles.statusContainer}>
            {estado.votacion_abierta ? (
              <p className={styles.statusWaiting}>
                ESPERANDO VOTOS DEL JURADO...
              </p>
            ) : (
              <p className={styles.statusSpelling}>
                PARTICIPANTE DELETREANDO...
              </p>
            )}
          </div>
        </section>

        {/* FOOTER */}
        <footer className={styles.footer}>
          <p className={styles.footerTitle}>SPELLING BEE · CENTRO DE LENGUAS</p>
          <div className={styles.footerRound}>
            <span>RONDA {String(estado.ronda_actual).padStart(2, "0")}</span>
            <span style={{ margin: "0 2rem" }}>{String(estado.ronda_actual).padStart(2, "0")} / 03</span>
          </div>
        </footer>
      </div>
    </div>
  );
}