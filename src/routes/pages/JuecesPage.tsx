import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { juecesApi } from "../../api/jueces";
import { crearJuezSchema, type CrearJuezForm } from "../../schemas/juez";
import { useState } from "react";
import { useTorneo } from "../../context/ToneoContext"; // <-- Corregido el typo
import { descargarRespaldo } from "../../utils/backup";
import { parseJuecesArchivo } from "../../utils/fileParser";

export function JuecesPage() {
  const { torneoActual } = useTorneo();
  const queryClient = useQueryClient();
  const [codigoNuevo, setCodigoNuevo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [juezEliminando, setJuezEliminando] = useState<string | null>(null);
  const [modalImportar, setModalImportar] = useState(false);
  const [archivoImportar, setArchivoImportar] = useState<File | null>(null);
  const [errorImportacion, setErrorImportacion] = useState("");
  const [procesandoImportacion, setProcesandoImportacion] = useState(false);
  const [codigosImportados, setCodigosImportados] = useState<Array<{ nombre: string; codigo: string }> | null>(null);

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
      setCodigosImportados(null);
      reset(); 
      setErrorMsg("");
    },
    onError: (error) => setErrorMsg(error.message),
  });

  const importarMutation = useMutation({
    mutationFn: (nombres: string[]) => juecesApi.importar(torneoActual!.id, nombres),
    onSuccess: async (creados) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["jueces", torneoActual?.id] }),
        queryClient.invalidateQueries({ queryKey: ["jueces-activos", torneoActual?.id] }),
      ]);
      setCodigosImportados(creados.map(({ juez, codigo }) => ({ nombre: juez.nombre, codigo })));
      setCodigoNuevo(null);
      setModalImportar(false);
      setArchivoImportar(null);
      setErrorImportacion("");
    },
  });

  const onSubmit = (data: CrearJuezForm) => {
    crearMutation.mutate(data.nombre);
  };

  const importarJueces = async () => {
    if (!archivoImportar) return;
    if (!torneoActual) {
      setErrorImportacion("Selecciona un torneo antes de importar jueces.");
      return;
    }

    setProcesandoImportacion(true);
    setErrorImportacion("");
    try {
      const jueces = await parseJuecesArchivo(archivoImportar);
      await importarMutation.mutateAsync(jueces.map((juez) => juez.nombre));
    } catch (error) {
      setErrorImportacion(error instanceof Error ? error.message : "No se pudo importar el archivo.");
    } finally {
      setProcesandoImportacion(false);
    }
  };

  const descargarCsvCodigos = () => {
    if (!codigosImportados) return;
    const escapar = (valor: string) => {
      const seguro = /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : valor;
      return `"${seguro.replaceAll('"', '""')}"`;
    };
    const lineas = [
      "nombre,codigo",
      ...codigosImportados.map(({ nombre, codigo }) => `${escapar(nombre)},${escapar(codigo)}`),
    ];
    const archivo = new Blob([`\uFEFF${lineas.join("\r\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `codigos-jueces-${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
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
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4 animate-slide-down">
        <div>
          <h1 className="sb-display text-3xl sb-champagne">Gestión de Jueces</h1>
          <p className="sb-mono sb-faint mt-1">Jueces activos: {activos} / 5</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setArchivoImportar(null);
            setErrorImportacion("");
            setModalImportar(true);
          }}
          disabled={!torneoActual}
          className="sb-btn sb-btn-secondary self-start sm:self-auto"
        >
          Importar archivo
        </button>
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

      {codigosImportados && (
        <section className="sb-panel p-4" aria-live="polite">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold sb-champagne">Códigos de acceso generados</h2>
              <p className="text-sm text-[var(--muted)]">Guarda estos códigos y compártelos con sus jueces.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={descargarCsvCodigos} className="sb-btn sb-btn-primary sb-btn-sm">
                Descargar CSV
              </button>
              <button type="button" onClick={() => setCodigosImportados(null)} className="sb-btn sb-btn-secondary sb-btn-sm">
                Cerrar
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="p-3 sb-mono sb-faint">Nombre</th>
                  <th className="p-3 sb-mono sb-faint">Código</th>
                </tr>
              </thead>
              <tbody>
                {codigosImportados.map(({ nombre, codigo }) => (
                  <tr key={codigo} className="border-t border-[var(--rule)]">
                    <td className="p-3">{nombre}</td>
                    <td className="p-3 font-mono font-bold">{codigo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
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

      {modalImportar && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="importar-jueces-titulo"
            className="bg-[var(--raised)] p-6 rounded-lg w-full max-w-lg border border-[var(--rule)] animate-scale-in"
          >
            <h2 id="importar-jueces-titulo" className="text-xl font-semibold sb-champagne mb-2">
              Importar jueces
            </h2>
            <p className="text-sm text-[var(--muted)] mb-4">
              Usa CSV, Excel, Word o JSON con la columna requerida:
              <code className="block text-xs text-[var(--gold)] mt-2">nombre</code>
              Se importará todo el archivo o ninguno. El torneo permite hasta 5 jueces activos.
            </p>
            <label htmlFor="archivo-jueces" className="sb-mono sb-faint mb-2 block">
              Archivo de jueces
            </label>
            <input
              id="archivo-jueces"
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
                onClick={() => void importarJueces()}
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