import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Link } from "wouter";
import Home from "@/pages/Home";
import AuthAccess from "@/components/AuthAccess";
import { clearCachedIdentity, DeviceAuthorizationError, getSupabaseClient, isSupabaseConfigured, readCachedIdentity, refreshCloudSnapshot, signOut, syncPendingSales, type CachedCloudIdentity } from "@/lib/cloud/supabase";

function isNetworkFailure(error: unknown): boolean {
  const value = error as { name?: string; status?: number; message?: string };
  return value?.status === 0 || value?.name === "TypeError" || value?.name === "TimeoutError" || /network|fetch|offline|failed to connect|timeout|tiempo de espera/i.test(value?.message ?? "");
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new DOMException("Tiempo de espera agotado al conectar con Supabase", "TimeoutError")),
      milliseconds
    );
    promise.then(
      value => { window.clearTimeout(timeout); resolve(value); },
      error => { window.clearTimeout(timeout); reject(error); }
    );
  });
}

export default function CloudPOSGate() {
  const configured = isSupabaseConfigured();
  const [session, setSession] = useState<Session | null>(null);
  // The cached authorization is the fast offline boot path. Supabase auth is
  // restored after the POS is already usable instead of blocking the cashier
  // on a slow getSession() call after Android wakes Chrome.
  const [identity, setIdentity] = useState<CachedCloudIdentity | null>(() =>
    readCachedIdentity()
  );
  const [loading, setLoading] = useState(configured && !readCachedIdentity());
  const [error, setError] = useState("");
  const [deviceBlocked, setDeviceBlocked] = useState(false);

  const acceptSession = useCallback(async (nextSession: Session | null) => {
    setSession(nextSession);
    setError("");
    setDeviceBlocked(false);
    if (!nextSession) {
      setIdentity(null);
      setLoading(false);
      return;
    }
    if (nextSession.user.user_metadata?.must_change_password === true) {
      setIdentity(null);
      setLoading(false);
      return;
    }
    const cached = readCachedIdentity(nextSession.user.id);
    if (cached) {
      // The session and last authorized business are already local. Do not
      // keep the POS locked behind a slow network refresh after screen lock.
      setIdentity(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      if (navigator.onLine) {
        try {
          const fresh = await withTimeout(refreshCloudSnapshot(nextSession.user), 10000);
          setIdentity(fresh);
          setDeviceBlocked(false);
        } catch (caught) {
          if (cached && isNetworkFailure(caught)) setIdentity(cached);
          else throw caught;
        }
      } else if (cached) {
        setIdentity(cached);
      } else {
        throw new Error("Este equipo aún no ha iniciado sesión y descargado su negocio estando conectado.");
      }
    } catch (caught) {
      setIdentity(null);
      if (caught instanceof DeviceAuthorizationError) {
        clearCachedIdentity();
        setDeviceBlocked(true);
      }
      setError(caught instanceof Error ? caught.message : "No se pudo recuperar el acceso al negocio.");
    } finally {
      setLoading(false);
    }
  }, []);
  const handleAccessSession = useCallback((next: Session | null) => { void acceptSession(next); }, [acceptSession]);

  useEffect(() => {
    if (!configured) { setLoading(false); return; }
    const supabase = getSupabaseClient();
    if (!supabase) { setLoading(false); return; }
    let active = true;
    void withTimeout(supabase.auth.getSession(), 8000)
      .then(({ data }) => {
        if (!active) return;
        if (data.session) void acceptSession(data.session);
        else if (!readCachedIdentity()) {
          setLoading(false);
        }
      })
      .catch(caught => {
        if (!active) return;
        // A cached identity is enough to keep the local POS usable while the
        // network/auth session is unavailable. Do not replace the fast local
        // screen with an 8-second error after Android resumes.
        if (!readCachedIdentity())
          setError(caught instanceof Error ? caught.message : "No se pudo restaurar la sesión; vuelve a intentarlo.");
        setLoading(false);
      });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        void acceptSession(null);
      } else if (nextSession) {
        void acceptSession(nextSession);
      }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [configured, acceptSession]);

  useEffect(() => {
    if (!identity || !session) return;
    const user = session.user;
    let running = false;
    const sync = () => {
      if (!navigator.onLine || running) return;
      running = true;
      void (async () => {
        try {
          const fresh = await refreshCloudSnapshot(user);
          setIdentity(fresh);
          setDeviceBlocked(false);
          await syncPendingSales(fresh.userId, fresh.access.map((entry) => entry.businessId));
        } catch (caught) {
          if (caught instanceof DeviceAuthorizationError) {
            clearCachedIdentity();
            setIdentity(null);
            setDeviceBlocked(true);
            setError(caught.message);
          } else if (!isNetworkFailure(caught)) setError(caught instanceof Error ? caught.message : "Supabase rechazó la sesión o el acceso al negocio.");
        } finally {
          running = false;
        }
      })();
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("antojitos:refresh-cloud", sync);
    const refreshTimer = window.setInterval(sync, 30_000);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("antojitos:refresh-cloud", sync);
      window.clearInterval(refreshTimer);
    };
  }, [session?.user.id, identity?.access.map((entry) => entry.businessId).join(",")]);

  if (!configured) return import.meta.env.DEV ? <Home /> : <main className="auth-page"><section className="notice-box warning"><b>Acceso no disponible</b><p>La aplicación no tiene configurada la autenticación de Supabase. No se permite usar la caja ni administrar datos en este despliegue.</p></section><p className="auth-pos-link"><Link href="/superadmin">Abrir superadministración</Link></p></main>;
  if (loading) return <div className="loading-screen"><span className="brand-mark">🍔</span><b>Verificando sesión y negocio…</b></div>;
  if (deviceBlocked && session) return <main className="auth-page"><section className="notice-box warning"><b>Acceso detenido: dispositivo no autorizado</b><p>El usuario y contraseña son correctos, pero este dispositivo no tiene permiso para este negocio. El permiso se comprueba antes de descargar menú, ventas o abrir la caja.</p><p>La autorización se vincula a este navegador y al negocio al activar un QR. Para cambiar de equipo, el administrador debe revocar el anterior o aumentar el cupo y emitir un QR nuevo; abre ese QR en este dispositivo.</p></section></main>;
  if (!identity) return <main className="auth-page">
    {error && <div className="auth-error" role="alert">{error}</div>}
    {session && <section className="notice-box warning"><b>Cuenta sin negocio asignado</b><p>La cuenta está autenticada, pero no tiene una membresía activa. Si eres administradora de plataforma, entra al panel global para crear negocios o solicitar el alta inicial.</p></section>}
    <AuthAccess session={session} onSession={handleAccessSession} accessHref="/"/>
    <p className="auth-pos-link"><Link href="/superadmin">Abrir superadministración</Link></p>
  </main>;

  return <Home cloudIdentity={identity} onCloudSignOut={async () => { await signOut(); setSession(null); setIdentity(null); }}/>
}
