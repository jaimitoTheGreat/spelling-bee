import { z } from "zod";
import type { NivelDificultad } from "../types";

const nombrePersona = /^\p{L}[\p{L}\p{M}]*(?:[ '-’]\p{L}[\p{L}\p{M}]*)*$/u;
const palabraValida = /^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u;

export const nombrePersonaSchema = z.string()
  .trim()
  .min(3, "El nombre debe tener al menos 3 caracteres")
  .regex(nombrePersona, "Usa solo letras, espacios, apóstrofes o guiones en el nombre");

export const palabraSchema = z.string()
  .trim()
  .min(1, "La palabra es obligatoria")
  .regex(palabraValida, "Usa solo letras; se permiten guiones o apóstrofes internos");

export const palabraFormularioSchema = z.object({
  palabra: palabraSchema,
  ipa: z.string().trim().min(1, "La fonética IPA es obligatoria"),
  nivel_mcer: z.enum(["Fácil", "Media", "Difícil"]),
});

export type PalabraFormulario = z.infer<typeof palabraFormularioSchema> & {
  nivel_mcer: NivelDificultad;
};
