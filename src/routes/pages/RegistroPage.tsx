import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, ArrowRight, Lock, Mail, User } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import { registroSchema, type RegistroForm } from "../../schemas/auth";
import { LogoNova } from "../../components/LogoNova";

export function RegistroPage() {
  const { registrar } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState("");
  const [exito, setExito] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RegistroForm>({
    resolver: zodResolver(registroSchema),
  });

  const onSubmit = async (datos: RegistroForm) => {
    setErrorMsg("");
    const error = await registrar(datos.nombre, datos.email, datos.password);
    if (error) {
      setErrorMsg(error);
      return;
    }
    sessionStorage.setItem("@spelling-bee:registro-email", datos.email);
    setExito(true);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--lacquer)] p-6">
      <div className="absolute -left-28 -top-28 h-72 w-72 rounded-full bg-[var(--gold)] opacity-[0.04] blur-3xl animate-float" />
      <div className="absolute -bottom-32 -right-24 h-80 w-80 rounded-full bg-[var(--patina)] opacity-[0.04] blur-3xl animate-float delay-300" />
      <div className="relative z-10 w-full max-w-md space-y-6 animate-slide-up">
        <div className="flex justify-center animate-scale-in"><LogoNova size="lg" vertical /></div>
        <div className="text-center animate-fade-in delay-100">
          <h1 className="sb-display text-3xl text-[var(--champagne)]">Crear cuenta organizadora</h1>
          <p className="sb-mono text-[var(--faint)] mt-2">Registro con correo institucional</p>
        </div>

        {exito ? (
          <div className="sb-panel p-6 text-center space-y-4 animate-scale-in" role="status">
            <p className="text-[var(--champagne)]">Te enviamos un código de 6 dígitos a tu correo.</p>
            <button className="sb-btn sb-btn-primary w-full" onClick={() => navigate("/confirmar-registro")}>
              Ingresar código
              <ArrowRight size={18} className="ml-2" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="sb-panel p-6 space-y-4 animate-slide-up delay-200">
            <div>
              <label htmlFor="registro-nombre" className="sb-mono sb-faint block mb-2">Nombre</label>
              <div className="relative">
                <User className="absolute left-3 top-3 text-[var(--faint)]" size={18} />
                <input id="registro-nombre" {...register("nombre")} className="sb-input w-full pl-10" style={{ paddingLeft: "2.5rem" }} />
              </div>
              {errors.nombre && <p role="alert" className="text-xs text-[var(--vermilion)] mt-1">{errors.nombre.message}</p>}
            </div>

            <div>
              <label htmlFor="registro-email" className="sb-mono sb-faint block mb-2">Correo institucional</label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 text-[var(--faint)]" size={18} />
                <input id="registro-email" type="email" {...register("email")} className="sb-input w-full pl-10" style={{ paddingLeft: "2.5rem" }} />
              </div>
              {errors.email && <p role="alert" className="text-xs text-[var(--vermilion)] mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="registro-password" className="sb-mono sb-faint block mb-2">Contraseña</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 text-[var(--faint)]" size={18} />
                <input id="registro-password" type="password" {...register("password")} className="sb-input w-full pl-10" style={{ paddingLeft: "2.5rem" }} />
              </div>
              {errors.password && <p role="alert" className="text-xs text-[var(--vermilion)] mt-1">{errors.password.message}</p>}
            </div>

            <div>
              <label htmlFor="registro-confirmar" className="sb-mono sb-faint block mb-2">Confirmar contraseña</label>
              <input id="registro-confirmar" type="password" {...register("confirmarPassword")} className="sb-input w-full" />
              {errors.confirmarPassword && <p role="alert" className="text-xs text-[var(--vermilion)] mt-1">{errors.confirmarPassword.message}</p>}
            </div>

            {errorMsg && <p role="alert" className="text-sm text-[var(--vermilion)] text-center">{errorMsg}</p>}

            <button type="submit" disabled={isSubmitting} className="sb-btn sb-btn-primary w-full">
              {isSubmitting ? "Creando cuenta..." : "Crear cuenta"}
            </button>
          </form>
        )}

        <Link to="/login" className="sb-link flex items-center justify-center gap-2">
          <ArrowLeft size={16} /> Volver al inicio de sesión
        </Link>
      </div>
    </div>
  );
}
