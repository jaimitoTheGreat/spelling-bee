import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { crearJuezSchema } from "../schemas/juez";
import { participanteSchema } from "../schemas/participante";
import { palabraSchema } from "../schemas/common";
import type { NivelDificultad } from "../types";

export interface PalabraImportada {
  palabra: string;
  ipa: string;
  nivel_mcer: NivelDificultad;
  audio_url?: string | null;
}

export interface ParticipanteImportado {
  nombre: string;
  institucion: string;
  nivel_academico: string;
}

export interface JuezImportado {
  nombre: string;
}

type RegistroArchivo = Record<string, unknown>;

interface FilasParseadas {
  registros: RegistroArchivo[];
  primeraFila: number;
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

function validarColumnas(columnas: string[], requeridas: string[]) {
  const faltantes = requeridas.filter((columna) => !columnas.includes(columna));
  if (faltantes.length > 0) {
    throw new Error(`Faltan columnas requeridas: ${faltantes.join(", ")}.`);
  }
}

function normalizarRegistroJson(registro: Record<string, unknown>): RegistroArchivo {
  return Object.fromEntries(
    Object.entries(registro).map(([columna, valor]) => [columna.trim().toLowerCase(), valor])
  );
}

async function leerRegistros(
  file: File,
  requeridas: string[],
  entidad: string
): Promise<FilasParseadas> {
  const extension = file.name.split(".").pop()?.toLowerCase();

  if (extension === "json") {
    const json: unknown = JSON.parse(await file.text());
    if (!Array.isArray(json)) {
      throw new Error(`El JSON debe ser un arreglo de ${entidad}.`);
    }

    const registros = json.map((fila, index) => {
      if (!fila || typeof fila !== "object" || Array.isArray(fila)) {
        throw new Error(`La entrada ${index + 1} del JSON no es un objeto válido.`);
      }
      return normalizarRegistroJson(fila as Record<string, unknown>);
    });

    if (registros.length === 0) throw new Error(`El JSON no contiene ${entidad}.`);
    validarColumnas(Object.keys(registros[0]), requeridas);
    return { registros, primeraFila: 1 };
  }

  if (extension === "xlsx" || extension === "xls" || extension === "csv") {
    const workbook = extension === "csv"
      ? XLSX.read(await file.text(), { type: "string" })
      : XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) throw new Error("El archivo no contiene una hoja de datos.");

    const filas = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      blankrows: false,
    });
    const encabezados = (filas[0] ?? []).map((valor) =>
      String(valor).trim().toLowerCase()
    );
    validarColumnas(encabezados, requeridas);
    if (filas.length < 2) throw new Error(`El archivo no contiene ${entidad}.`);

    const registros = filas.slice(1).map((fila) =>
      Object.fromEntries(encabezados.map((encabezado, indice) => [encabezado, fila[indice]]))
    );
    return { registros, primeraFila: 2 };
  }

  if (extension === "docx") {
    const result = await mammoth.convertToHtml({
      arrayBuffer: await file.arrayBuffer(),
    });
    const document = new DOMParser().parseFromString(result.value, "text/html");
    const rows = Array.from(document.querySelectorAll("tr"));
    if (rows.length < 2) {
      throw new Error(`El Word debe contener una tabla con encabezados y al menos un registro de ${entidad}.`);
    }

    const encabezados = Array.from(rows[0].querySelectorAll("th, td")).map((cell) =>
      (cell.textContent ?? "").trim().toLowerCase()
    );
    validarColumnas(encabezados, requeridas);
    const registros = rows.slice(1).map((row) => {
      const cells = Array.from(row.querySelectorAll("th, td"));
      return Object.fromEntries(
        encabezados.map((encabezado, indice) => [encabezado, cells[indice]?.textContent?.trim() ?? ""])
      );
    });
    return { registros, primeraFila: 2 };
  }

  throw new Error("Formato no soportado. Usa .json, .csv, .xlsx, .xls o .docx.");
}

function convertirPalabra(fila: RegistroArchivo, numeroFila: number): PalabraImportada {
  const parsedPalabra = palabraSchema.safeParse(fila.palabra);
  const ipa = typeof fila.ipa === "string" ? fila.ipa.trim() : "";

  if (!parsedPalabra.success) {
    throw new Error(`Fila ${numeroFila}: ${parsedPalabra.error.issues[0]?.message ?? "palabra inválida."}`);
  }
  if (!ipa) {
    throw new Error(`La fila ${numeroFila} debe incluir palabra e ipa.`);
  }

  const audio = fila.audio_url;
  if (audio !== undefined && audio !== null && typeof audio !== "string") {
    throw new Error(`audio_url debe ser texto en la fila ${numeroFila}.`);
  }

  return {
    palabra: parsedPalabra.data,
    ipa,
    nivel_mcer: normalizarNivel(fila.nivel_mcer, numeroFila),
    audio_url: audio?.toString().trim() || null,
  };
}

function convertirParticipante(fila: RegistroArchivo, numeroFila: number): ParticipanteImportado {
  const resultado = participanteSchema.safeParse({
    nombre: typeof fila.nombre === "string" ? fila.nombre.trim() : "",
    institucion: typeof fila.institucion === "string" ? fila.institucion.trim() : "",
    nivel_academico: typeof fila.nivel_academico === "string" ? fila.nivel_academico.trim() : "",
  });

  if (!resultado.success) {
    throw new Error(`Fila ${numeroFila}: ${resultado.error.issues[0]?.message ?? "datos inválidos."}`);
  }

  return resultado.data;
}

function convertirJuez(fila: RegistroArchivo, numeroFila: number): JuezImportado {
  const resultado = crearJuezSchema.safeParse({
    nombre: typeof fila.nombre === "string" ? fila.nombre.trim() : "",
  });

  if (!resultado.success) {
    throw new Error(`Fila ${numeroFila}: ${resultado.error.issues[0]?.message ?? "datos inválidos."}`);
  }

  return resultado.data;
}

export async function parseArchivo(file: File): Promise<PalabraImportada[]> {
  const { registros, primeraFila } = await leerRegistros(
    file,
    ["palabra", "ipa", "nivel_mcer"],
    "palabras"
  );
  const palabras = registros.map((fila, index) => convertirPalabra(fila, index + primeraFila));
  const vistas = new Map<string, number>();
  for (let index = 0; index < palabras.length; index += 1) {
    const palabraNormalizada = palabras[index].palabra
      .normalize("NFKC")
      .trim()
      .toLocaleLowerCase();
    const filaAnterior = vistas.get(palabraNormalizada);
    if (filaAnterior !== undefined) {
      throw new Error(
        `La palabra "${palabras[index].palabra}" está repetida en las filas ${filaAnterior + primeraFila - 1} y ${index + primeraFila}.`
      );
    }
    vistas.set(palabraNormalizada, index);
  }
  return palabras;
}

export async function parseParticipantesArchivo(file: File): Promise<ParticipanteImportado[]> {
  const { registros, primeraFila } = await leerRegistros(
    file,
    ["nombre", "institucion", "nivel_academico"],
    "participantes"
  );
  return registros.map((fila, index) => convertirParticipante(fila, index + primeraFila));
}

export async function parseJuecesArchivo(file: File): Promise<JuezImportado[]> {
  const { registros, primeraFila } = await leerRegistros(file, ["nombre"], "jueces");
  return registros.map((fila, index) => convertirJuez(fila, index + primeraFila));
}
