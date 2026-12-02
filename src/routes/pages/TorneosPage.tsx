import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import { useTorneo, type Torneo } from "../../context/ToneoContext";
import { useNavigate } from "react-router";
import { Trophy, Plus, Calendar, ChevronRight, Settings, LogOut } from "lucide-react";
import { LogoNova } from "../../components/LogoNova";
import { useAuth } from "../../auth/AuthContext";

export function TorneosPage() {
  const { logout } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { torneoActual, setTorneoActual } = useTorneo();
  
  const [creando, setCreando] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoAnio, setNuevoAnio] = useState(new Date().getFullYear());
  const [modoAutomatizacion, setModoAutomatizacion] = useState<"automatico" | "semiautomatico" | "manual">("semiautomatico");
  const [reusarVocabulario, setReusarVocabulario] = useState(false);

  const { data: torneos, isLoading } = useQuery({
    queryKey: ["torneos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("torneos").select("*").order("anio", { ascending: false });
      if (error) throw new Error(error.message);
      return data as Torneo[];
    },
  });

  const crearTorneoMutation = useMutation({
    mutationFn: async () => {
      const { data: nuevoTorneo, error } = await supabase.from("torneos").insert([{
        nombre: nuevoNombre,
        anio: nuevoAnio,
        modo_automatizacion: modoAutomatizacion,
      }]).select().single();
      
      if (error) throw new Error(error.message);

      await supabase.from("estado_concurso").insert([{
        torneo_id: nuevoTorneo.id,
        total_rondas: null,
        ronda_actual: 1
      }]);

      if (reusarVocabulario) {
        const { data: torneoAnterior } = await supabase.from("torneos").select("id").neq("id", nuevoTorneo.id).limit(1).single();
        if (torneoAnterior) {
          const { data: palabrasAnteriores } = await supabase.from("vocabulario").select("palabra, ipa, nivel_mcer").eq("torneo_id", torneoAnterior.id);
          if (palabrasAnteriores && palabrasAnteriores.length > 0) {
            const palabrasNuevas = palabrasAnteriores.map(p => ({ ...p, torneo_id: nuevoTorneo.id, usado: false }));
            await supabase.from("vocabulario").insert(palabrasNuevas);
          }
        }
      }
      return nuevoTorneo as Torneo;
    },
    onSuccess: (nuevoTorneo) => {
      queryClient.invalidateQueries({ queryKey: ["torneos"] });
      setTorneoActual(nuevoTorneo);
      navigate("/dashboard");
    },
  });

  const seleccionarTorneo = (torneo: Torneo) => {
    setTorneoActual(torneo);
    navigate("/dashboard");
  };

  return (
    <div className="min-h-screen bg-[var(--lacquer)] flex flex-col">
      
      {/* HEADER IDÉNTICO AL DASHBOARD */}
      <header className="flex items-center justify-between border-b border-[var(--rule)] bg-[var(--raised)] px-6 py-4 shadow-sm sticky top-0 z-50 animate-slide-down">
        <LogoNova size="md" />
        <div className="flex items-center gap-4">
          <span className="text-xs text-[var(--muted)] hidden sm:block">Organizador</span>
          <button onClick={logout} className="sb-btn sb-btn-secondary sb-btn-sm flex items-center gap-2">
            <LogOut size={16} /> Cerrar sesión
          </button>
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-8 flex flex-col gap-6">
        
        <div className="animate-slide-down">
          <h1 className="sb-display text-3xl md:text-4xl sb-champagne">Concursos Disponibles</h1>
          <p className="sb-mono sb-faint mt-1">Selecciona un concurso para administrar o crea uno nuevo</p>
        </div>

        <div className="bg-[var(--deep)] rounded-2xl border border-[var(--rule)] p-6 md:p-10 shadow-inner animate-fade-in delay-100 opacity-0">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            
            {/* TARJETA PARA CREAR NUEVO TORNEO */}
            <div className="animate-slide-up opacity-0" style={{ animationDelay: "150ms" }}>
              {!creando ? (
                <button 
                  onClick={() => setCreando(true)}
                  className="bg-[var(--raised)] border-2 border-dashed border-[var(--rule)] hover:border-[var(--gold)] p-8 flex flex-col items-center justify-center text-center h-full min-h-[24rem] w-full rounded-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-lg group"
                >
                  <div className="h-20 w-20 rounded-full bg-[var(--lacquer)] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300 border border-[var(--rule)]">
                    <Plus size={36} className="text-[var(--gold)]" />
                  </div>
                  <h3 className="text-2xl font-bold sb-champagne mb-2">Crear Nuevo Concurso</h3>
                  <p className="text-base text-[var(--muted)]">Inicia un concurso para un nuevo año</p>
                </button>
              ) : (
                <div className="bg-[var(--raised)] p-6 rounded-xl border-2 border-[var(--gold)] h-auto min-h-[26rem] flex flex-col justify-between animate-scale-in shadow-lg">
                  <div>
                    <h3 className="text-xl font-bold sb-champagne mb-4 flex items-center gap-2">
                      <Settings size={20} /> Configurar Concurso
                    </h3>
                    
                    <div className="space-y-3">
                      <input 
                        className="sb-input text-sm" 
                        placeholder="Nombre (Ej. Spelling Bee 2027)" 
                        value={nuevoNombre} onChange={e => setNuevoNombre(e.target.value)} 
                      />
                      
                      <input 
                        className="sb-input text-sm" 
                        type="number" 
                        placeholder="Año" 
                        value={nuevoAnio} onChange={e => setNuevoAnio(Number(e.target.value))} 
                      />

                      <select 
                        className="sb-input text-sm" 
                        value={modoAutomatizacion} 
                        onChange={e => setModoAutomatizacion(e.target.value as any)}
                      >
                        <option value="automatico">Automático (Sistema elige todo)</option>
                        <option value="semiautomatico">Semiautomático (Tú eliges alumno)</option>
                        <option value="manual">Manual (Tú eliges alumno y palabra)</option>
                      </select>
                    </div>

                    {/* CASILLA PARA REUTILIZAR VOCABULARIO (Ahora con fondo para que resalte) */}
                    <div className="mt-4 p-3 bg-[var(--deep)] rounded-lg border border-[var(--rule)]">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input 
                          type="checkbox" 
                          checked={reusarVocabulario} 
                          onChange={e => setReusarVocabulario(e.target.checked)}
                          className="w-5 h-5 mt-0.5 accent-[var(--gold)] cursor-pointer"
                        />
                        <div>
                          <p className="text-sm font-bold text-[var(--champagne)]">Reutilizar vocabulario</p>
                          <p className="text-xs text-[var(--muted)] mt-1">Copia las palabras del concurso más reciente.</p>
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="flex gap-2 mt-6">
                    <button onClick={() => setCreando(false)} className="sb-btn sb-btn-secondary flex-1">Cancelar</button>
                    <button 
                      onClick={() => crearTorneoMutation.mutate()} 
                      disabled={!nuevoNombre || crearTorneoMutation.isPending}
                      className="sb-btn sb-btn-primary flex-1 text-base"
                    >
                      {crearTorneoMutation.isPending ? "Creando..." : "Crear"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* LISTA DE TORNEOS EXISTENTES (¡Aquí se usan los iconos y variables que faltaban!) */}
            {isLoading ? (
              <>
                {[1, 2].map((i) => (
                  <div key={i} className="bg-[var(--raised)] p-6 rounded-xl border border-[var(--rule)] h-full min-h-[24rem] animate-pulse flex flex-col justify-between opacity-50">
                    <div className="h-10 w-10 bg-[var(--graphite)] rounded-full" />
                    <div className="space-y-4">
                      <div className="h-8 bg-[var(--graphite)] rounded w-3/4" />
                      <div className="h-6 bg-[var(--graphite)] rounded w-1/2" />
                    </div>
                    <div className="h-6 bg-[var(--graphite)] rounded w-1/3 self-end" />
                  </div>
                ))}
              </>
            ) : torneos?.length === 0 ? (
              <div className="col-span-full text-center py-12 animate-fade-in delay-300 opacity-0">
                <p className="text-lg text-[var(--muted)]">No hay concursos anteriores. Crea uno nuevo para empezar.</p>
              </div>
            ) : torneos?.map((t, index) => (
              <div
                key={t.id}
                className="animate-slide-up opacity-0"
                style={{ animationDelay: `${(index + 1) * 150}ms` }} 
              >
                <button
                  onClick={() => seleccionarTorneo(t)}
                  className={`bg-[var(--raised)] p-6 flex flex-col text-left h-full min-h-[24rem] w-full rounded-xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${
                    torneoActual?.id === t.id ? "border-[var(--patina)] shadow-[0_0_25px_rgba(45,140,130,0.15)]" : "border-[var(--rule)]"
                  }`}
                >
                  <div className="flex justify-between items-start w-full mb-4">
                    <div className="h-14 w-14 rounded-full bg-[var(--deep)] flex items-center justify-center border border-[var(--rule)]">
                      <Trophy size={28} className={torneoActual?.id === t.id ? "text-[var(--patina)]" : "text-[var(--gold)]"} />
                    </div>
                    {torneoActual?.id === t.id && (
                      <span className="sb-chip sb-chip-patina animate-pulse text-sm">Seleccionado</span>
                    )}
                  </div>
                  
                  <h3 className="text-2xl font-bold sb-champagne leading-tight mb-2">{t.nombre}</h3>
                  <p className="text-[var(--muted)] flex items-center gap-2 font-mono text-base">
                    <Calendar size={18} /> Año {t.anio}
                  </p>
                  
                  <p className="text-sm font-bold text-[var(--patina)] mt-2 capitalize">
                    Modo: {t.modo_automatizacion}
                  </p>

                  <div className="mt-auto w-full flex justify-end pt-4">
                    <span className="text-base font-bold text-[var(--gold)] flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      Administrar <ChevronRight size={20} />
                    </span>
                  </div>
                </button>
              </div>
            ))}
            
          </div>
        </div>
      </main>
    </div>
  );
}