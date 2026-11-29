import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/cloud/supabase";

type AuthAccessProps = {
  session: Session | null;
  onSession: (session: Session | null) => void;
  onReady?: () => void;
  accessHref?: string;
};

function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new DOMException("Se agotó el tiempo al restaurar la sesión", "TimeoutError")),
      milliseconds
    );
    promise.then(
      value => { window.clearTimeout(timeout); resolve(value); },
      error => { window.clearTimeout(timeout); reject(error); }
    );
  });
}

export default function AuthAccess({ session, onSession, onReady, accessHref = "/superadmin" }: AuthAccessProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(() => new URLSearchParams(window.location.search).get("passwordReset") === "true");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      onReady?.();
      return;
    }
    let active = true;
    void withTimeout(supabase.auth.getSession(), 8000)
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) setError(sessionError.message);
        onSession(data.session);
        setLoading(false);
        onReady?.();
      })
      .catch(caught => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : "No se pudo restaurar la sesión; intenta de nuevo.");
        setLoading(false);
        onReady?.();
      });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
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
      const identifier = email.trim();
      const credentials = identifier.includes("@")
        ? { email: identifier }
        : identifier.startsWith("+")
          ? { phone: identifier.replace(/[\s()-]/g, "") }
          : { email: `${identifier.toLowerCase()}@usuarios.antojitos.invalid` };
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ ...credentials, password });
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

  async function requestPasswordReset() {
    setError(""); setNotice(""); setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      if (!email.trim()) throw new Error("Escribe primero tu correo electrónico.");
      const redirectTo = new URL("/superadmin", window.location.origin);
      redirectTo.searchParams.set("passwordReset", "true");
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectTo.toString() });
      if (resetError) throw resetError;
      setNotice("Si la cuenta puede restablecer su contraseña, Supabase enviará un enlace al correo registrado. Revisa también Spam.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo solicitar el enlace.");
    } finally { setBusy(false); }
  }

  async function setRecoveredPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice("");
    if (newPassword.length < 8) { setError("La contraseña debe tener al menos 8 caracteres."); return; }
    if (newPassword !== confirmPassword) { setError("Las contraseñas no coinciden."); return; }
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setPassword(""); setNewPassword(""); setConfirmPassword("");
      setNotice("Contraseña guardada. Ya puedes continuar al panel superadministrativo.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar la contraseña.");
    } finally { setBusy(false); }
  }

  async function changeInitialPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice("");
    if (newPassword.length < 8) { setError("La contraseña debe tener al menos 8 caracteres."); return; }
    if (newPassword !== confirmPassword) { setError("Las contraseñas no coinciden."); return; }
    setBusy(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword, data: { must_change_password: false } });
      if (updateError) throw updateError;
      const { data } = await supabase.auth.getSession();
      onSession(data.session);
      setPassword(""); setNewPassword(""); setConfirmPassword("");
      setNotice("Contraseña actualizada. Ya puedes continuar.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo actualizar la contraseña.");
    } finally { setBusy(false); }
  }

  const user: User | undefined = session?.user;
  return <section className="auth-card">
    <div className="auth-card-heading"><span className="brand-mark">🍽️</span><div><small>ANTOJITOS POS</small><h1>{user ? "Sesión iniciada" : "Acceso seguro"}</h1><p>{user ? user.email ?? user.phone ?? user.user_metadata?.login_username ?? "Sesión activa" : "Ingresa con la cuenta que te fue proporcionada."}</p></div></div>
    {loading ? <p className="auth-muted">Restaurando sesión…</p> : recoveryMode && user ? <form onSubmit={setRecoveredPassword}>
      <p className="auth-muted">Elige una contraseña nueva para tu cuenta.</p>
      <label className="field-label">Nueva contraseña<input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder="Mínimo 8 caracteres"/></label>
      <label className="field-label">Confirmar contraseña<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="Repite la contraseña"/></label>
      {error && <div className="auth-error" role="alert">{error}</div>}{notice && <div className="auth-success" role="status">{notice}</div>}
      {notice ? <a className="primary-btn" href={accessHref}>Continuar al panel</a> : <button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar contraseña"}</button>}
    </form> : recoveryMode ? <div><p className="auth-muted">No se detectó una sesión válida del enlace. Solicita otro enlace de recuperación.</p><label className="field-label">Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} placeholder="nombre@ejemplo.com"/></label>{error && <div className="auth-error" role="alert">{error}</div>}{notice && <div className="auth-success" role="status">{notice}</div>}<button className="primary-btn auth-submit" type="button" onClick={() => void requestPasswordReset()} disabled={busy}>{busy ? "Enviando…" : "Enviar otro enlace"}</button></div> : user?.user_metadata?.must_change_password === true ? <form onSubmit={changeInitialPassword}>
      <p className="auth-muted">Esta es una contraseña temporal. Cámbiala antes de continuar.</p>
      <label className="field-label">Nueva contraseña<input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder="Mínimo 8 caracteres"/></label>
      <label className="field-label">Confirmar contraseña<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="Repite la contraseña"/></label>
      {error && <div className="auth-error" role="alert">{error}</div>}{notice && <div className="auth-success" role="status">{notice}</div>}
      {notice ? <a className="primary-btn" href={accessHref}>Continuar</a> : <button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? "Guardando…" : "Cambiar contraseña"}</button>}
    </form> : user ? <div className="auth-session"><p>Tu sesión de Supabase está activa.</p><a className="primary-btn" href={accessHref}>Continuar al panel</a></div> : <form onSubmit={submit}>
      <label className="field-label">Correo, usuario o teléfono<input type="text" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} placeholder="correo@ejemplo.com, usuario o +52…"/></label>
      <label className="field-label">Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} placeholder="Tu contraseña"/></label>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {notice && <div className="auth-success" role="status">{notice}</div>}
      <button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? "Verificando…" : "Iniciar sesión"}</button>
      <button className="text-button" type="button" onClick={() => void requestPasswordReset()} disabled={busy}>{busy ? "Enviando…" : "Olvidé mi contraseña o venció mi invitación"}</button>
      <p className="auth-muted">El registro público está deshabilitado. Solicita acceso al administrador de tu organización.</p>
    </form>}
    <a className="auth-admin-link" href="/superadmin">Acceso al panel superadministrativo</a>
  </section>;
}
