/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "../lib/supabase";
import type { Usuario } from "../types";
import { nombrePersonaSchema } from "../schemas/common";

interface AuthContextValue {
  user: Usuario | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<string | null>;
  registrar: (nombre: string, email: string, password: string) => Promise<string | null>;
  confirmarRegistro: (email: string, codigo: string) => Promise<string | null>;
  reenviarCodigoRegistro: (email: string) => Promise<string | null>;
  solicitarRecuperacion: (email: string) => Promise<string | null>;
  verificarCodigoRecuperacion: (email: string, codigo: string) => Promise<string | null>;
  cambiarPassword: (password: string) => Promise<string | null>;
  accesoJuez: (codigo: string) => Promise<string | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const dominiosInstitucionales = ["@nova.edu", "@novauniversitas.edu.mx"];

function esOrganizadorInstitucional(email?: string): boolean {
  if (!email) return false;
  const normalizado = email.toLowerCase();
  return dominiosInstitucionales.some((dominio) => normalizado.endsWith(dominio));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Restaurar sesión de organizador al recargar
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        if (esOrganizadorInstitucional(session.user.email)) {
          setUser({ id: session.user.id, email: session.user.email, nombre: session.user.user_metadata?.nombre ?? "Organizador", rol: "organizador" });
        } else {
          supabase.auth.signOut();
          setUser(null);
        }
      }
      setLoading(false);
    });

    // Escuchar cambios de sesión (login/logout de organizador)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        if (esOrganizadorInstitucional(session.user.email)) {
          setUser({ id: session.user.id, email: session.user.email, nombre: session.user.user_metadata?.nombre ?? "Organizador", rol: "organizador" });
        } else {
          supabase.auth.signOut();
          setUser(null);
        }
      } else {
        setUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const login = async (email: string, password: string): Promise<string | null> => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? error.message : null;
  };

  const registrar = async (nombre: string, email: string, password: string): Promise<string | null> => {
    if (!esOrganizadorInstitucional(email)) {
      return "Debes usar un correo institucional de Nova Universitas";
    }
    const nombreValidado = nombrePersonaSchema.safeParse(nombre);
    if (!nombreValidado.success) {
      return nombreValidado.error.issues[0]?.message ?? "Nombre inválido.";
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { nombre: nombreValidado.data },
        emailRedirectTo: `${window.location.origin}/confirmar-registro`,
      },
    });
    return error ? error.message : null;
  };

  const confirmarRegistro = async (email: string, codigo: string): Promise<string | null> => {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token: codigo,
      type: "signup",
    });
    return error ? error.message : null;
  };

  const reenviarCodigoRegistro = async (email: string): Promise<string | null> => {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
    });
    return error ? error.message : null;
  };

  const solicitarRecuperacion = async (email: string): Promise<string | null> => {
    if (!esOrganizadorInstitucional(email)) {
      return "Debes usar un correo institucional de Nova Universitas";
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/restablecer-password`,
    });
    return error ? error.message : null;
  };

  const verificarCodigoRecuperacion = async (email: string, codigo: string): Promise<string | null> => {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token: codigo,
      type: "recovery",
    });
    return error ? error.message : null;
  };

  const cambiarPassword = async (password: string): Promise<string | null> => {
    const { error } = await supabase.auth.updateUser({ password });
    return error ? error.message : null;
  };

    const accesoJuez = async (codigo: string): Promise<string | null> => {
    const { data, error } = await supabase.rpc("acceso_juez", { codigo_input: codigo });
    if (error) return error.message;
    if (data?.error) return data.error;

    // Aquí agregamos el torneo_id al objeto del usuario
    setUser({
      id: data.id,
      nombre: data.nombre,
      rol: "juez",
      torneo_id: data.torneo_id, // <-- AGREGA ESTA LÍNEA
    });
    return null;
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      login,
      registrar,
      confirmarRegistro,
      reenviarCodigoRegistro,
      solicitarRecuperacion,
      verificarCodigoRecuperacion,
      cambiarPassword,
      accesoJuez,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
};