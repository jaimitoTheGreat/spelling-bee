import * as XLSX from "xlsx";
import mammoth from "mammoth";
import type { NivelDificultad } from "../types";

export interface PalabraImportada {
  palabra: string;
  ipa: string;
  nivel_mcer: NivelDificultad;
  audio_url?: string | null;
}

const NIVELES_VALIDOS: NivelDificultad[] = ["Fácil", "Media", "Difícil"];

function normalizarNivel(valor: unknown, fila: number): NivelDificultad {
  if (typeof valor !== "string") {
    throw new Error(`Falta nivel_mcer en la fila ${fila}.`);
  }

  const nivel = valor.trim().toLocaleLowerCase();
  if (nivel === "fácil" || nivel === "facil") return "Fácil";
  if (nivel === "media" || nivel === "medio") return "Media";
  if (nivel === "difícil" || nivel === "dificil") return "Difícil";

  throw new Error(
    `Nivel inválido "${valor}" en la fila ${fila}. Usa únicamente: ${NIVELES_VALIDOS.join(", ")}.`
  );
}

function convertirFila(
  fila: Record<string, unknown>,
  numeroFila: number
): PalabraImportada {
  const palabra = typeof fila.palabra === "string" ? fila.palabra.trim() : "";
  const ipa = typeof fila.ipa === "string" ? fila.ipa.trim() : "";

  if (!palabra || !ipa) {
    throw new Error(`La fila ${numeroFila} debe incluir palabra e ipa.`);
  }

  const audio = fila.audio_url;
  if (audio !== undefined && audio !== null && typeof audio !== "string") {
    throw new Error(`audio_url debe ser texto en la fila ${numeroFila}.`);
  }

  return {
    palabra,
    ipa,
    nivel_mcer: normalizarNivel(fila.nivel_mcer, numeroFila),
    audio_url: audio?.toString().trim() || null,
  };
}

function validarColumnas(columnas: string[]) {
  const requeridas = ["palabra", "ipa", "nivel_mcer"];
  const faltantes = requeridas.filter((columna) => !columnas.includes(columna));
  if (faltantes.length > 0) {
    throw new Error(`Faltan columnas requeridas: ${faltantes.join(", ")}.`);
  }
}

export async function parseArchivo(file: File): Promise<PalabraImportada[]> {
  const extension = file.name.split(".").pop()?.toLowerCase();

  if (extension === "json") {
    const json: unknown = JSON.parse(await file.text());
    if (!Array.isArray(json)) {
      throw new Error("El JSON debe ser un arreglo de palabras.");
    }

    return json.map((fila, index) => {
      if (!fila || typeof fila !== "object" || Array.isArray(fila)) {
        throw new Error(`La entrada ${index + 1} del JSON no es un objeto válido.`);
      }
      return convertirFila(fila as Record<string, unknown>, index + 1);
    });
  }

  if (extension === "xlsx" || extension === "xls" || extension === "csv") {
    const workbook = extension === "csv"
      ? XLSX.read(await file.text(), { type: "string" })
      : XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) throw new Error("El archivo no contiene una hoja de datos.");

    const sheet = workbook.Sheets[sheetName];
    const filas = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      blankrows: false,
    });
    const encabezados = (filas[0] ?? []).map((valor) =>
      String(valor).trim().toLowerCase()
    );
    validarColumnas(encabezados);
    if (filas.length < 2) throw new Error("El archivo no contiene palabras.");

    const indicePalabra = encabezados.indexOf("palabra");
    const indiceIpa = encabezados.indexOf("ipa");
    const indiceNivel = encabezados.indexOf("nivel_mcer");
    const indiceAudio = encabezados.indexOf("audio_url");

    return filas.slice(1).map((fila, index) =>
      convertirFila(
        {
          palabra: fila[indicePalabra],
          ipa: fila[indiceIpa],
          nivel_mcer: fila[indiceNivel],
          audio_url: indiceAudio >= 0 ? fila[indiceAudio] : null,
        },
        index + 2
      )
    );
  }

  if (extension === "docx") {
    const result = await mammoth.convertToHtml({
      arrayBuffer: await file.arrayBuffer(),
    });
    const document = new DOMParser().parseFromString(result.value, "text/html");
    const rows = Array.from(document.querySelectorAll("tr"));
    if (rows.length < 2) {
      throw new Error("El Word debe contener una tabla con encabezados y al menos una palabra.");
    }

    const encabezados = Array.from(rows[0].querySelectorAll("th, td")).map((cell) =>
      (cell.textContent ?? "").trim().toLowerCase()
    );
    validarColumnas(encabezados);
    const indicePalabra = encabezados.indexOf("palabra");
    const indiceIpa = encabezados.indexOf("ipa");
    const indiceNivel = encabezados.indexOf("nivel_mcer");
    const indiceAudio = encabezados.indexOf("audio_url");

    return rows.slice(1).map((row, index) => {
      const cells = Array.from(row.querySelectorAll("th, td"));
      return convertirFila(
        {
          palabra: cells[indicePalabra]?.textContent?.trim() ?? "",
          ipa: cells[indiceIpa]?.textContent?.trim() ?? "",
          nivel_mcer: cells[indiceNivel]?.textContent?.trim() ?? "",
          audio_url: indiceAudio >= 0 ? cells[indiceAudio]?.textContent?.trim() : null,
        },
        index + 2
      );
    });
  }

  throw new Error("Formato no soportado. Usa .json, .csv, .xlsx, .xls o .docx.");
}
