import { z } from "zod";
import { nombrePersonaSchema } from "./common";

export const crearJuezSchema = z.object({
  nombre: nombrePersonaSchema,
});

export type CrearJuezForm = z.infer<typeof crearJuezSchema>;