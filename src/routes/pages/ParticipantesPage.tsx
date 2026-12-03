import { useState, useDeferredValue } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { participantesApi } from "../../api/participantes";
import { participanteSchema, type ParticipanteForm } from "../../schemas/participante";
import type { EstadoParticipante, Participante } from "../../types";
import { useTorneo } from "../../context/ToneoContext";
import { descargarRespaldo } from "../../utils/backup";
import { parseParticipantesArchivo, type ParticipanteImportado } from "../../utils/fileParser";

const LIMIT = 10;

export function ParticipantesPage() {
  const { torneoActual } = useTorneo();
  const queryClient = useQueryClient();
  const [participanteEditando, setParticipanteEditando] = useState<Participante | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<EstadoParticipante | "">("");
  const [participanteEliminando, setParticipanteEliminando] = useState<string | null>(null);
  const [modalImportar, setModalImportar] = useState(false);
  const [archivoImportar, setArchivoImportar] = useState<File | null>(null);
  const [errorImportacion, setErrorImportacion] = useState("");
  const [procesandoImportacion, setProcesandoImportacion] = useState(false);
  const deferredSearch = useDeferredValue(search);

  const { data: metricas } = useQuery({
    queryKey: ["participantes-metricas", torneoActual?.id],
    queryFn: () => participantesApi.obtenerMetricas(torneoActual!.id),
    enabled: !!torneoActual,
  });

  const { data: lista, isLoading } = useQuery({
    queryKey: ["participantes", torneoActual?.id, deferredSearch, filtroEstado, page],
    queryFn: () => participantesApi.listar(torneoActual!.id, {
      search: deferredSearch,
      estado: filtroEstado,
      page,
      limit: LIMIT,
    }),
    enabled: !!torneoActual,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<ParticipanteForm>({
    resolver: zodResolver(participanteSchema),
  });

  const crearMutation = useMutation({
    mutationFn: (data: ParticipanteForm) => participantesApi.crear(torneoActual!.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["participantes"] });
      queryClient.invalidateQueries({ queryKey: ["participantes-metricas"] });
      reset();
    },
    onError: (error) => alert(error.message),
  });

  const importarMutation = useMutation({
    mutationFn: (participantes: ParticipanteImportado[]) =>
      participantesApi.importar(torneoActual!.id, participantes),
    onSuccess: async (total) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["participantes"] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-metricas"] }),
      ]);
      setModalImportar(false);
      setArchivoImportar(null);
      setErrorImportacion("");
      setPage(1);
      alert(`Se importaron ${total} participantes correctamente.`);
    },
  });

  const editarMutation = useMutation({
    mutationFn: ({ id, ...datos }: Pick<Participante, "id" | "nombre" | "institucion" | "nivel_academico">) =>
      participantesApi.actualizar(id, datos),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["participantes"] });
      setParticipanteEditando(null);
      alert("Participante actualizado correctamente");
    },
    onError: (error) => alert(error.message),
  });

  const intercambiarMutation = useMutation({
    mutationFn: ({
      id1,
      orden1,
      id2,
      orden2,
    }: {
      id1: string;
      orden1: number;
      id2: string;
      orden2: number;
    }) => participantesApi.intercambiarOrden(id1, orden1, id2, orden2),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["participantes"] }),
  });

  const onSubmit = (data: ParticipanteForm) => crearMutation.mutate(data);

  const importarParticipantes = async () => {
    if (!archivoImportar) return;
    if (!torneoActual) {
      setErrorImportacion("Selecciona un concurso antes de importar participantes.");
      return;
    }

    setProcesandoImportacion(true);
    setErrorImportacion("");
    try {
      const participantes = await parseParticipantesArchivo(archivoImportar);
      await importarMutation.mutateAsync(participantes);
    } catch (error) {
      setErrorImportacion(error instanceof Error ? error.message : "No se pudo importar el archivo.");
    } finally {
      setProcesandoImportacion(false);
    }
  };

  const eliminarParticipante = async (participante: Participante) => {
    if (!torneoActual || !window.confirm(`¿Preparar respaldo y eliminar a ${participante.nombre}?`)) return;

    setParticipanteEliminando(participante.id);
    try {
      const respaldo = await participantesApi.obtenerRespaldoEliminacion(
        torneoActual.id,
        participante.id
      );
      descargarRespaldo(
        `respaldo-participante-${participante.nombre}-${participante.id}`,
        respaldo
      );
      if (!window.confirm("Se descargó el respaldo JSON. ¿Confirmas el borrado permanente?")) return;

      await participantesApi.eliminar(torneoActual.id, participante.id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["participantes"] }),
        queryClient.invalidateQueries({ queryKey: ["participantes-metricas", torneoActual.id] }),
        queryClient.invalidateQueries({ queryKey: ["clasificacion", torneoActual.id] }),
      ]);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo eliminar al participante.");
    } finally {
      setParticipanteEliminando(null);
    }
  };

  const mover = (index: number, direccion: -1 | 1) => {
    if (!lista?.data) return;
    const actual = lista.data[index];
    const vecino = lista.data[index + direccion];
    if (vecino) {
      intercambiarMutation.mutate({
        id1: actual.id, orden1: actual.orden_participacion || index + 1,
        id2: vecino.id, orden2: vecino.orden_participacion || index + 2,
      });
    }
  };

  const totalPages = lista?.total ? Math.ceil(lista.total / LIMIT) : 1;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 animate-slide-down">
        <div>
          <h1 className="sb-display text-3xl sb-champagne">Participantes</h1>
          <p className="sb-mono sb-faint mt-1">Gestión de alumnos registrados</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setArchivoImportar(null);
            setErrorImportacion("");
            setModalImportar(true);
          }}
          disabled={!torneoActual}
          className="sb-btn sb-btn-secondary shrink-0"
        >
          Importar archivo
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-slide-up delay-100 opacity-0">
        {[
          { label: "Total", value: metricas?.total, color: "var(--champagne)" },
          { label: "Activos", value: metricas?.activos, color: "var(--patina)" },
          { label: "Clasificados", value: metricas?.clasificados, color: "var(--gold)" },
          { label: "Eliminados", value: metricas?.eliminados, color: "var(--vermilion)" },
        ].map((m) => (
          <div key={m.label} className="sb-panel p-4">
            <p className="sb-mono sb-faint">{m.label}</p>
            <p className="text-3xl font-bold mt-1" style={{ color: m.color }}>{m.value ?? "-"}</p>
          </div>
        ))}
      </div>

      <div className="sb-panel p-6 animate-slide-up delay-200 opacity-0">
        <h2 className="text-lg font-semibold sb-champagne mb-4">Registrar Participante</h2>
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-12 gap-3 w-full">
          <div className="md:col-span-4">
            <input {...register("nombre")} className="sb-input w-full" placeholder="Nombre completo" />
            {errors.nombre && <p className="text-xs text-[var(--vermilion)] mt-1">{errors.nombre.message}</p>}
          </div>
          <div className="md:col-span-4">
            <input {...register("institucion")} className="sb-input w-full" placeholder="Institución / Plantel" />
            {errors.institucion && <p className="text-xs text-[var(--vermilion)] mt-1">{errors.institucion.message}</p>}
          </div>
          <div className="md:col-span-2">
            <input {...register("nivel_academico")} className="sb-input w-full" placeholder="Nivel académico" />
            {errors.nivel_academico && <p className="text-xs text-[var(--vermilion)] mt-1">{errors.nivel_academico.message}</p>}
          </div>
          <div className="md:col-span-2">
            <button type="submit" className="sb-btn sb-btn-primary w-full h-full" disabled={crearMutation.isPending}>
              {crearMutation.isPending ? "Guardando..." : "Registrar"}
            </button>
          </div>
        </form>
      </div>

      <div className="sb-panel animate-slide-up delay-300 opacity-0">
        <div className="p-4 border-b border-[var(--rule)] grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8">
            <input type="text" placeholder="Buscar por nombre..." className="sb-input w-full" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <div className="md:col-span-4">
            <select className="sb-input w-full" value={filtroEstado} onChange={(e) => { setFiltroEstado(e.target.value as EstadoParticipante); setPage(1); }}>
              <option value="">Todos los estados</option>
              <option value="activo">Activos</option>
              <option value="clasificado">Clasificados</option>
              <option value="eliminado">Eliminados</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-[var(--deep)] border-b border-[var(--rule)]">
              <tr>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal text-center">Orden</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Nombre</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Institución</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Nivel académico</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Estado</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="p-8 text-center text-[var(--muted)]">Cargando...</td></tr>
              ) : lista?.data.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-[var(--muted)]">No se encontraron participantes.</td></tr>
              ) : (
                lista?.data.map((p, index) => (
                  <tr key={p.id} className="border-b border-[var(--rule)] last:border-0 hover:bg-[var(--deep)]/50">
                    <td className="p-4 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <button onClick={() => mover(index, -1)} disabled={index === 0} className="text-[var(--muted)] hover:text-[var(--gold)] disabled:opacity-30">▲</button>
                        <span className="text-xs font-mono">{p.orden_participacion || index + 1}</span>
                        <button onClick={() => mover(index, 1)} disabled={index === lista.data.length - 1} className="text-[var(--muted)] hover:text-[var(--gold)] disabled:opacity-30">▼</button>
                      </div>
                    </td>
                    <td className="p-4 font-semibold sb-champagne">{p.nombre}</td>
                    <td className="p-4 sb-muted">{p.institucion}</td>
                    <td className="p-4 sb-muted">{p.nivel_academico}</td>
                    <td className="p-4">
                      <span className={`sb-chip ${p.estado === 'activo' ? 'sb-chip-patina' : p.estado === 'clasificado' ? 'sb-chip-gold' : ''}`}>{p.estado}</span>
                    </td>
                    <td className="p-4 text-right">
                      <button onClick={() => setParticipanteEditando(p)} className="sb-link text-[var(--patina)]">Editar</button>
                      <button
                        onClick={() => void eliminarParticipante(p)}
                        disabled={participanteEliminando === p.id}
                        className="sb-link text-[var(--vermilion)] ml-4 disabled:opacity-50"
                      >
                        {participanteEliminando === p.id ? "Eliminando..." : "Eliminar"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t border-[var(--rule)] flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-xs text-[var(--muted)]">
            <strong>Activo:</strong> En competencia. <strong>Clasificado:</strong> Pasó a la siguiente ronda. <strong>Eliminado:</strong> Fuera del concurso.
          </p>
          <div className="flex items-center gap-2">
            <button className="sb-btn sb-btn-secondary sb-btn-sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</button>
            <span className="text-sm font-mono text-[var(--champagne)]">{page} / {totalPages}</span>
            <button className="sb-btn sb-btn-secondary sb-btn-sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Siguiente</button>
          </div>
        </div>
      </div>

      {participanteEditando && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--raised)] p-6 rounded-lg w-full max-w-md border border-[var(--rule)] animate-scale-in">
            <h2 className="text-xl font-semibold sb-champagne mb-4">Editar Participante</h2>
            <form onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              editarMutation.mutate({
                id: participanteEditando.id,
                nombre: String(form.get("nombre") ?? ""),
                institucion: String(form.get("institucion") ?? ""),
                nivel_academico: String(form.get("nivel_academico") ?? ""),
              });
            }} className="space-y-4">
              <div>
                <label className="sb-mono text-[var(--faint)] mb-1 block">Nombre</label>
                <input name="nombre" className="sb-input" defaultValue={participanteEditando?.nombre} minLength={3} required />
              </div>
              <div>
                <label className="sb-mono text-[var(--faint)] mb-1 block">Institución</label>
                <input name="institucion" className="sb-input" defaultValue={participanteEditando?.institucion} minLength={3} required />
              </div>
              <div>
                <label className="sb-mono text-[var(--faint)] mb-1 block">Nivel académico</label>
                <input name="nivel_academico" className="sb-input" defaultValue={participanteEditando?.nivel_academico} minLength={2} required />
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <button type="button" onClick={() => setParticipanteEditando(null)} className="sb-btn sb-btn-secondary">Cancelar</button>
                <button type="submit" disabled={editarMutation.isPending} className="sb-btn sb-btn-primary">
                  {editarMutation.isPending ? "Guardando..." : "Guardar Cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalImportar && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="importar-participantes-titulo"
            className="bg-[var(--raised)] p-6 rounded-lg w-full max-w-lg border border-[var(--rule)] animate-scale-in"
          >
            <h2 id="importar-participantes-titulo" className="text-xl font-semibold sb-champagne mb-2">
              Importar participantes
            </h2>
            <p className="text-sm text-[var(--muted)] mb-4">
              Usa CSV, Excel, Word o JSON. Columnas requeridas:
              <code className="block text-xs text-[var(--gold)] mt-2">nombre,institucion,nivel_academico</code>
              Se validará todo el archivo antes de guardar. Si alguna fila es inválida, no se importará ninguna.
            </p>
            <label htmlFor="archivo-participantes" className="sb-mono sb-faint mb-2 block">
              Archivo de participantes
            </label>
            <input
              id="archivo-participantes"
              type="file"
              accept=".json,.csv,.xlsx,.xls,.docx"
              onChange={(event) => {
                setArchivoImportar(event.target.files?.[0] ?? null);
                setErrorImportacion("");
              }}
              className="sb-input mb-4 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-[var(--gold)] file:text-[var(--ink)] cursor-pointer"
            />
            {errorImportacion && <p role="alert" className="text-sm text-[var(--vermilion)] mb-4">{errorImportacion}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalImportar(false);
                  setArchivoImportar(null);
                  setErrorImportacion("");
                }}
                disabled={procesandoImportacion || importarMutation.isPending}
                className="sb-btn sb-btn-secondary"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void importarParticipantes()}
                disabled={!archivoImportar || !torneoActual || procesandoImportacion || importarMutation.isPending}
                className="sb-btn sb-btn-primary"
              >
                {procesandoImportacion || importarMutation.isPending ? "Importando..." : "Importar"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}