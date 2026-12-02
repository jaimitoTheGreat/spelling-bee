import { z } from "zod";

const dominiosInstitucionales = ["@nova.edu", "@novauniversitas.edu.mx"];

export const loginSchema = z.object({
  email: z.string().min(1, "EL correo es obligatorio").email("Correo Invalido").refine(
    (val) => dominiosInstitucionales.some((dominio) => val.toLowerCase().endsWith(dominio)),
    "Debe usar un correo institucional de Nova Universitas"
  ),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
});

export type LoginForm = z.infer<typeof loginSchema>;

export const accesoJuezSchema = z.object({
  codigo: z
    .string()
    .regex(/^SB-[A-Z0-9]{4}$/i, "Formato de código inválido (ej: SB-4821)"),
});

export type AccesoJuezForm = z.infer<typeof accesoJuezSchema>;