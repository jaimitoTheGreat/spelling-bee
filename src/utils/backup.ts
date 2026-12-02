export function descargarRespaldo(nombre: string, contenido: unknown) {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          respaldado_en: new Date().toISOString(),
          datos: contenido,
        },
        null,
        2
      ),
    ],
    { type: "application/json" }
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${nombre.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
