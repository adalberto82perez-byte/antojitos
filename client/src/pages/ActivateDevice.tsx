import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { useLocation } from "wouter";
import AuthAccess from "@/components/AuthAccess";
import { consumeDeviceActivation, getSupabaseClient, refreshCloudSnapshot } from "@/lib/cloud/supabase";

export default function ActivateDevice() {
  const [, setLocation] = useLocation();
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const attempted = useRef(false);

  const activate = useCallback(async (activeSession: Session | null) => {
    setSession(activeSession);
    if (!activeSession || activeSession.user.user_metadata?.must_change_password === true || !token || attempted.current) return;
    attempted.current = true;
    setBusy(true);
    setError("");
    try {
      await consumeDeviceActivation(token);
      await refreshCloudSnapshot(activeSession.user);
      setMessage("Equipo activado correctamente. El menú está guardado para operar sin conexión.");
      window.setTimeout(() => setLocation("/"), 1200);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo activar este equipo.");
      attempted.current = false;
    } finally {
      setBusy(false);
    }
  }, [setLocation, token]);
  const handleAccessSession = useCallback((next: Session | null) => { void activate(next); }, [activate]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let live = true;
    void supabase.auth.getSession().then(({ data }) => { if (live) void activate(data.session); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { if (live) void activate(next); });
    return () => { live = false; listener.subscription.unsubscribe(); };
  }, [activate]);

  return <main className="auth-page"><section className="auth-card">
    <div className="auth-card-heading"><span className="brand-mark">📲</span><div><small>ANTOJITOS POS</small><h1>Activar equipo</h1><p>Vincula esta caja al negocio autorizado por el administrador.</p></div></div>
    {!token && <div className="auth-error" role="alert">Esta URL de activación no contiene un código válido. Solicita un nuevo QR al administrador.</div>}
    {error && <div className="auth-error" role="alert">{error}</div>}
    {message && <div className="auth-success" role="status">{message}</div>}
    {busy && <p className="auth-muted">Validando QR y descargando el negocio…</p>}
    {(!session || session.user.user_metadata?.must_change_password === true) && token && <AuthAccess session={session} onSession={handleAccessSession} accessHref={`/activate?token=${encodeURIComponent(token)}`}/>}
    <a className="auth-admin-link" href="/">Volver al POS</a>
  </section></main>;
}
