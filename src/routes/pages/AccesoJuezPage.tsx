import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, Link } from "react-router";
import { accesoJuezSchema, type AccesoJuezForm } from "../../schemas/auth";
import { useAuth } from "../../auth/AuthContext";
import { useState } from "react";
import { LogoNova } from "../../components/LogoNova";
import { KeyRound, ArrowLeft, ArrowRight } from "lucide-react";

export function AccesoJuezPage() {
  const { accesoJuez } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState("");

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<AccesoJuezForm>({
    resolver: zodResolver(accesoJuezSchema),
  });

  const onSubmit = async (data: AccesoJuezForm) => {
    setErrorMsg("");
    const error = await accesoJuez(data.codigo);
    if (error) {
      setErrorMsg(error);
    } else {
      navigate("/juez");
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center p-6 overflow-hidden bg-[var(--lacquer)]">
      
      {/* Fondo animado (Burbujas verdigris y doradas) */}
      <div className="absolute top-[10%] right-[-5%] w-[40vw] h-[40vw] rounded-full bg-[var(--patina)] opacity-[0.03] blur-3xl animate-float" />
      <div className="absolute bottom-[-10%] left-[-5%] w-[30vw] h-[30vw] rounded-full bg-[var(--gold)] opacity-[0.03] blur-3xl animate-float delay-300" />

      <div className="w-full max-w-md space-y-8 z-10 animate-slide-up">
        
        {/* Logo animado */}
        <div className="flex justify-center animate-scale-in">
          <LogoNova size="lg" vertical={true} />
        </div>

        <div className="text-center delay-100 animate-fade-in opacity-0">
          <h2 className="sb-display text-3xl text-[var(--champagne)]">Acceso Juez</h2>
          <p className="sb-mono text-[var(--faint)] mt-2">Ingresa tu código único de evaluación</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="sb-panel p-8 space-y-6 delay-200 animate-slide-up opacity-0 bg-[var(--raised)]/80 backdrop-blur-sm border border-[var(--rule-gold)]/30 shadow-xl">
          
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--faint)] group-focus-within:text-[var(--patina)] transition-colors">
              <KeyRound size={20} />
            </div>
            <label htmlFor="judge-code" className="sr-only">Código único de evaluación</label>
            <input
              id="judge-code"
              {...register("codigo")}
              aria-invalid={Boolean(errors.codigo)}
              aria-describedby={errors.codigo ? "judge-code-error" : undefined}
              className="sb-input w-full uppercase tracking-widest text-lg text-center font-bold"
              style={{ paddingLeft: "2.75rem" }}
              placeholder="SB-XXXX"
              maxLength={7}
              autoComplete="off"
            />
            {errors.codigo && (
              <p id="judge-code-error" role="alert" className="text-xs text-[var(--vermilion)] mt-2 animate-fade-in text-center">
                {errors.codigo.message}
              </p>
            )}
          </div>

          {errorMsg && (
            <div role="alert" className="bg-[var(--vermilion)]/10 border border-[var(--vermilion)]/50 p-3 rounded text-sm text-[var(--vermilion)] text-center animate-slide-down">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="sb-btn sb-btn-primary w-full h-12 text-base group relative overflow-hidden"
          >
            <span className="relative z-10 flex items-center justify-center gap-2">
              {isSubmitting ? "Validando código..." : "Entrar al Panel"}
              {!isSubmitting && <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />}
            </span>
          </button>
        </form>

        <div className="text-center delay-300 animate-fade-in opacity-0">
          <Link to="/login" className="sb-link text-sm inline-flex items-center gap-2 hover:text-[var(--gold)] transition-colors">
            <ArrowLeft size={14} /> Volver al acceso del organizador
          </Link>
        </div>

      </div>
    </div>
  );
}