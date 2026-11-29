import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/cloud/supabase";

type AuthAccessProps = {
  session: Session | null;
  onSession: (session: Session | null) => void;
  onReady?: () => void;
  accessHref?: string;
};

export default function AuthAccess({ session, onSession, onReady, accessHref = "/superadmin" }: AuthAccessProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      onReady?.();
      return;
    }
    let active = true;
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError(sessionError.message);
      onSession(data.session);
      setLoading(false);
      onReady?.();
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) onSession(nextSession);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [onReady, onSession]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado. Revisa la URL y la clave pública en la configuración del proyecto.");
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) throw signInError;
      if (!data.session) throw new Error("No se pudo iniciar la sesión.");
      setPassword("");
      onSession(data.session);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo iniciar sesión. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  const user: User | undefined = session?.user;
  return <section className="auth-card">
    <div className="auth-card-heading"><span className="brand-mark">🍽️</span><div><small>ANTOJITOS POS</small><h1>{user ? "Sesión iniciada" : "Acceso seguro"}</h1><p>{user?.email ?? "Ingresa con la cuenta que te fue proporcionada."}</p></div></div>
    {loading ? <p className="auth-muted">Restaurando sesión…</p> : user ? <div className="auth-session"><p>Tu sesión de Supabase está activa.</p><a className="primary-btn" href={accessHref}>Continuar al panel</a></div> : <form onSubmit={submit}>
      <label className="field-label">Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} placeholder="nombre@ejemplo.com"/></label>
      <label className="field-label">Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} placeholder="Tu contraseña"/></label>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? "Verificando…" : "Iniciar sesión"}</button>
      <p className="auth-muted">El registro público está deshabilitado. Solicita acceso al administrador de tu organización.</p>
    </form>}
    <a className="auth-admin-link" href="/superadmin">Acceso al panel superadministrativo</a>
  </section>;
}
