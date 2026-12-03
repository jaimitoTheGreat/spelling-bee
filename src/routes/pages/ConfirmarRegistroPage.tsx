import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, Link } from "react-router";
import { ArrowLeft, KeyRound } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import { codigoSchema, type CodigoForm } from "../../schemas/auth";
import { LogoNova } from "../../components/LogoNova";

export function ConfirmarRegistroPage() {
  const { confirmarRegistro, reenviarCodigoRegistro } = useAuth();
  const navigate = useNavigate();
  const email = sessionStorage.getItem("@spelling-bee:registro-email") ?? "";
  const [errorMsg, setErrorMsg] = useState("");
  const [mensaje, setMensaje] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<CodigoForm>({
    resolver: zodResolver(codigoSchema),
  });

  const onSubmit = async ({ codigo }: CodigoForm) => {
    setErrorMsg("");
    if (!email) {
      setErrorMsg("Vuelve al registro para iniciar el proceso.");
      return;
    }
    const error = await confirmarRegistro(email, codigo);
    if (error) {
      setErrorMsg(error);
    } else {
      sessionStorage.removeItem("@spelling-bee:registro-email");
      navigate("/torneos");
    }
  };

  const reenviar = async () => {
    setErrorMsg("");
    setMensaje("");
    if (!email) {
      setErrorMsg("Vuelve al registro para iniciar el proceso.");
      return;
    }
    const error = await reenviarCodigoRegistro(email);
    if (error) setErrorMsg(error);
    else setMensaje("Se envió un código nuevo.");
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--lacquer)] p-6">
      <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[var(--patina)] opacity-[0.04] blur-3xl animate-float" />
      <div className="relative z-10 w-full max-w-md space-y-6 animate-slide-up">
        <div className="flex justify-center animate-scale-in"><LogoNova size="lg" vertical /></div>
        <div className="text-center animate-fade-in delay-100">
          <h1 className="sb-display text-3xl text-[var(--champagne)]">Confirmar registro</h1>
          <p className="sb-mono text-[var(--faint)] mt-2">{email || "Correo no disponible"}</p>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="sb-panel p-6 space-y-4 animate-slide-up delay-200">
          <label htmlFor="codigo-registro" className="sb-mono sb-faint block">Código de 6 dígitos</label>
          <div className="relative">
            <KeyRound className="absolute left-3 top-3 text-[var(--faint)]" size={18} />
            <input id="codigo-registro" inputMode="numeric" maxLength={6} {...register("codigo")} className="sb-input w-full pl-10 text-center text-xl tracking-[0.5em]" style={{ paddingLeft: "2.5rem" }} />
          </div>
          {errors.codigo && <p role="alert" className="text-xs text-[var(--vermilion)]">{errors.codigo.message}</p>}
          {errorMsg && <p role="alert" className="text-sm text-[var(--vermilion)]">{errorMsg}</p>}
          {mensaje && <p role="status" className="text-sm text-[var(--patina)]">{mensaje}</p>}
          <button type="submit" disabled={isSubmitting} className="sb-btn sb-btn-primary w-full">
            {isSubmitting ? "Confirmando..." : "Confirmar cuenta"}
          </button>
          <button type="button" onClick={reenviar} className="sb-btn sb-btn-secondary w-full">Reenviar código</button>
        </form>
        <Link to="/registro" className="sb-link flex items-center justify-center gap-2"><ArrowLeft size={16} /> Volver al registro</Link>
      </div>
    </div>
  );
}
