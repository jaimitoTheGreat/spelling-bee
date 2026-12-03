import { useState } from "react";
import { ChevronDown, GraduationCap, Volume2, FileText, Settings } from "lucide-react";

export function AyudaPage() {
  const [abierto, setAbierto] = useState<number | null>(0);

  const preguntas = [
    {
      icono: <Settings size={20} />,
      titulo: "¿Cómo iniciar una ronda de Muerte Súbita?",
      respuesta: "El sistema activa automáticamente la Muerte Súbita cuando detecta un empate en el límite de clasificación al finalizar una ronda. El organizador verá el panel rojo de desempate y deberá hacer que los alumnos empatados deletreen hasta que solo quede el cupo necesario."
    },
    {
      icono: <GraduationCap size={20} />,
      titulo: "¿Qué hago si un juez no puede votar?",
      respuesta: "Si la pantalla del juez muestra 'Votación bloqueada', significa que el organizador aún no ha presionado 'Finalizar Voto' en el Dashboard. Pídele al organizador que cierre la participación oral para desbloquear tu pantalla."
    },
    {
      icono: <Volume2 size={20} />,
      titulo: "El audio no se escucha en la proyección",
      respuesta: "Los navegadores modernos bloquean el audio automático por seguridad. Haz un clic en cualquier parte de la pantalla de proyección para habilitarlo. Si usas Linux, asegúrate de tener instalado 'speech-dispatcher'."
    },
    {
      icono: <FileText size={20} />,
      titulo: "¿Cómo importar un banco de palabras desde Excel?",
      respuesta: "Ve a la sección 'Vocabulario', haz clic en 'Importar Archivo' y sube tu Excel (.xlsx) o CSV. Asegúrate de que las columnas se llamen estrictamente: palabra, ipa y nivel_mcer (Fácil, Media o Difícil)."
    },
    {
      icono: <GraduationCap size={20} />,
      titulo: "¿Cómo importar jueces o participantes?",
      respuesta: "En Gestión de Jueces usa un archivo con la columna nombre. En Participantes usa nombre, institucion y nivel_academico. Se admiten CSV, Excel, Word y JSON. El sistema valida todo el archivo y rechaza el lote completo si hay datos inválidos o se supera el límite."
    },
    {
      icono: <Settings size={20} />,
      titulo: "¿Cómo cambiar el modo de operación?",
      respuesta: "En el Dashboard puedes cambiar entre Manual, Semiautomático y Automático. Manual permite elegir participante y palabra; Semiautomático elige la palabra; Automático selecciona ambos. Evita cambiar de modo a mitad de una ronda."
    }
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      <div className="animate-slide-down">
        <h1 className="sb-display text-3xl sb-champagne">Ayuda y Soporte Técnico</h1>
        <p className="sb-mono sb-faint mt-1">Manual de usuario y resolución de problemas</p>
      </div>

      <div className="space-y-4 animate-slide-up delay-100 opacity-0">
        {preguntas.map((q, index) => {
          const isOpen = abierto === index;
          return (
            <div 
              key={index} 
              className={`sb-panel overflow-hidden transition-all duration-300 ${isOpen ? 'border-[var(--gold)] shadow-md' : ''}`}
            >
              <button 
                onClick={() => setAbierto(isOpen ? null : index)}
                className="w-full flex items-center justify-between p-5 text-left focus:outline-none group"
              >
                <div className="flex items-center gap-3">
                  <span className={`transition-colors duration-300 ${isOpen ? 'text-[var(--gold)]' : 'text-[var(--faint)] group-hover:text-[var(--gold)]'}`}>
                    {q.icono}
                  </span>
                  <span className={`font-semibold transition-colors duration-300 ${isOpen ? 'text-[var(--gold)]' : 'text-[var(--champagne)]'}`}>
                    {q.titulo}
                  </span>
                </div>
                <ChevronDown 
                  size={20} 
                  className={`transition-transform duration-300 ${isOpen ? 'rotate-180 text-[var(--gold)]' : 'text-[var(--muted)]'}`} 
                />
              </button>
              
              {/* Contenedor animado usando Grid */}
              <div 
                className={`grid transition-all duration-300 ease-in-out ${
                  isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <p className="p-5 pt-0 text-sm text-[var(--muted)] leading-relaxed border-t border-[var(--rule)] mt-2">
                    {q.respuesta}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}