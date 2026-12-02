import { z } from "zod";

export const participanteSchema = z.object({
  nombre: z.string().min(3, "El nombre debe tener al menos 3 caracteres"),
  institucion: z.string().min(3, "La institución es requerida"),
});

export type ParticipanteForm = z.infer<typeof participanteSchema>;