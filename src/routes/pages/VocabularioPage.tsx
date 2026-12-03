import { useState, useDeferredValue } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { vocabularioApi } from "../../api/vocabulario";
import { reproducirPalabra } from "../../utils/audio";
import { parseArchivo } from "../../utils/fileParser";
import type { PalabraImportada } from "../../utils/fileParser";
import type { NivelDificultad, Palabra } from "../../types"; 
import { Trash2, Volume2 } from "lucide-react";
import { useTorneo } from "../../context/ToneoContext";
import { descargarRespaldo } from "../../utils/backup";
import { palabraFormularioSchema, type PalabraFormulario } from "../../schemas/common";

const LIMIT = 10;

export function VocabularioPage() {
  const { torneoActual } = useTorneo();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filtroNivel, setFiltroNivel] = useState<NivelDificultad | "">(""); 
  const [palabraSeleccionada, setPalabraSeleccionada] = useState<Palabra | null>(null);
  
  const [modalImportar, setModalImportar] = useState(false);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [importando, setImportando] = useState(false);
  const [palabraEliminando, setPalabraEliminando] = useState<string | null>(null);

  const deferredSearch = useDeferredValue(search);

  const { data: metricas } = useQuery({
    queryKey: ["vocabulario-metricas", torneoActual?.id],
    queryFn: () => vocabularioApi.obtenerMetricas(torneoActual!.id),
    enabled: !!torneoActual,
  });

  const { data: lista } = useQuery({
    queryKey: ["vocabulario", torneoActual?.id, deferredSearch, filtroNivel, page],
    queryFn: () => vocabularioApi.listar(torneoActual!.id, { search: deferredSearch, nivel: filtroNivel, page, limit: LIMIT }),
    enabled: !!torneoActual,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<PalabraFormulario>({
    resolver: zodResolver(palabraFormularioSchema),
    defaultValues: { nivel_mcer: "Fácil" },
  });
  
  const crearMutation = useMutation({
    mutationFn: (data: PalabraFormulario) =>
      vocabularioApi.crear(torneoActual!.id, { ...data, audio_url: null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vocabulario"] });
      queryClient.invalidateQueries({ queryKey: ["vocabulario-metricas"] });
      reset();
      alert("Palabra agregada");
    },
  });

  const importarMutation = useMutation({
    mutationFn: (lista: PalabraImportada[]) => vocabularioApi.importar(torneoActual!.id, lista),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vocabulario"] });
      queryClient.invalidateQueries({ queryKey: ["vocabulario-metricas"] });
      setModalImportar(false);
      setArchivo(null);
      alert("Vocabulario importado correctamente");
    },
    onError: (e) => alert("Error al guardar en la BD: " + e.message)
  });

  const handleImportar = async () => {
    if (!archivo) return;
    try {
      setImportando(true);
      const palabras = await parseArchivo(archivo);
      if (palabras.length === 0) throw new Error("El archivo está vacío o no tiene el formato correcto.");
      importarMutation.mutate(palabras);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Error al leer el archivo");
    } finally {
      setImportando(false);
    }
  };

  const handleReproducir = (p: Palabra) => {
    reproducirPalabra(p.palabra, p.audio_url);
  };

  const eliminarPalabra = async (palabra: Palabra) => {
    if (!torneoActual || !window.confirm(`¿Preparar respaldo y eliminar "${palabra.palabra}"?`)) return;

    setPalabraEliminando(palabra.id);
    try {
      const respaldo = await vocabularioApi.obtenerRespaldoEliminacion(
        torneoActual.id,
        palabra.id
      );
      descargarRespaldo(`respaldo-palabra-${palabra.palabra}-${palabra.id}`, respaldo);
      if (!window.confirm("Se descargó el respaldo JSON. ¿Confirmas el borrado permanente de la palabra?")) return;

      await vocabularioApi.eliminar(torneoActual.id, palabra.id);
      setPalabraSeleccionada(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["vocabulario"] }),
        queryClient.invalidateQueries({ queryKey: ["vocabulario-metricas", torneoActual.id] }),
        queryClient.invalidateQueries({ queryKey: ["vocabulario-sin-usar", torneoActual.id] }),
      ]);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo eliminar la palabra.");
    } finally {
      setPalabraEliminando(null);
    }
  };

  const totalPages = lista?.total ? Math.ceil(lista.total / LIMIT) : 1;
  const NIVELES: NivelDificultad[] = ["Fácil", "Media", "Difícil"];

  return (
    <div className="space-y-6 relative animate-fade-in">
      <div className="flex justify-between items-end animate-slide-down">
        <div>
          <h1 className="sb-display text-3xl sb-champagne">Banco de Vocabulario</h1>
          <p className="sb-mono sb-faint mt-1">Gestión de palabras y fonética</p>
        </div>
        <button onClick={() => setModalImportar(true)} className="sb-btn sb-btn-secondary">Importar Archivo</button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-slide-up delay-100 opacity-0">
        <div className="sb-panel p-4"><p className="sb-mono sb-faint">Total Palabras</p><p className="text-3xl font-bold text-[var(--champagne)]">{metricas?.total ?? "-"}</p></div>
        <div className="sb-panel p-4"><p className="sb-mono sb-faint">Utilizadas</p><p className="text-3xl font-bold text-[var(--patina)]">{metricas?.usadas ?? "-"}</p></div>
        <div className="sb-panel p-4"><p className="sb-mono sb-faint">Sin Utilizar</p><p className="text-3xl font-bold text-[var(--gold)]">{metricas?.sinUsar ?? "-"}</p></div>
      </div>

      <div className="sb-panel p-6 animate-slide-up delay-200 opacity-0">
        <h2 className="text-lg font-semibold sb-champagne mb-4">Agregar Palabra Manual</h2>
        <form onSubmit={handleSubmit(d => crearMutation.mutate(d))} className="grid grid-cols-1 md:grid-cols-12 gap-3 w-full">
          <div className="md:col-span-4">
            <input {...register("palabra")} className="sb-input w-full" placeholder="Palabra en inglés" />
            {errors.palabra && <p role="alert" className="mt-1 text-xs text-[var(--vermilion)]">{errors.palabra.message}</p>}
          </div>
          <div className="md:col-span-4">
            <input {...register("ipa")} className="sb-input w-full" placeholder="Fonética IPA (ej. /kjuː/)" />
            {errors.ipa && <p role="alert" className="mt-1 text-xs text-[var(--vermilion)]">{errors.ipa.message}</p>}
          </div>
          <div className="md:col-span-2">
            <select {...register("nivel_mcer")} className="sb-input w-full !px-2 text-center">
              {NIVELES.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <button type="submit" className="sb-btn sb-btn-primary w-full h-full !px-2" disabled={crearMutation.isPending}>Agregar</button>
          </div>
        </form>
      </div>

      <div className="sb-panel animate-slide-up delay-300 opacity-0">
        <div className="p-4 border-b border-[var(--rule)] grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8">
            <input type="text" placeholder="Buscar palabra..." className="sb-input w-full" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <div className="md:col-span-4">
            <select className="sb-input w-full" value={filtroNivel} onChange={(e) => { setFiltroNivel(e.target.value as NivelDificultad); setPage(1); }}>
              <option value="">Todos los niveles</option>
              {NIVELES.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-[var(--deep)] border-b border-[var(--rule)]">
              <tr>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Palabra</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">IPA</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Nivel</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Estado</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {lista?.data.map((p) => (
                <tr key={p.id} className="border-b border-[var(--rule)] hover:bg-[var(--deep)]/50 cursor-pointer transition-colors" onClick={() => setPalabraSeleccionada(p)}>
                  <td className="p-4 font-semibold sb-champagne">{p.palabra}</td>
                  <td className="p-4 font-mono text-[var(--muted)]">{p.ipa}</td>
                  <td className="p-4">{p.nivel_mcer}</td>
                  <td className="p-4">
                    <span className={`sb-chip ${p.usado ? 'sb-chip-patina' : ''}`}>{p.usado ? 'Utilizada' : 'Sin usar'}</span>
                  </td>
                  <td className="p-4 text-right">
                    <div className="flex items-center justify-end gap-4">
                      <button onClick={(e) => { e.stopPropagation(); handleReproducir(p); }} className="sb-link flex items-center gap-1">
                        <Volume2 size={16} /> Escuchar
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); void eliminarPalabra(p); }}
                        disabled={p.usado || palabraEliminando === p.id}
                        className="sb-link flex items-center gap-1 text-[var(--vermilion)] disabled:opacity-40"
                        title={p.usado ? "Las palabras utilizadas se conservan en el historial" : "Descarga un respaldo antes de eliminar"}
                      >
                        <Trash2 size={16} />
                        {palabraEliminando === p.id ? "Eliminando..." : "Eliminar"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {lista?.data.length === 0 && (
                <tr><td colSpan={5} className="p-8 text-center text-[var(--muted)]">No hay palabras registradas en este torneo.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        
        <div className="p-4 border-t border-[var(--rule)] flex justify-between items-center">
           <span className="text-sm text-[var(--muted)]">Página {page} de {totalPages}</span>
           <div className="flex gap-2">
             <button className="sb-btn sb-btn-secondary sb-btn-sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</button>
             <button className="sb-btn sb-btn-secondary sb-btn-sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Siguiente</button>
           </div>
        </div>
      </div>

      {/* MODAL DE PALABRA (Mismo código de antes) */}
      {palabraSeleccionada && (
        <div className="fixed inset-0 bg-black/50 z-50 flex justify-end" onClick={() => setPalabraSeleccionada(null)}>
          <div className="w-full max-w-md bg-[var(--lacquer)] h-full p-6 shadow-2xl overflow-y-auto animate-slide-left" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-8">
              <h2 className="sb-mono sb-faint">Detalle de Palabra</h2>
              <button onClick={() => setPalabraSeleccionada(null)} className="sb-link">Cerrar ✕</button>
            </div>
            <h1 className="sb-display text-5xl sb-gold mb-2">{palabraSeleccionada.palabra}</h1>
            <p className="text-2xl font-mono text-[var(--champagne)]">{palabraSeleccionada.ipa}</p>
            <div className="mt-8 space-y-4">
              <div className="sb-inset p-4"><p className="sb-mono sb-faint mb-2">Nivel de Dificultad</p><span className="sb-chip sb-chip-gold">{palabraSeleccionada.nivel_mcer}</span></div>
              <div className="sb-inset p-4 flex items-center justify-between">
                <div><p className="sb-mono sb-faint mb-1">Audio de Pronunciación</p><p className="text-xs text-[var(--muted)]">{palabraSeleccionada.audio_url ? 'Archivo externo' : 'Generado por TTS'}</p></div>
                <button onClick={() => handleReproducir(palabraSeleccionada)} className="sb-btn sb-btn-primary sb-btn-sm flex items-center gap-2">
                  <Volume2 size={16} /> Reproducir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE IMPORTAR (Mismo código de antes) */}
      {modalImportar && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--raised)] p-6 rounded-lg w-full max-w-lg border border-[var(--rule)] animate-scale-in">
            <h2 className="text-xl font-semibold sb-champagne mb-2">Importar Vocabulario</h2>
            <p className="text-sm text-[var(--muted)] mb-6">
              Sube un archivo CSV, Excel, Word o JSON. Columnas requeridas: <br/>
              <code className="text-xs text-[var(--gold)]">palabra</code>, <code className="text-xs text-[var(--gold)]">ipa</code>, <code className="text-xs text-[var(--gold)]">nivel_mcer</code> (Fácil, Media o Difícil).
            </p>
            <input type="file" accept=".json,.csv,.xlsx,.xls,.docx" onChange={(e) => setArchivo(e.target.files?.[0] || null)} className="sb-input mb-6 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-[var(--gold)] file:text-[var(--ink)] hover:file:bg-[var(--gold-rich)] cursor-pointer" />
            <div className="flex justify-end gap-2">
              <button onClick={() => { setModalImportar(false); setArchivo(null); }} className="sb-btn sb-btn-secondary">Cancelar</button>
              <button onClick={handleImportar} disabled={!archivo || importando || importarMutation.isPending} className="sb-btn sb-btn-primary">
                {importando || importarMutation.isPending ? "Procesando..." : "Importar Datos"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}