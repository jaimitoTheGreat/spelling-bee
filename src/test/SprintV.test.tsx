import * as XLSX from "xlsx";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accesoJuezSchema, loginSchema } from "../schemas/auth";
import { participanteSchema } from "../schemas/participante";
import { parseArchivo, parseJuecesArchivo, parseParticipantesArchivo } from "../utils/fileParser";
import { calcularCuposCorte, obtenerNivelRonda } from "../api/evaluacion";

const { mockConvertToHtml } = vi.hoisted(() => ({
  mockConvertToHtml: vi.fn(),
}));

vi.mock("mammoth", () => ({
  default: { convertToHtml: mockConvertToHtml },
}));
vi.mock("../lib/supabase", () => ({ supabase: {} }));

function createFile(name: string, content: string): File {
  const file = new File([content], name);
  const bytes = new TextEncoder().encode(content);
  Object.defineProperties(file, {
    text: { value: async () => content },
    arrayBuffer: { value: async () => bytes.buffer },
  });
  return file;
}

describe("Autenticación institucional [HUS-01, RF-01]", () => {
  it("PT-01 acepta una cuenta del dominio institucional", () => {
    expect(loginSchema.safeParse({
      email: "organizador@novauniversitas.edu.mx",
      password: "clave-segura",
    }).success).toBe(true);
  });

  it("PT-02 acepta el dominio anterior y rechaza dominios ajenos", () => {
    expect(loginSchema.safeParse({
      email: "organizador@nova.edu",
      password: "clave-segura",
    }).success).toBe(true);
    expect(loginSchema.safeParse({
      email: "organizador@example.com",
      password: "clave-segura",
    }).success).toBe(false);
  });
});

describe("Código de juez [HUS-01, RF-05]", () => {
  it("PT-03 acepta el formato SB-XXXX y rechaza variantes inválidas", () => {
    expect(accesoJuezSchema.safeParse({ codigo: "SB-A1B2" }).success).toBe(true);
    expect(accesoJuezSchema.safeParse({ codigo: "AB-A1B2" }).success).toBe(false);
    expect(accesoJuezSchema.safeParse({ codigo: "SB-A12" }).success).toBe(false);
  });
});

describe("Datos académicos de participantes [HUS-03, RF-06]", () => {
  it("PT-05 acepta institución y nivel académico, pero lo requiere al registrar", () => {
    expect(participanteSchema.safeParse({
      nombre: "Ana López",
      institucion: "Nova Universitas",
      nivel_academico: "Licenciatura",
    }).success).toBe(true);

    const resultado = participanteSchema.safeParse({
      nombre: "Ana López",
      institucion: "Nova Universitas",
      area: "Idiomas",
      grupo: "A",
    });
    expect(resultado.success).toBe(false);
  });
});

describe("Importación JSON [HUS-04, RF-09/RF-10]", () => {
  it("PT-06 normaliza el valor histórico Medio a Media", async () => {
    const archivo = createFile("vocabulario.json", JSON.stringify([
      { palabra: "example", ipa: "/ɪɡˈzæmpəl/", nivel_mcer: "Medio" },
    ]));

    await expect(parseArchivo(archivo)).resolves.toEqual([
      { palabra: "example", ipa: "/ɪɡˈzæmpəl/", nivel_mcer: "Media", audio_url: null },
    ]);
  });

  it.each(["A1-C2", "Muerte Súbita", "Extremo"])(
    "PT-07 rechaza la categoría antigua %s",
    async (nivel) => {
      const archivo = createFile("vocabulario.json", JSON.stringify([
        { palabra: "example", ipa: "/ɪɡˈzæmpəl/", nivel_mcer: nivel },
      ]));
      await expect(parseArchivo(archivo)).rejects.toThrow(/Nivel inválido/i);
    },
  );
});

describe("Importación CSV [HUS-04, RF-10]", () => {
  it("PT-08 lee encabezados requeridos y normaliza los datos", async () => {
    const archivo = createFile(
      "vocabulario.csv",
      "palabra,ipa,nivel_mcer\nexample,/ɪɡˈzæmpəl/,Media",
    );
    await expect(parseArchivo(archivo)).resolves.toMatchObject([
      { palabra: "example", ipa: "/ɪɡˈzæmpəl/", nivel_mcer: "Media" },
    ]);
  });

  it("PT-09 rechaza archivos sin las columnas requeridas", async () => {
    const archivo = createFile("vocabulario.csv", "palabra,nivel_mcer\nexample,Fácil");
    await expect(parseArchivo(archivo)).rejects.toThrow(/Faltan columnas requeridas: ipa/i);
  });
});

describe("Importación Excel [HUS-04, RF-10]", () => {
  it("PT-10 lee un libro XLSX con las columnas acordadas", async () => {
    const libro = XLSX.utils.book_new();
    const hoja = XLSX.utils.aoa_to_sheet([
      ["palabra", "ipa", "nivel_mcer"],
      ["example", "/ɪɡˈzæmpəl/", "Difícil"],
    ]);
    XLSX.utils.book_append_sheet(libro, hoja, "Vocabulario");
    const datos = XLSX.write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const archivo = new File([datos], "vocabulario.xlsx");
    Object.defineProperty(archivo, "arrayBuffer", { value: async () => datos });

    await expect(parseArchivo(archivo)).resolves.toMatchObject([
      { palabra: "example", nivel_mcer: "Difícil" },
    ]);
  });
});

describe("Importación Word [HUS-04, RF-10]", () => {
  beforeEach(() => mockConvertToHtml.mockReset());

  it("PT-11 lee una tabla Word con encabezados y palabra válida", async () => {
    mockConvertToHtml.mockResolvedValue({
      value: "<table><tr><th>palabra</th><th>ipa</th><th>nivel_mcer</th></tr><tr><td>example</td><td>/ɪɡˈzæmpəl/</td><td>Fácil</td></tr></table>",
    });
    const archivo = createFile("vocabulario.docx", "contenido de prueba");

    await expect(parseArchivo(archivo)).resolves.toMatchObject([
      { palabra: "example", ipa: "/ɪɡˈzæmpəl/", nivel_mcer: "Fácil" },
    ]);
  });
});

describe("Importación de participantes y jueces", () => {
  it("parsea participantes CSV con las columnas obligatorias", async () => {
    const archivo = createFile(
      "participantes.csv",
      "nombre,institucion,nivel_academico\nAna López,Nova Universitas,Licenciatura",
    );

    await expect(parseParticipantesArchivo(archivo)).resolves.toEqual([
      { nombre: "Ana López", institucion: "Nova Universitas", nivel_academico: "Licenciatura" },
    ]);
  });

  it("parsea jueces JSON y rechaza filas con nombre inválido", async () => {
    const archivo = createFile("jueces.json", JSON.stringify([
      { nombre: "Juez Principal" },
    ]));
    await expect(parseJuecesArchivo(archivo)).resolves.toEqual([
      { nombre: "Juez Principal" },
    ]);

    const archivoInvalido = createFile("jueces-invalidos.json", JSON.stringify([
      { nombre: "Jo" },
    ]));
    await expect(parseJuecesArchivo(archivoInvalido)).rejects.toThrow(/Fila 1: El nombre debe tener al menos 3 caracteres/i);
  });
});

describe("Formato de importación [HUS-04, RF-10]", () => {
  it("PT-12 rechaza extensiones de archivo no soportadas", async () => {
    await expect(parseArchivo(createFile("vocabulario.txt", "contenido")))
      .rejects.toThrow(/Formato no soportado/i);
  });
});

describe("Nivel de vocabulario por ronda [HUS-06, RF-14]", () => {
  it("PT-13 asigna Fácil, Media y Difícil a las rondas 1, 2 y 3", () => {
    expect(obtenerNivelRonda(1)).toBe("Fácil");
    expect(obtenerNivelRonda(2)).toBe("Media");
    expect(obtenerNivelRonda(3)).toBe("Difícil");
  });

  it("PT-14 rechaza iniciar una ronda posterior a la tercera", () => {
    expect(() => obtenerNivelRonda(4)).toThrow(/finaliza después de la ronda 3/i);
  });
});

describe("Corte y cupos de clasificación [HUS-06, RF-15]", () => {
  it("PT-15 avanza un tercio con nueve participantes en la ronda 1", () => {
    expect(calcularCuposCorte(1, 9)).toBe(3);
  });

  it("PT-16 redondea hacia arriba el tercio cuando no es entero", () => {
    expect(calcularCuposCorte(1, 10)).toBe(4);
  });

  it("PT-17 limita a tres los cupos de la segunda ronda", () => {
    expect(calcularCuposCorte(2, 10)).toBe(3);
  });

  it("no clasifica más participantes que los disponibles", () => {
    expect(calcularCuposCorte(3, 2)).toBe(2);
  });
});
