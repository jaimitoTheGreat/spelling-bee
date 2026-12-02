import { useState, useDeferredValue } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { participantesApi } from "../../api/participantes";
import { participanteSchema, type ParticipanteForm } from "../../schemas/participante";
import type { NivelMCER, EstadoParticipante, Participante } from "../../types";
import { useTorneo } from "../../context/ToneoContext";

const LIMIT = 10;

export function ParticipantesPage() {
  const { torneoActual } = useTorneo();
  const queryClient = useQueryClient();
  const [participanteEditando, setParticipanteEditando] = useState<Participante | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filtroNivel, setFiltroNivel] = useState<NivelMCER | "">("");
  const [filtroEstado, setFiltroEstado] = useState<EstadoParticipante | "">("");
  const deferredSearch = useDeferredValue(search);

  const { data: metricas } = useQuery({
    queryKey: ["participantes-metricas", torneoActual?.id],
    queryFn: () => participantesApi.obtenerMetricas(torneoActual!.id),
    enabled: !!torneoActual,
  });

  const { data: lista, isLoading } = useQuery({
    queryKey: ["participantes", torneoActual?.id, deferredSearch, filtroNivel, filtroEstado, page],
    queryFn: () => participantesApi.listar(torneoActual!.id, {
      search: deferredSearch,
      nivel: filtroNivel,
      estado: filtroEstado,
      page,
      limit: LIMIT,
    }),
    enabled: !!torneoActual,
  });

  const { register, handleSubmit, reset } = useForm<ParticipanteForm>({
    resolver: zodResolver(participanteSchema),
    defaultValues: { nivel_mcer: "B1" }
  });

  const crearMutation = useMutation({
    mutationFn: (data: ParticipanteForm) => participantesApi.crear(torneoActual!.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["participantes"] });
      queryClient.invalidateQueries({ queryKey: ["participantes-metricas"] });
      reset();
    },
  });

  const editarMutation = useMutation({
    mutationFn: ({ id, ...datos }: any) => participantesApi.actualizar(id, datos),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["participantes"] });
      setParticipanteEditando(null);
      alert("Participante actualizado correctamente");
    },
  });

  const intercambiarMutation = useMutation({
    mutationFn: ({ id1, orden1, id2, orden2 }: any) => participantesApi.intercambiarOrden(id1, orden1, id2, orden2),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["participantes"] }),
  });

  const onSubmit = (data: ParticipanteForm) => crearMutation.mutate(data);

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
      <div className="animate-slide-down">
        <h1 className="sb-display text-3xl sb-champagne">Participantes</h1>
        <p className="sb-mono sb-faint mt-1">Gestión de alumnos registrados</p>
      </div>

      {/* Tarjetas de métricas */}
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

      {/* Formulario de registro */}
      <div className="sb-panel p-6 animate-slide-up delay-200 opacity-0">
        <h2 className="text-lg font-semibold sb-champagne mb-4">Registrar Participante</h2>
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-12 gap-3 w-full">
          <div className="md:col-span-4">
            <input {...register("nombre")} className="sb-input w-full" placeholder="Nombre completo" />
          </div>
          <div className="md:col-span-4">
            <input {...register("institucion")} className="sb-input w-full" placeholder="Institución / Plantel" />
          </div>
          <div className="md:col-span-2">
            <select {...register("nivel_mcer")} className="sb-input w-full">
              {["A1", "A2", "B1", "B2", "C1", "C2"].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <button type="submit" className="sb-btn sb-btn-primary w-full h-full" disabled={crearMutation.isPending}>
              {crearMutation.isPending ? "Guardando..." : "Registrar"}
            </button>
          </div>
        </form>
      </div>

      {/* Tabla y Filtros */}
      <div className="sb-panel animate-slide-up delay-300 opacity-0">
        <div className="p-4 border-b border-[var(--rule)] grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <input type="text" placeholder="Buscar por nombre..." className="sb-input w-full" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <div className="md:col-span-3">
            <select className="sb-input w-full" value={filtroNivel} onChange={(e) => { setFiltroNivel(e.target.value as NivelMCER); setPage(1); }}>
              <option value="">Todos los niveles</option>
              {["A1", "A2", "B1", "B2", "C1", "C2"].map(n => <option key={n} value={n}>Nivel {n}</option>)}
            </select>
          </div>
          <div className="md:col-span-3">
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
            {/* ... (Tu código de la tabla se mantiene igual, no cambia nada aquí) ... */}
            <thead className="bg-[var(--deep)] border-b border-[var(--rule)]">
              <tr>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal text-center">Orden</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Nombre</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Institución</th>
                <th className="p-4 sb-mono text-[var(--faint)] font-normal">Nivel</th>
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
                    <td className="p-4 font-mono">{p.nivel_mcer}</td>
                    <td className="p-4">
                      <span className={`sb-chip ${p.estado === 'activo' ? 'sb-chip-patina' : p.estado === 'clasificado' ? 'sb-chip-gold' : ''}`}>{p.estado}</span>
                    </td>
                    <td className="p-4 text-right">
                      <button onClick={() => setParticipanteEditando(p)} className="sb-link text-[var(--patina)]">Editar</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* ... (Tu código de paginación) ... */}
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

      {/* ... (Tu código del modal de edición se mantiene igual) ... */}
      {participanteEditando && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--raised)] p-6 rounded-lg w-full max-w-md border border-[var(--rule)] animate-scale-in">
            <h2 className="text-xl font-semibold sb-champagne mb-4">Editar Participante</h2>
            <form onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              editarMutation.mutate({
                id: participanteEditando.id,
                nombre: form.get("nombre"),
                institucion: form.get("institucion"),
                nivel_mcer: form.get("nivel_mcer"),
              });
            }} className="space-y-4">
              <div>
                <label className="sb-mono text-[var(--faint)] mb-1 block">Nombre</label>
                <input name="nombre" className="sb-input" defaultValue={participanteEditando?.nombre} required />
              </div>
              <div>
                <label className="sb-mono text-[var(--faint)] mb-1 block">Institución</label>
                <input name="institucion" className="sb-input" defaultValue={participanteEditando?.institucion} required />
              </div>
              <div>
                <label className="sb-mono text-[var(--faint)] mb-1 block">Nivel MCER</label>
                <select name="nivel_mcer" className="sb-input" defaultValue={participanteEditando?.nivel_mcer}>
                  {["A1", "A2", "B1", "B2", "C1", "C2"].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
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
    </div>
  );
}