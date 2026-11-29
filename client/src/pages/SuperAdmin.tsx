import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Link, useLocation } from "wouter";
import AuthAccess from "@/components/AuthAccess";
import { getSupabaseClient, isDesignatedPlatformAdmin } from "@/lib/cloud/supabase";

type BusinessRow = { id: string; name: string; subtitle: string; ticket_footer: string; currency: string; logo: string; phone: string; device_limit: number; created_at: string };
type BusinessDraft = { name: string; subtitle: string; ticket_footer: string; currency: string; logo: string; phone: string; device_limit: number };
const initialDraft: BusinessDraft = { name: "", subtitle: "", ticket_footer: "¡Gracias por su compra!", currency: "MXN", logo: "🏪", phone: "", device_limit: 1 };

type LoginProps = { onSession: (session: Session | null) => void };
function LoginPage({ onSession }: LoginProps) {
  const [session, setSession] = useState<Session | null>(null);
  const updateSession = useCallback((next: Session | null) => { setSession(next); onSession(next); }, [onSession]);
  return <main className="auth-page"><AuthAccess session={session} onSession={updateSession} accessHref="/superadmin"/><p className="auth-pos-link"><Link href="/">Volver al POS</Link></p></main>;
}

export function LoginRoute() {
  const [, setLocation] = useLocation();
  const onSession = useCallback((session: Session | null) => { if (session) setLocation("/superadmin"); }, [setLocation]);
  return <LoginPage onSession={onSession}/>;
}

export default function SuperAdmin() {
  const [session, setSession] = useState<Session | null>(null);
  const updateSession = useCallback((next: Session | null) => setSession(next), []);
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [draft, setDraft] = useState<BusinessDraft>(initialDraft);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [lastCreated, setLastCreated] = useState("");
  const [licenseDrafts, setLicenseDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const passwordResetFlow = new URLSearchParams(window.location.search).get("passwordReset") === "true";

  const loadPanel = useCallback(async (activeSession: Session | null) => {
    setChecking(true);
    setError("");
    setMessage("");
    setIsAdmin(false);
    setBusinesses([]);
    if (!activeSession?.user) { setChecking(false); return; }
    if (!isDesignatedPlatformAdmin(activeSession.user.email)) { setChecking(false); return; }
    const supabase = getSupabaseClient();
    if (!supabase) { setError("Supabase no está configurado. Revisa la URL y la clave pública."); setChecking(false); return; }
    try {
      const { data: admin, error: adminError } = await supabase.from("platform_admins").select("user_id").eq("user_id", activeSession.user.id).maybeSingle();
      if (adminError) throw adminError;
      if (!admin) { setChecking(false); return; }
      setIsAdmin(true);
      const { data, error: listError } = await supabase.from("businesses").select("id,name,subtitle,ticket_footer,currency,logo,phone,device_limit,created_at").order("created_at", { ascending: false });
      if (listError) throw listError;
      setBusinesses((data ?? []) as BusinessRow[]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo consultar el panel.");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => { void loadPanel(session); }, [session, loadPanel]);

  async function createBusiness(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.user || !isAdmin) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      const payload = { ...draft, name: draft.name.trim(), owner_user_id: session.user.id };
      const { data, error: insertError } = await supabase.from("businesses").insert(payload).select("id,name,subtitle,ticket_footer,currency,logo,phone,device_limit,created_at").single();
      if (insertError) throw insertError;
      setBusinesses(current => [data as BusinessRow, ...current]);
      setDraft(initialDraft);
      setLastCreated(data.id);
      setMessage("Negocio creado. La membresía owner se asigna mediante el trigger del esquema.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo crear el negocio.");
    } finally { setBusy(false); }
  }

  async function saveDeviceLimit(business: BusinessRow) {
    if (!session?.user || !isAdmin) return;
    const deviceLimit = Number(licenseDrafts[business.id] ?? business.device_limit);
    if (!Number.isInteger(deviceLimit) || deviceLimit < 1 || deviceLimit > 1000) {
      setError("El límite de dispositivos debe ser un número entero entre 1 y 1000.");
      return;
    }
    setBusy(true); setError(""); setMessage("");
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      const { error: updateError } = await supabase.rpc("set_platform_device_limit", {
        p_business_id: business.id,
        p_device_limit: deviceLimit,
      });
      if (updateError) throw updateError;
      setBusinesses(current => current.map(row => row.id === business.id ? { ...row, device_limit: deviceLimit } : row));
      setLicenseDrafts(current => ({ ...current, [business.id]: String(deviceLimit) }));
      setMessage(`Licencia actualizada: ${business.name} puede usar ${deviceLimit} dispositivo(s).`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo actualizar la licencia.");
    } finally { setBusy(false); }
  }

  return <main className="superadmin-page">
    <header className="superadmin-top"><Link href="/" className="brand-block"><span className="brand-mark">🍽️</span><span><h1>Antojitos POS</h1><p>Administración de plataforma</p></span></Link><nav><Link href="/">Ir al POS</Link>{session && <button className="secondary-btn" onClick={async () => { const supabase = getSupabaseClient(); if (supabase) await supabase.auth.signOut(); setSession(null); }}>Cerrar sesión</button>}</nav></header>
    {!session || passwordResetFlow || session.user.user_metadata?.must_change_password === true ? <section className="superadmin-login"><p>{passwordResetFlow ? "Define una contraseña nueva para tu cuenta." : "Inicia sesión con la cuenta que fue habilitada como superadministradora de la plataforma."}</p><AuthAccess session={session} onSession={updateSession} accessHref="/superadmin"/></section> : <section className="superadmin-content">
      <div className="superadmin-title"><div><small>CONTROL GLOBAL</small><h2>Panel superadministrativo</h2><p>Gestión global de negocios de Antojitos POS.</p></div><span className="auth-user-chip">{session.user.email}</span></div>
      {checking ? <div className="notice-box">Comprobando permisos y cargando negocios…</div> : !isAdmin ? <section className="superadmin-denied"><span>🔒</span><h2>Acceso denegado</h2><p>La cuenta autenticada no tiene permisos de superadministrador en la plataforma.</p><Link className="primary-btn" href="/">Volver al POS</Link><p className="auth-muted">Si crees que esto es un error, solicita que el administrador de plataforma habilite tu cuenta.</p></section> : <>
        {error && <div className="auth-error" role="alert">{error}</div>}{message && <div className="auth-success" role="status">{message}{lastCreated&&<p><Link href={`/admin?business=${lastCreated}`}>Abrir el panel para cargar el menú y administrar este negocio</Link></p>}</div>}
        <div className="superadmin-grid"><section className="superadmin-card"><div className="superadmin-card-heading"><div><small>DIRECTORIO GLOBAL</small><h3>Negocios</h3></div><span className="superadmin-count">{businesses.length}</span></div>{businesses.length ? <div className="business-list">{businesses.map(business => <article className="global-business" key={business.id}><span className="business-logo">{business.logo || "🏪"}</span><div><strong>{business.name}</strong><p>{business.subtitle || "Sin subtítulo"}</p><small>{business.currency} · {business.device_limit} dispositivos · {new Date(business.created_at).toLocaleDateString("es-MX")}</small><div className="new-business-row"><label className="field-label">Licencias de equipos<input aria-label={`Licencias de equipos para ${business.name}`} type="number" min="1" max="1000" value={licenseDrafts[business.id] ?? String(business.device_limit)} onChange={event => setLicenseDrafts(current => ({ ...current, [business.id]: event.target.value }))}/></label><button className="secondary-btn" disabled={busy} onClick={() => void saveDeviceLimit(business)}>Guardar cupo</button></div><Link className="text-button" href={`/admin?business=${business.id}`}>Administrar menú y equipo</Link></div></article>)}</div> : <p className="auth-muted">No hay negocios visibles en el directorio.</p>}</section>
          <section className="superadmin-card"><div className="superadmin-card-heading"><div><small>ALTA DE TENANT</small><h3>Crear negocio</h3></div></div><p className="auth-muted">El negocio quedará asociado a tu usuario autenticado como propietario. El esquema asigna la membresía owner mediante trigger.</p><form onSubmit={createBusiness}><label className="field-label">Nombre del negocio<input required maxLength={120} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Ej. Antojitos La Plaza"/></label><label className="field-label">Giro o subtítulo<input value={draft.subtitle} onChange={e => setDraft({ ...draft, subtitle: e.target.value })} placeholder="Cocina mexicana"/></label><label className="field-label">Pie de ticket<input value={draft.ticket_footer} onChange={e => setDraft({ ...draft, ticket_footer: e.target.value })}/></label><label className="field-label">Celular del negocio<input type="tel" value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} placeholder="Ej. 55 1234 5678"/></label><div className="form-grid"><label className="field-label">Moneda<select value={draft.currency} onChange={e => setDraft({ ...draft, currency: e.target.value })}><option value="MXN">MXN — Peso mexicano</option><option value="USD">USD — Dólar estadounidense</option><option value="COP">COP — Peso colombiano</option></select></label><label className="field-label">Logo / emoji<input value={draft.logo} onChange={e => setDraft({ ...draft, logo: e.target.value })} maxLength={32}/></label></div><label className="field-label">Límite de dispositivos<input type="number" min="1" max="1000" required value={draft.device_limit} onChange={e => setDraft({ ...draft, device_limit: Math.max(1, Number(e.target.value)) })}/></label><button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy ? "Creando…" : "Crear negocio"}</button></form></section></div>
      </>}
    </section>}
  </main>;
}
