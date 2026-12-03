import { z } from "zod";
import { nombrePersonaSchema } from "./common";

export const participanteSchema = z.object({
  nombre: nombrePersonaSchema,
  institucion: z.string().min(3, "La institución es requerida"),
  nivel_academico: z.string().trim().min(2, "El nivel académico es requerido"),
});

export type ParticipanteForm = z.infer<typeof participanteSchema>;