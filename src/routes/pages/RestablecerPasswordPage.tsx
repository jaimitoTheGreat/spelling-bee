import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, Link } from "react-router";
import { ArrowLeft, KeyRound, Lock } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import { codigoSchema, nuevaPasswordSchema, type CodigoForm, type NuevaPasswordForm } from "../../schemas/auth";
import { LogoNova } from "../../components/LogoNova";

export function RestablecerPasswordPage() {
  const { verificarCodigoRecuperacion, cambiarPassword } = useAuth();
  const navigate = useNavigate();
  const email = sessionStorage.getItem("@spelling-bee:recuperacion-email") ?? "";
  const [codigoVerificado, setCodigoVerificado] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const codigoForm = useForm<CodigoForm>({ resolver: zodResolver(codigoSchema) });
  const passwordForm = useForm<NuevaPasswordForm>({ resolver: zodResolver(nuevaPasswordSchema) });

  const verificar = async ({ codigo }: CodigoForm) => {
    setErrorMsg("");
    if (!email) {
      setErrorMsg("Solicita primero un código de recuperación.");
      return;
    }
    const error = await verificarCodigoRecuperacion(email, codigo);
    if (error) setErrorMsg(error);
    else setCodigoVerificado(true);
  };

  const actualizar = async ({ password }: NuevaPasswordForm) => {
    setErrorMsg("");
    const error = await cambiarPassword(password);
    if (error) {
      setErrorMsg(error);
      return;
    }
    sessionStorage.removeItem("@spelling-bee:recuperacion-email");
    navigate("/login");
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--lacquer)] p-6">
      <div className="absolute -right-28 -bottom-28 h-80 w-80 rounded-full bg-[var(--gold)] opacity-[0.04] blur-3xl animate-float" />
      <div className="relative z-10 w-full max-w-md space-y-6 animate-slide-up">
        <div className="flex justify-center animate-scale-in"><LogoNova size="lg" vertical /></div>
        <div className="text-center animate-fade-in delay-100">
          <h1 className="sb-display text-3xl text-[var(--champagne)]">Restablecer contraseña</h1>
          <p className="sb-mono text-[var(--faint)] mt-2">{email || "Solicita primero un código"}</p>
        </div>

        {!codigoVerificado ? (
          <form onSubmit={codigoForm.handleSubmit(verificar)} className="sb-panel p-6 space-y-4 animate-slide-up delay-200">
            <label htmlFor="codigo-recuperacion" className="sb-mono sb-faint block">Código de 6 dígitos</label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-3 text-[var(--faint)]" size={18} />
              <input id="codigo-recuperacion" inputMode="numeric" maxLength={6} {...codigoForm.register("codigo")} className="sb-input w-full pl-10 text-center text-xl tracking-[0.5em]" style={{ paddingLeft: "2.5rem" }} />
            </div>
            {codigoForm.formState.errors.codigo && <p role="alert" className="text-xs text-[var(--vermilion)]">{codigoForm.formState.errors.codigo.message}</p>}
            {errorMsg && <p role="alert" className="text-sm text-[var(--vermilion)]">{errorMsg}</p>}
            <button type="submit" disabled={codigoForm.formState.isSubmitting} className="sb-btn sb-btn-primary w-full">
              {codigoForm.formState.isSubmitting ? "Verificando..." : "Verificar código"}
            </button>
          </form>
        ) : (
          <form onSubmit={passwordForm.handleSubmit(actualizar)} className="sb-panel p-6 space-y-4 animate-slide-up delay-200">
            <div>
              <label htmlFor="nueva-password" className="sb-mono sb-faint block mb-2">Nueva contraseña</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 text-[var(--faint)]" size={18} />
                <input id="nueva-password" type="password" {...passwordForm.register("password")} className="sb-input w-full pl-10" style={{ paddingLeft: "2.5rem" }} />
              </div>
              {passwordForm.formState.errors.password && <p role="alert" className="text-xs text-[var(--vermilion)]">{passwordForm.formState.errors.password.message}</p>}
            </div>
            <div>
              <label htmlFor="confirmar-nueva-password" className="sb-mono sb-faint block mb-2">Confirmar contraseña</label>
              <input id="confirmar-nueva-password" type="password" {...passwordForm.register("confirmarPassword")} className="sb-input w-full" />
              {passwordForm.formState.errors.confirmarPassword && <p role="alert" className="text-xs text-[var(--vermilion)]">{passwordForm.formState.errors.confirmarPassword.message}</p>}
            </div>
            {errorMsg && <p role="alert" className="text-sm text-[var(--vermilion)]">{errorMsg}</p>}
            <button type="submit" disabled={passwordForm.formState.isSubmitting} className="sb-btn sb-btn-primary w-full">
              {passwordForm.formState.isSubmitting ? "Guardando..." : "Guardar contraseña"}
            </button>
          </form>
        )}

        <Link to="/login" className="sb-link flex items-center justify-center gap-2"><ArrowLeft size={16} /> Volver</Link>
      </div>
    </div>
  );
}
