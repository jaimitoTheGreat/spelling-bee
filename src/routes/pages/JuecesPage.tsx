import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { juecesApi } from "../../api/jueces";
import { crearJuezSchema, type CrearJuezForm } from "../../schemas/juez";
import { useState } from "react";
import { useTorneo } from "../../context/ToneoContext"; // <-- Corregido el typo
import { descargarRespaldo } from "../../utils/backup";

export function JuecesPage() {
  const { torneoActual } = useTorneo();
  const queryClient = useQueryClient();
  const [codigoNuevo, setCodigoNuevo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [juezEliminando, setJuezEliminando] = useState<string | null>(null);

  const { data: jueces, isLoading } = useQuery({
    queryKey: ["jueces", torneoActual?.id],
    queryFn: () => juecesApi.listar(torneoActual!.id),
    enabled: !!torneoActual,
  });

  const activos = jueces?.filter((j) => j.estado === "activo").length ?? 0;
  const limiteAlcanzado = activos >= 5;

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CrearJuezForm>({
    resolver: zodResolver(crearJuezSchema),
  });

  const crearMutation = useMutation({
    mutationFn: (nombre: string) => juecesApi.crear(torneoActual!.id, nombre),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["jueces", torneoActual?.id] });
      queryClient.invalidateQueries({ queryKey: ["jueces-activos", torneoActual?.id] });
      setCodigoNuevo(data.codigo); 
      reset(); 
      setErrorMsg("");
    },
    onError: (error) => setErrorMsg(error.message),
  });

  const onSubmit = (data: CrearJuezForm) => {
    crearMutation.mutate(data.nombre);
  };

  const cambiarEstado = async (id: string, nuevoEstado: "activo" | "inactivo") => {
    try {
      await juecesApi.toggleEstado(id, nuevoEstado);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["jueces", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["jueces-activos", torneoActual?.id] }),
      ]);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo actualizar el estado del juez.");
    }
  };

  const eliminarJuez = async (id: string, nombre: string) => {
    if (!torneoActual || !window.confirm(`¿Preparar respaldo y eliminar permanentemente a ${nombre}?`)) return;

    setJuezEliminando(id);
    try {
      const respaldo = await juecesApi.obtenerRespaldoEliminacion(torneoActual.id, id);
      descargarRespaldo(`respaldo-juez-${nombre}-${id}`, respaldo);
      if (!window.confirm("Se descargó el respaldo JSON. Confirma la eliminación permanente del juez.")) return;

      await juecesApi.eliminar(torneoActual.id, id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["jueces", torneoActual.id] }),
        queryClient.invalidateQueries({ queryKey: ["jueces-activos", torneoActual.id] }),
      ]);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo eliminar al juez.");
    } finally {
      setJuezEliminando(null);
    }
  };

  if (isLoading) return <div className="p-6 sb-mono">Cargando jueces...</div>;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex justify-between items-end animate-slide-down">
        <div>
          <h1 className="sb-display text-3xl sb-champagne">Gestión de Jueces</h1>
          <p className="sb-mono sb-faint mt-1">Jueces activos: {activos} / 5</p>
        </div>
      </div>

      <div className="sb-panel p-6 animate-slide-up delay-100 opacity-0">
        <h2 className="text-lg font-semibold sb-champagne mb-4">Añadir nuevo juez</h2>
        <form onSubmit={handleSubmit(onSubmit)} className="flex gap-4 items-start">
          <div className="flex-1">
            <input {...register("nombre")} className="sb-input" placeholder="Nombre completo del juez" disabled={limiteAlcanzado} />
            {errors.nombre && <p className="text-xs text-[var(--vermilion)] mt-1">{errors.nombre.message}</p>}
          </div>
          <button type="submit" className="sb-btn sb-btn-primary" disabled={limiteAlcanzado || crearMutation.isPending}>
            {crearMutation.isPending ? "Creando..." : "Crear Juez"}
          </button>
        </form>
        
        {limiteAlcanzado && <p className="text-sm text-[var(--vermilion)] mt-2">Se ha alcanzado el límite máximo de 5 jueces activos.</p>}
        {errorMsg && <p className="text-sm text-[var(--vermilion)] mt-2">{errorMsg}</p>}
      </div>

      {codigoNuevo && (
        <div className="sb-panel p-4 border-[var(--gold)] bg-[var(--deep)] animate-scale-in">
          <p className="text-sm sb-champagne mb-1">¡Juez creado exitosamente!</p>
          <p className="text-sm text-[var(--muted)]">Comparte este código con el juez (solo se mostrará esta vez):</p>
          <div className="flex items-center gap-3 mt-2">
            <code className="text-2xl font-bold sb-gold">{codigoNuevo}</code>
            <button onClick={() => { navigator.clipboard.writeText(codigoNuevo); alert("Copiado"); }} className="sb-btn sb-btn-secondary sb-btn-sm">Copiar</button>
            <button onClick={() => setCodigoNuevo(null)} className="sb-link ml-auto">Cerrar</button>
          </div>
        </div>
      )}

      <div className="sb-panel animate-slide-up delay-200 opacity-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--rule)]">
            <tr>
              <th className="p-4 sb-mono text-[var(--faint)] font-normal">Nombre</th>
              <th className="p-4 sb-mono text-[var(--faint)] font-normal">Código</th>
              <th className="p-4 sb-mono text-[var(--faint)] font-normal">Estado</th>
              <th className="p-4 sb-mono text-[var(--faint)] font-normal text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {jueces?.map((juez) => (
              <tr key={juez.id} className="border-b border-[var(--rule)] last:border-0 hover:bg-[var(--deep)]/50 transition-colors">
                <td className="p-4 font-semibold sb-champagne">{juez.nombre}</td>
                <td className="p-4 font-mono">{juez.codigo}</td>
                <td className="p-4">
                  <span className={`sb-chip ${juez.estado === 'activo' ? 'sb-chip-patina' : ''}`}>{juez.estado}</span>
                </td>
                <td className="p-4 text-right">
                  {juez.estado === "activo" ? (
                    <button 
                      onClick={() => {
                        if (confirm("¿Desactivar a este juez? No podrá volver a entrar.")) {
                          void cambiarEstado(juez.id, "inactivo");
                        }
                      }}
                      className="sb-link text-[var(--vermilion)] hover:text-red-400"
                    >
                      Desactivar
                    </button>
                  ) : (
                    <button 
                      onClick={() => {
                        if (limiteAlcanzado) {
                          alert("No puedes reactivar a este juez porque ya hay 5 jueces activos en este torneo.");
                          return;
                        }
                        if(confirm("¿Reactivar a este juez? Podrá volver a ingresar con su código.")) {
                          void cambiarEstado(juez.id, "activo");
                        }
                      }}
                      disabled={limiteAlcanzado}
                      className={`sb-link text-[var(--patina)] hover:text-[var(--gold)] ${limiteAlcanzado ? 'opacity-50 cursor-not-allowed' : ''}`}
                      title={limiteAlcanzado ? "Límite de 5 jueces activos alcanzado" : "Permitir el acceso a este juez"}
                    >
                      Reactivar
                    </button>
                  )}
                  {juez.estado === "inactivo" && (
                    <button
                      onClick={() => void eliminarJuez(juez.id, juez.nombre)}
                      disabled={juezEliminando === juez.id}
                      className="sb-link text-[var(--vermilion)] ml-4 disabled:opacity-50"
                      title="Descarga un respaldo antes de eliminar"
                    >
                      {juezEliminando === juez.id ? "Eliminando..." : "Eliminar"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {jueces?.length === 0 && (
              <tr><td colSpan={4} className="p-8 text-center text-[var(--muted)]">No hay jueces registrados en este torneo.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}