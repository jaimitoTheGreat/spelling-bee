import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, Mail } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import { recuperarSchema, type RecuperarForm } from "../../schemas/auth";
import { LogoNova } from "../../components/LogoNova";

export function RecuperarPasswordPage() {
  const { solicitarRecuperacion } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState("");
  const [enviado, setEnviado] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RecuperarForm>({
    resolver: zodResolver(recuperarSchema),
  });

  const onSubmit = async ({ email }: RecuperarForm) => {
    setErrorMsg("");
    const error = await solicitarRecuperacion(email);
    if (error) {
      setErrorMsg(error);
      return;
    }
    sessionStorage.setItem("@spelling-bee:recuperacion-email", email);
    setEnviado(true);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--lacquer)] p-6">
      <div className="absolute -left-24 -bottom-24 h-72 w-72 rounded-full bg-[var(--gold)] opacity-[0.04] blur-3xl animate-float" />
      <div className="relative z-10 w-full max-w-md space-y-6 animate-slide-up">
        <div className="flex justify-center animate-scale-in"><LogoNova size="lg" vertical /></div>
        <div className="text-center animate-fade-in delay-100">
          <h1 className="sb-display text-3xl text-[var(--champagne)]">Recuperar contraseña</h1>
          <p className="sb-mono text-[var(--faint)] mt-2">Recibirás un código institucional</p>
        </div>

        {enviado ? (
          <div className="sb-panel p-6 space-y-4 text-center animate-scale-in" role="status">
            <p className="text-[var(--champagne)]">Revisa tu correo y escribe el código recibido.</p>
            <button className="sb-btn sb-btn-primary w-full" onClick={() => navigate("/restablecer-password")}>
              Ingresar código
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="sb-panel p-6 space-y-4 animate-slide-up delay-200">
            <label htmlFor="recuperar-email" className="sb-mono sb-faint block">Correo institucional</label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 text-[var(--faint)]" size={18} />
              <input id="recuperar-email" type="email" {...register("email")} className="sb-input w-full pl-10" style={{ paddingLeft: "2.5rem" }} />
            </div>
            {errors.email && <p role="alert" className="text-xs text-[var(--vermilion)]">{errors.email.message}</p>}
            {errorMsg && <p role="alert" className="text-sm text-[var(--vermilion)]">{errorMsg}</p>}
            <button type="submit" disabled={isSubmitting} className="sb-btn sb-btn-primary w-full">
              {isSubmitting ? "Enviando..." : "Enviar código"}
            </button>
          </form>
        )}

        <Link to="/login" className="sb-link flex items-center justify-center gap-2"><ArrowLeft size={16} /> Volver al inicio de sesión</Link>
      </div>
    </div>
  );
}
