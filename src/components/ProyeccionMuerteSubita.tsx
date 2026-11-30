import { useEffect, useState } from "react";
import type { EstadoConcurso } from "../types";
import { LogoNova } from "./LogoNova";
export function ProyeccionMuerteSubita({ estado, votosRecibidos, totalJueces }: { 
  estado: EstadoConcurso & { participante: any, palabra: any }; 
  votosRecibidos: number; 
  totalJueces: number; 
}) {
  const [left, setLeft] = useState(30);

  // Temporizador visual
  useEffect(() => {
    if (estado.votacion_abierta) return;
    setLeft(30);
    const id = setInterval(() => setLeft(v => v > 0 ? v - 1 : 0), 1000);
    return () => clearInterval(id);
  }, [estado.participante_actual_id, estado.votacion_abierta]);

  const pct = left / 30;
  const c = 2 * Math.PI * 26;
  const timerColor = pct <= 0.25 ? "#f12c40" : "#e6c477";

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden"
      style={{
        background: "#050608",
        color: "#f7f5f2",
        fontFamily: "'Inter', sans-serif",
        padding: "4vh 4vw 3vh",
      }}
    >
      {/* Inyectamos la fuente Barlow Condensed solo para esta vista */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;900&family=Inter:wght@500;600&display=swap');
        @keyframes dissolve-in { from { opacity: 0; } to { opacity: 1; } }
      `}</style>

      {/* Barra superior de acento */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0, height: 8,
        background: "linear-gradient(90deg, #f12c40 0 13%, #e6c477 13%)",
      }} />

      {/* HEADER */}
      <header className="flex items-start justify-between gap-6 w-full max-w-[1440px] mx-auto mt-2">
        <div className="flex items-center gap-4">
          <LogoNova size="md" />
          <p style={{ color: "#b9b9c2", fontWeight: 600, fontSize: "0.75rem", letterSpacing: "0.136em", marginLeft: "1rem" }}>
            NOVA UNIVERSITAS / 2026
          </p>
        </div>
        <div style={{
            background: "rgba(241,44,64,0.08)", color: "#e6c477", fontWeight: 600, fontSize: "clamp(0.65rem, 1.15vw, 1.15rem)",
            letterSpacing: "0.061em", padding: "0.9rem 1.25rem", minWidth: "min(24vw, 380px)", borderLeft: "3px solid #f12c40",
          }}>
          MUERTE SÚBITA&ensp;/&ensp;RONDA {String(estado.ronda_actual).padStart(2, "0")}
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="flex flex-col items-center justify-center text-center flex-1 w-full max-w-[1440px] mx-auto">
        <div className="flex w-full items-center justify-between" style={{ maxWidth: 1100 }}>
          
          {/* Temporizador */}
          <div className="relative h-16 w-16 shrink-0">
            <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90">
              <circle cx="30" cy="30" r="26" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
              <circle cx="30" cy="30" r="26" fill="none" stroke={timerColor} strokeWidth="3" strokeLinecap="butt"
                strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset 1s linear, stroke 0.4s" }} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center" style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: "1.25rem", color: timerColor }}>
              {left}
            </span>
          </div>

          <p style={{ color: "#e6c477", fontWeight: 600, fontSize: "clamp(0.8rem, 1.4vw, 1.2rem)", letterSpacing: "0.214em" }}>
            EN TURNO: {estado.participante?.nombre.toUpperCase()}
          </p>
          
          <p style={{ color: "#b9b9c2", fontWeight: 600, fontSize: "clamp(0.8rem, 1.4vw, 1.2rem)", letterSpacing: "0.13em" }}>
            JUECES: {votosRecibidos} / {totalJueces}
          </p>
        </div>

        {/* La Palabra */}
        <h1 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: "clamp(4rem, 12vw, 13rem)", lineHeight: 1.1, marginTop: "4vh", letterSpacing: "0.02em" }}>
          {estado.palabra?.palabra.toUpperCase().split("").map((ch: string, i: number) => (
            <span key={i} style={{ color: i % 2 === 1 ? "#f12c40" : undefined, opacity: i % 2 === 1 ? 0.4 : 1 }}>
              {ch}
            </span>
          ))}
        </h1>
        
        <p style={{ marginTop: "2vh", color: "#c6c4cc", fontWeight: 500, fontSize: "clamp(1rem, 1.8vw, 1.5rem)", letterSpacing: "0.115em" }}>
          {estado.palabra?.ipa}
        </p>
        
        <div style={{ width: "clamp(3.5rem, 6vw, 7rem)", height: 5, margin: "1.2vh auto 0", background: "#e6c477" }} />

        {/* Estado de la votación */}
        <div className="mt-10">
           {estado.votacion_abierta ? (
             <p className="text-2xl md:text-3xl font-bold animate-pulse" style={{ color: "#e6c477", letterSpacing: "0.18em" }}>
               ESPERANDO VOTOS DEL JURADO...
             </p>
           ) : (
             <p className="text-2xl md:text-3xl font-bold" style={{ color: "#f12c40", letterSpacing: "0.18em" }}>
               PARTICIPANTE DELETREANDO...
             </p>
           )}
        </div>
      </main>

      {/* FOOTER */}
      <footer className="flex flex-wrap items-start justify-between gap-4 pt-5 w-full max-w-[1440px] mx-auto" style={{ borderTop: "1px solid rgba(255,255,255,0.18)" }}>
        <p style={{ color: "#e6c477", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: "clamp(0.75rem, 1.2vw, 1.1rem)", letterSpacing: "0.083em" }}>
          SPELLING BEE · CENTRO DE LENGUAS
        </p>
        <div className="flex items-center gap-8" style={{ color: "#b9b9c2", fontWeight: 500, fontSize: "clamp(0.62rem, 1vw, 0.9rem)" }}>
          <span style={{ color: "#c6c4cc", letterSpacing: "0.09em" }}>RONDA {String(estado.ronda_actual).padStart(2, "0")} / 03</span>
        </div>
      </footer>
    </div>
  );
}