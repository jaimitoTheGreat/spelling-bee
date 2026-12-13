import * as XLSX from "xlsx";

interface RespaldoTorneo {
  torneo: unknown;
  jueces: unknown[];
  participantes: unknown[];
  vocabulario: unknown[];
  evaluaciones: unknown[];
  historial_eventos: unknown[];
  estado_concurso: unknown[];
}

function aFilaUnica(valor: unknown): Record<string, unknown> {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) {
    return { valor: valor ?? "" };
  }
  return Object.fromEntries(
    Object.entries(valor).map(([clave, contenido]) => [
      clave,
      typeof contenido === "object" ? JSON.stringify(contenido) : contenido,
    ]),
  );
}

export function descargarRespaldoExcelTorneo(nombre: string, respaldo: RespaldoTorneo) {
  const libro = XLSX.utils.book_new();
  const hojas: Array<[string, unknown[]]> = [
    ["Concurso", respaldo.torneo ? [respaldo.torneo] : []],
    ["Jueces", respaldo.jueces],
    ["Participantes", respaldo.participantes],
    ["Vocabulario", respaldo.vocabulario],
    ["Evaluaciones", respaldo.evaluaciones],
    ["Historial", respaldo.historial_eventos],
    ["Estado", respaldo.estado_concurso],
  ];

  for (const [nombreHoja, filas] of hojas) {
    const hoja = XLSX.utils.json_to_sheet(
      filas.map((fila) => aFilaUnica(fila)),
    );
    XLSX.utils.book_append_sheet(libro, hoja, nombreHoja);
  }

  const archivo = XLSX.write(libro, {
    type: "array",
    bookType: "xlsx",
  }) as ArrayBuffer;
  const blob = new Blob([archivo], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${nombre.replace(/[^a-zA-Z0-9_-]/g, "_")}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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
