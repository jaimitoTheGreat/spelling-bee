import { z } from "zod";
import { nombrePersonaSchema } from "./common";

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

export const registroSchema = z.object({
  nombre: nombrePersonaSchema,
  email: z.string().trim().min(1, "El correo es obligatorio").email("Correo inválido").refine(
    (val) => dominiosInstitucionales.some((dominio) => val.toLowerCase().endsWith(dominio)),
    "Debes usar un correo institucional de Nova Universitas"
  ),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
  confirmarPassword: z.string().min(8, "Confirma tu contraseña"),
}).refine((datos) => datos.password === datos.confirmarPassword, {
  path: ["confirmarPassword"],
  message: "Las contraseñas no coinciden",
});

export type RegistroForm = z.infer<typeof registroSchema>;

export const codigoSchema = z.object({
  codigo: z.string().trim().regex(/^\d{6}$/, "Ingresa el código de 6 dígitos"),
});

export type CodigoForm = z.infer<typeof codigoSchema>;

export const recuperarSchema = z.object({
  email: z.string().trim().min(1, "El correo es obligatorio").email("Correo inválido").refine(
    (val) => dominiosInstitucionales.some((dominio) => val.toLowerCase().endsWith(dominio)),
    "Debes usar un correo institucional de Nova Universitas"
  ),
});

export type RecuperarForm = z.infer<typeof recuperarSchema>;

export const nuevaPasswordSchema = z.object({
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
  confirmarPassword: z.string().min(8, "Confirma tu contraseña"),
}).refine((datos) => datos.password === datos.confirmarPassword, {
  path: ["confirmarPassword"],
  message: "Las contraseñas no coinciden",
});

export type NuevaPasswordForm = z.infer<typeof nuevaPasswordSchema>;