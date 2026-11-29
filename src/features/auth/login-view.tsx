"use client";

import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Eye, EyeOff } from "lucide-react";
import { NexoLogo, NexoMark, APP_NAME } from "@/components/brand/nexo-logo";
import { loginSchema, type LoginInput } from "@/lib/schemas";

export function LoginView() {
  const router = useRouter();
  const [showPwd, setShowPwd] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    setSubmitting(true);
    const res = await signIn("credentials", {
      email: values.email,
      password: values.password,
      redirect: false,
    });
    setSubmitting(false);
    if (res?.error) {
      setServerError(
        res.error === "LOCKED"
          ? "Demasiados intentos fallidos. Por seguridad, la cuenta queda bloqueada 15 minutos. Si lo necesitas antes, pide a un/a administrador/a que restablezca tu contraseña."
          : "Email o contraseña incorrectos.",
      );
      return;
    }
    router.refresh();
  }

  return (
    <div className="min-h-screen flex">
      {/* Panel de marca (solo en pantallas anchas): verde de la app, logo y
          una red de puntos muy suave de fondo. */}
      <div className="relative hidden w-[40%] max-w-[560px] overflow-hidden bg-[#234640] p-14 text-white lg:flex lg:flex-col">
        <div className="relative z-10 flex items-center gap-3">
          <NexoMark className="h-9 w-9" />
          <span className="text-[26px] font-bold tracking-tight">{APP_NAME}</span>
        </div>
        <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 520 800" preserveAspectRatio="xMidYMax slice">
          <path d="M80 560L170 500L260 590L330 520L420 610M170 500L120 660M260 590L380 690M330 520L460 470" stroke="#fff" strokeOpacity=".14" strokeWidth="1.5" fill="none" />
          {[[80, 560, 4, 0.25], [170, 500, 3, 0.2], [260, 590, 5, 0.18], [330, 520, 3, 0.22], [420, 610, 4, 0.15], [120, 660, 3, 0.2], [380, 690, 4, 0.18], [460, 470, 3, 0.16]].map(([x, y, r, o]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#fff" fillOpacity={o} />
          ))}
        </svg>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center bg-background px-6 py-10">
        {/* En móvil, la marca va encima del formulario. */}
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <NexoLogo size={36} />
          <span className="text-xl font-bold tracking-tight">{APP_NAME}</span>
        </div>
        <div className="w-full max-w-[360px] space-y-6">
          <h1 className="text-2xl font-bold tracking-tight">Iniciar sesión</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="nombre@centro.es"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "email-error" : undefined}
            {...register("email")}
          />
          {errors.email && (
            <p id="email-error" className="text-xs text-destructive" role="alert">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Contraseña</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPwd ? "text" : "password"}
              autoComplete="current-password"
              className="pr-10"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-error" : undefined}
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
              aria-label={showPwd ? "Ocultar contraseña" : "Mostrar contraseña"}
            >
              {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {errors.password && (
            <p id="password-error" className="text-xs text-destructive" role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        {serverError && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}

        <Button type="submit" className="h-11 w-full text-[15px]" disabled={submitting}>
          {submitting ? "Entrando…" : "Entrar"}
        </Button>
      </form>
          <p className="text-xs text-muted-foreground">
            ¿Has olvidado tu contraseña? Pide a la persona administradora de Nexo que la restablezca.
          </p>
        </div>
      </div>
    </div>
  );
}
