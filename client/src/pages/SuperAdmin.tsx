import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Link, useLocation } from "wouter";
import AuthAccess from "@/components/AuthAccess";
import { getSupabaseClient } from "@/lib/cloud/supabase";
import { db } from "@/lib/offline/db";

type BusinessRow = {
  id: string;
  name: string;
  subtitle: string;
  ticket_footer: string;
  currency: string;
  logo: string;
  phone: string;
  device_limit: number;
  created_at: string;
};
type GlobalSale = {
  id: string;
  business_id: string;
  device_id: string;
  folio: string;
  sold_at: string;
  cashier_user_id: string;
  cashier_name: string;
  items: unknown[];
  total: number;
  shipping_fee: number;
  payment_method: string;
  cash_received: number;
  change_given: number;
  voided_at: string | null;
  void_reason: string | null;
  updated_at: string | null;
};
type BusinessDraft = {
  name: string;
  subtitle: string;
  ticket_footer: string;
  currency: string;
  logo: string;
  phone: string;
  device_limit: number;
};
const initialDraft: BusinessDraft = {
  name: "",
  subtitle: "",
  ticket_footer: "¡Gracias por su compra!",
  currency: "MXN",
  logo: "🏪",
  phone: "",
  device_limit: 1,
};
type SaleLineDraft = {
  name: string;
  price: string;
  qty: string;
  original: unknown;
};
type SaleDraft = {
  lines: SaleLineDraft[];
  shippingFee: string;
  paymentMethod: string;
  cashReceived: string;
};
const formatMoney = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(
    Number(value) || 0
  );
function getSaleSubtotal(items: unknown[]): number {
  return items.reduce<number>((sum, raw) => {
    if (!raw || typeof raw !== "object") return sum;
    const item = raw as {
      product?: { price?: number };
      qty?: number;
      extras?: Array<{ price?: number }>;
    };
    const price = Number(item.product?.price);
    const qty = Number(item.qty);
    const extras = Array.isArray(item.extras)
      ? item.extras.reduce(
          (total, extra) => total + (Number(extra.price) || 0),
          0
        )
      : 0;
    return (
      sum +
      ((Number.isFinite(price) ? price : 0) + extras) *
        (Number.isFinite(qty) && qty > 0 ? qty : 0)
    );
  }, 0);
}
function toSaleLines(items: unknown[]): SaleLineDraft[] {
  return items.map(raw => {
    const item =
      raw && typeof raw === "object"
        ? (raw as { product?: { name?: string; price?: number }; qty?: number })
        : {};
    return {
      name: String(item.product?.name ?? "Producto"),
      price: String(Number(item.product?.price) || 0),
      qty: String(Number(item.qty) || 1),
      original: raw,
    };
  });
}
function fromSaleLines(lines: SaleLineDraft[]): unknown[] {
  return lines.map(line => {
    const original =
      line.original && typeof line.original === "object"
        ? (line.original as Record<string, unknown>)
        : {};
    const product =
      original.product && typeof original.product === "object"
        ? (original.product as Record<string, unknown>)
        : {};
    return {
      ...original,
      product: {
        ...product,
        name: line.name.trim(),
        price: Number(line.price),
      },
      qty: Number(line.qty),
    };
  });
}

type LoginProps = { onSession: (session: Session | null) => void };
function LoginPage({ onSession }: LoginProps) {
  const [session, setSession] = useState<Session | null>(null);
  const updateSession = useCallback(
    (next: Session | null) => {
      setSession(next);
      onSession(next);
    },
    [onSession]
  );
  return (
    <main className="auth-page">
      <AuthAccess
        session={session}
        onSession={updateSession}
        accessHref="/superadmin"
      />
      <p className="auth-pos-link">
        <Link href="/">Volver al POS</Link>
      </p>
    </main>
  );
}

export function LoginRoute() {
  const [, setLocation] = useLocation();
  const onSession = useCallback(
    (session: Session | null) => {
      if (session) setLocation("/superadmin");
    },
    [setLocation]
  );
  return <LoginPage onSession={onSession} />;
}

export default function SuperAdmin() {
  const [session, setSession] = useState<Session | null>(null);
  const updateSession = useCallback(
    (next: Session | null) => setSession(next),
    []
  );
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [sales, setSales] = useState<GlobalSale[]>([]);
  const [salesHasMore, setSalesHasMore] = useState(false);
  const [saleBusinessFilter, setSaleBusinessFilter] = useState("all");
  const [editingSale, setEditingSale] = useState<GlobalSale | null>(null);
  const [saleDraft, setSaleDraft] = useState<SaleDraft>({
    lines: [],
    shippingFee: "0",
    paymentMethod: "Efectivo",
    cashReceived: "0",
  });
  const [draft, setDraft] = useState<BusinessDraft>(initialDraft);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [lastCreated, setLastCreated] = useState("");
  const [licenseDrafts, setLicenseDrafts] = useState<Record<string, string>>(
    {}
  );
  const [error, setError] = useState("");
  const passwordResetFlow =
    new URLSearchParams(window.location.search).get("passwordReset") === "true";

  const loadPanel = useCallback(async (activeSession: Session | null) => {
    setChecking(true);
    setError("");
    setMessage("");
    setIsAdmin(false);
    setBusinesses([]);
    setSales([]);
    setSalesHasMore(false);
    if (!activeSession?.user) {
      setChecking(false);
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(
        "Supabase no está configurado. Revisa la URL y la clave pública."
      );
      setChecking(false);
      return;
    }
    try {
      const { data: admin, error: adminError } = await supabase
        .from("platform_admins")
        .select("user_id")
        .eq("user_id", activeSession.user.id)
        .maybeSingle();
      if (adminError) throw adminError;
      if (!admin) {
        setChecking(false);
        return;
      }
      setIsAdmin(true);
      const { data, error: listError } = await supabase
        .from("businesses")
        .select(
          "id,name,subtitle,ticket_footer,currency,logo,phone,device_limit,created_at"
        )
        .order("created_at", { ascending: false });
      if (listError) throw listError;
      setBusinesses((data ?? []) as BusinessRow[]);
      const { data: saleRows, error: salesError } = await supabase
        .from("sales")
        .select(
          "id,business_id,device_id,folio,sold_at,cashier_user_id,cashier_name,items,total,shipping_fee,payment_method,cash_received,change_given,voided_at,void_reason,updated_at"
        )
        .order("sold_at", { ascending: false })
        .limit(500);
      if (salesError) throw salesError;
      setSales((saleRows ?? []) as GlobalSale[]);
      setSalesHasMore((saleRows ?? []).length === 500);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "No se pudo consultar el panel."
      );
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void loadPanel(session);
  }, [session, loadPanel]);

  async function createBusiness(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.user || !isAdmin) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      const payload = {
        ...draft,
        name: draft.name.trim(),
        owner_user_id: session.user.id,
      };
      const { data, error: insertError } = await supabase
        .from("businesses")
        .insert(payload)
        .select(
          "id,name,subtitle,ticket_footer,currency,logo,phone,device_limit,created_at"
        )
        .single();
      if (insertError) throw insertError;
      setBusinesses(current => [data as BusinessRow, ...current]);
      setDraft(initialDraft);
      setLastCreated(data.id);
      setMessage(
        "Negocio creado. La membresía owner se asigna mediante el trigger del esquema."
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "No se pudo crear el negocio."
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveDeviceLimit(business: BusinessRow) {
    if (!session?.user || !isAdmin) return;
    const deviceLimit = Number(
      licenseDrafts[business.id] ?? business.device_limit
    );
    if (
      !Number.isInteger(deviceLimit) ||
      deviceLimit < 1 ||
      deviceLimit > 1000
    ) {
      setError(
        "El límite de dispositivos debe ser un número entero entre 1 y 1000."
      );
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      const { error: updateError } = await supabase.rpc(
        "set_platform_device_limit",
        {
          p_business_id: business.id,
          p_device_limit: deviceLimit,
        }
      );
      if (updateError) throw updateError;
      setBusinesses(current =>
        current.map(row =>
          row.id === business.id ? { ...row, device_limit: deviceLimit } : row
        )
      );
      setLicenseDrafts(current => ({
        ...current,
        [business.id]: String(deviceLimit),
      }));
      setMessage(
        `Licencia actualizada: ${business.name} puede usar ${deviceLimit} dispositivo(s).`
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "No se pudo actualizar la licencia."
      );
    } finally {
      setBusy(false);
    }
  }

  function beginEditSale(sale: GlobalSale) {
    setEditingSale(sale);
    setSaleDraft({
      lines: toSaleLines(sale.items),
      shippingFee: String(sale.shipping_fee ?? 0),
      paymentMethod: sale.payment_method,
      cashReceived: String(sale.cash_received ?? 0),
    });
    setError("");
  }

  async function saveSaleChanges(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingSale || !session?.user || !isAdmin) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      if (
        saleDraft.lines.some(
          line =>
            !line.name.trim() ||
            !Number.isFinite(Number(line.price)) ||
            Number(line.price) < 0 ||
            !Number.isInteger(Number(line.qty)) ||
            Number(line.qty) < 1
        )
      )
        throw new Error(
          "Cada artículo requiere nombre, precio no negativo y cantidad entera mayor que cero."
        );
      const items = fromSaleLines(saleDraft.lines);
      const shippingFee = Number(saleDraft.shippingFee);
      const subtotal = getSaleSubtotal(items);
      const total = Math.round((subtotal + shippingFee) * 100) / 100;
      const cashReceived = Number(saleDraft.cashReceived);
      if (
        !Number.isFinite(shippingFee) ||
        shippingFee < 0 ||
        !Number.isFinite(cashReceived) ||
        cashReceived < 0
      )
        throw new Error("Revisa los importes capturados.");
      if (saleDraft.paymentMethod === "Efectivo" && cashReceived < total)
        throw new Error(
          "El efectivo recibido no puede ser menor que el total."
        );
      const payload = {
        items,
        shipping_fee: shippingFee,
        total,
        payment_method: saleDraft.paymentMethod.trim() || "Efectivo",
        cash_received:
          saleDraft.paymentMethod === "Efectivo" ? cashReceived : total,
        change_given:
          saleDraft.paymentMethod === "Efectivo"
            ? Math.max(0, cashReceived - total)
            : 0,
      };
      const { data: updatedSale, error: updateError } = await supabase
        .from("sales")
        .update(payload)
        .eq("id", editingSale.id)
        .is("voided_at", null)
        .select("id")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updatedSale)
        throw new Error(
          "No se guardó: la venta pudo haber sido cancelada o cambiada en otra sesión. Actualiza el panel."
        );
      await db.sales.update(editingSale.id, {
        items,
        total,
        shippingFee,
        paymentMethod: payload.payment_method,
        received: payload.cash_received,
        change: payload.change_given,
        updatedAt: new Date().toISOString(),
      });
      setSales(current =>
        current.map(sale =>
          sale.id === editingSale.id
            ? { ...sale, ...payload, updated_at: new Date().toISOString() }
            : sale
        )
      );
      setEditingSale(null);
      setMessage(
        `Venta ${editingSale.folio} actualizada. El cambio quedó registrado en la bitácora.`
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "No se pudo actualizar la venta."
      );
    } finally {
      setBusy(false);
    }
  }

  async function voidSale(sale: GlobalSale) {
    if (!session?.user || !isAdmin || sale.voided_at) return;
    const reason = window.prompt(
      `Motivo para cancelar la venta ${sale.folio}:`
    );
    if (reason === null) return;
    if (!reason.trim()) {
      setError("Escribe el motivo de cancelación; la venta no se modificó.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      const voidedAt = new Date().toISOString();
      const { data: updatedSale, error: updateError } = await supabase
        .from("sales")
        .update({ voided_at: voidedAt, void_reason: reason.trim() })
        .eq("id", sale.id)
        .is("voided_at", null)
        .select("id")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updatedSale)
        throw new Error(
          "La venta ya fue cancelada o cambió en otra sesión. Actualiza el panel."
        );
      await db.sales.update(sale.id, {
        voidedAt,
        voidReason: reason.trim(),
        voidedBy: session.user.id,
        updatedAt: voidedAt,
      });
      setSales(current =>
        current.map(row =>
          row.id === sale.id
            ? { ...row, voided_at: voidedAt, void_reason: reason.trim() }
            : row
        )
      );
      setMessage(
        `Venta ${sale.folio} cancelada. Se conserva en el historial con su motivo.`
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "No se pudo cancelar la venta."
      );
    } finally {
      setBusy(false);
    }
  }

  async function loadMoreSales() {
    if (!session?.user || !isAdmin || !salesHasMore) return;
    setBusy(true);
    setError("");
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase no está configurado.");
      const { data, error: loadError } = await supabase
        .from("sales")
        .select(
          "id,business_id,device_id,folio,sold_at,cashier_user_id,cashier_name,items,total,shipping_fee,payment_method,cash_received,change_given,voided_at,void_reason,updated_at"
        )
        .order("sold_at", { ascending: false })
        .range(sales.length, sales.length + 499);
      if (loadError) throw loadError;
      const page = (data ?? []) as GlobalSale[];
      setSales(current => [...current, ...page]);
      setSalesHasMore(page.length === 500);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "No se pudieron cargar ventas anteriores."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="superadmin-page">
      <header className="superadmin-top">
        <Link href="/" className="brand-block">
          <span className="brand-mark">🍽️</span>
          <span>
            <h1>Antojitos POS</h1>
            <p>Administración de plataforma</p>
          </span>
        </Link>
        <nav>
          <Link href="/">Ir al POS</Link>
          {session && (
            <button
              className="secondary-btn"
              onClick={async () => {
                const supabase = getSupabaseClient();
                if (supabase) await supabase.auth.signOut();
                setSession(null);
              }}
            >
              Cerrar sesión
            </button>
          )}
        </nav>
      </header>
      {!session ||
      passwordResetFlow ||
      session.user.user_metadata?.must_change_password === true ? (
        <section className="superadmin-login">
          <p>
            {passwordResetFlow
              ? "Define una contraseña nueva para tu cuenta."
              : "Inicia sesión con la cuenta que fue habilitada como superadministradora de la plataforma."}
          </p>
          <AuthAccess
            session={session}
            onSession={updateSession}
            accessHref="/superadmin"
          />
        </section>
      ) : (
        <section className="superadmin-content">
          <div className="superadmin-title">
            <div>
              <small>CONTROL GLOBAL</small>
              <h2>Panel superadministrativo</h2>
              <p>Gestión global de negocios de Antojitos POS.</p>
            </div>
            <span className="auth-user-chip">{session.user.email}</span>
          </div>
          {checking ? (
            <div className="notice-box">
              Comprobando permisos y cargando negocios…
            </div>
          ) : !isAdmin ? (
            <section className="superadmin-denied">
              <span>🔒</span>
              <h2>Acceso denegado</h2>
              <p>
                La cuenta autenticada no tiene permisos de superadministrador en
                la plataforma.
              </p>
              <Link className="primary-btn" href="/">
                Volver al POS
              </Link>
              <p className="auth-muted">
                Si crees que esto es un error, solicita que el administrador de
                plataforma habilite tu cuenta.
              </p>
            </section>
          ) : (
            <>
              {error && (
                <div className="auth-error" role="alert">
                  {error}
                </div>
              )}
              {message && (
                <div className="auth-success" role="status">
                  {message}
                  {lastCreated && (
                    <p>
                      <Link href={`/admin?business=${lastCreated}`}>
                        Abrir el panel para cargar el menú y administrar este
                        negocio
                      </Link>
                    </p>
                  )}
                </div>
              )}
              <div className="superadmin-grid">
                <section className="superadmin-card">
                  <div className="superadmin-card-heading">
                    <div>
                      <small>DIRECTORIO GLOBAL</small>
                      <h3>Negocios</h3>
                    </div>
                    <span className="superadmin-count">
                      {businesses.length}
                    </span>
                  </div>
                  {businesses.length ? (
                    <div className="business-list">
                      {businesses.map(business => (
                        <article className="global-business" key={business.id}>
                          <span className="business-logo">
                            {business.logo || "🏪"}
                          </span>
                          <div>
                            <strong>{business.name}</strong>
                            <p>{business.subtitle || "Sin subtítulo"}</p>
                            <small>
                              {business.currency} · {business.device_limit}{" "}
                              dispositivos ·{" "}
                              {new Date(business.created_at).toLocaleDateString(
                                "es-MX"
                              )}
                            </small>
                            <div className="new-business-row">
                              <label className="field-label">
                                Licencias de equipos
                                <input
                                  aria-label={`Licencias de equipos para ${business.name}`}
                                  type="number"
                                  min="1"
                                  max="1000"
                                  value={
                                    licenseDrafts[business.id] ??
                                    String(business.device_limit)
                                  }
                                  onChange={event =>
                                    setLicenseDrafts(current => ({
                                      ...current,
                                      [business.id]: event.target.value,
                                    }))
                                  }
                                />
                              </label>
                              <button
                                className="secondary-btn"
                                disabled={busy}
                                onClick={() => void saveDeviceLimit(business)}
                              >
                                Guardar cupo
                              </button>
                            </div>
                            <Link
                              className="text-button"
                              href={`/admin?business=${business.id}`}
                            >
                              Editar negocio, configuración, menú y equipo
                            </Link>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="auth-muted">
                      No hay negocios visibles en el directorio.
                    </p>
                  )}
                </section>
                <section className="superadmin-card">
                  <div className="superadmin-card-heading">
                    <div>
                      <small>ALTA DE TENANT</small>
                      <h3>Crear negocio</h3>
                    </div>
                  </div>
                  <p className="auth-muted">
                    El negocio quedará asociado a tu usuario autenticado como
                    propietario. El esquema asigna la membresía owner mediante
                    trigger.
                  </p>
                  <form onSubmit={createBusiness}>
                    <label className="field-label">
                      Nombre del negocio
                      <input
                        required
                        maxLength={120}
                        value={draft.name}
                        onChange={e =>
                          setDraft({ ...draft, name: e.target.value })
                        }
                        placeholder="Ej. Antojitos La Plaza"
                      />
                    </label>
                    <label className="field-label">
                      Giro o subtítulo
                      <input
                        value={draft.subtitle}
                        onChange={e =>
                          setDraft({ ...draft, subtitle: e.target.value })
                        }
                        placeholder="Cocina mexicana"
                      />
                    </label>
                    <label className="field-label">
                      Pie de ticket
                      <input
                        value={draft.ticket_footer}
                        onChange={e =>
                          setDraft({ ...draft, ticket_footer: e.target.value })
                        }
                      />
                    </label>
                    <label className="field-label">
                      Celular del negocio
                      <input
                        type="tel"
                        value={draft.phone}
                        onChange={e =>
                          setDraft({ ...draft, phone: e.target.value })
                        }
                        placeholder="Ej. 55 1234 5678"
                      />
                    </label>
                    <div className="form-grid">
                      <label className="field-label">
                        Moneda
                        <select
                          value={draft.currency}
                          onChange={e =>
                            setDraft({ ...draft, currency: e.target.value })
                          }
                        >
                          <option value="MXN">MXN — Peso mexicano</option>
                          <option value="USD">
                            USD — Dólar estadounidense
                          </option>
                          <option value="COP">COP — Peso colombiano</option>
                        </select>
                      </label>
                      <label className="field-label">
                        Logo / emoji
                        <input
                          value={draft.logo}
                          onChange={e =>
                            setDraft({ ...draft, logo: e.target.value })
                          }
                          maxLength={32}
                        />
                      </label>
                    </div>
                    <label className="field-label">
                      Límite de dispositivos
                      <input
                        type="number"
                        min="1"
                        max="1000"
                        required
                        value={draft.device_limit}
                        onChange={e =>
                          setDraft({
                            ...draft,
                            device_limit: Math.max(1, Number(e.target.value)),
                          })
                        }
                      />
                    </label>
                    <button
                      className="primary-btn auth-submit"
                      type="submit"
                      disabled={busy}
                    >
                      {busy ? "Creando…" : "Crear negocio"}
                    </button>
                  </form>
                </section>
              </div>
              <section className="superadmin-card" style={{ marginTop: 16 }}>
                <div className="superadmin-card-heading">
                  <div>
                    <small>HISTORIAL MULTINEGOCIO</small>
                    <h3>
                      Ventas · {sales.length}
                      {sales.length === 500 ? "+ (límite cargado)" : ""}
                    </h3>
                  </div>
                  <button
                    className="secondary-btn"
                    type="button"
                    disabled={checking}
                    onClick={() => void loadPanel(session)}
                  >
                    {checking ? "Actualizando…" : "Actualizar ventas"}
                  </button>
                  <label className="field-label">
                    Filtrar negocio
                    <select
                      value={saleBusinessFilter}
                      onChange={event =>
                        setSaleBusinessFilter(event.target.value)
                      }
                    >
                      <option value="all">Todos los negocios</option>
                      {businesses.map(business => (
                        <option key={business.id} value={business.id}>
                          {business.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="sale-list" style={{ maxHeight: "55dvh" }}>
                  {sales.filter(
                    sale =>
                      saleBusinessFilter === "all" ||
                      sale.business_id === saleBusinessFilter
                  ).length === 0 ? (
                    <p className="auth-muted">No hay ventas para mostrar.</p>
                  ) : (
                    sales
                      .filter(
                        sale =>
                          saleBusinessFilter === "all" ||
                          sale.business_id === saleBusinessFilter
                      )
                      .map(sale => {
                        const business = businesses.find(
                          row => row.id === sale.business_id
                        );
                        return (
                          <article className="sale-row" key={sale.id}>
                            <div>
                              <strong>
                                #{sale.folio} · {business?.name ?? "Negocio"}
                              </strong>
                              <small>
                                {new Date(sale.sold_at).toLocaleString("es-MX")}{" "}
                                · {sale.cashier_name} · {sale.payment_method}
                              </small>
                              {sale.voided_at && (
                                <small style={{ color: "#b91c1c" }}>
                                  CANCELADA · {sale.void_reason || "Sin motivo"}
                                </small>
                              )}
                            </div>
                            <b
                              style={{
                                color: sale.voided_at ? "#b91c1c" : undefined,
                                textDecoration: sale.voided_at
                                  ? "line-through"
                                  : undefined,
                              }}
                            >
                              {formatMoney(sale.total)}
                            </b>
                            {!sale.voided_at && (
                              <>
                                <button
                                  className="secondary-btn"
                                  disabled={busy}
                                  onClick={() => beginEditSale(sale)}
                                >
                                  Editar
                                </button>
                                <button
                                  className="secondary-btn"
                                  disabled={busy}
                                  onClick={() => void voidSale(sale)}
                                >
                                  Cancelar
                                </button>
                              </>
                            )}
                          </article>
                        );
                      })
                  )}
                </div>
                {salesHasMore && (
                  <button
                    className="secondary-btn"
                    disabled={busy}
                    onClick={() => void loadMoreSales()}
                  >
                    {busy ? "Cargando…" : "Cargar ventas anteriores"}
                  </button>
                )}
                <p className="auth-muted">
                  Las ventas registradas se pueden corregir aquí sin importar el
                  negocio o dispositivo. Las cancelaciones conservan el registro
                  y exigen motivo. Las nuevas ventas siguen requiriendo un
                  dispositivo activado.
                </p>
              </section>
              {editingSale && (
                <div
                  className="modal-backdrop"
                  role="presentation"
                  onClick={() => setEditingSale(null)}
                >
                  <section
                    className="dialog wide-dialog"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="edit-sale-heading"
                    onClick={event => event.stopPropagation()}
                  >
                    <div className="dialog-head">
                      <div>
                        <small>EDICIÓN AUDITADA</small>
                        <h2 id="edit-sale-heading">
                          Venta #{editingSale.folio}
                        </h2>
                      </div>
                      <button
                        className="secondary-btn"
                        type="button"
                        onClick={() => setEditingSale(null)}
                      >
                        Cerrar
                      </button>
                    </div>
                    <form className="dialog-body" onSubmit={saveSaleChanges}>
                      <p className="auth-muted">
                        Al guardar se registra automáticamente en la bitácora
                        quién modificó la venta y sus valores anteriores/nuevos.
                      </p>
                      <div className="sale-list">
                        {saleDraft.lines.map((line, index) => (
                          <div className="sale-row" key={index}>
                            <label className="field-label">
                              Artículo
                              <input
                                required
                                value={line.name}
                                onChange={event =>
                                  setSaleDraft(current => ({
                                    ...current,
                                    lines: current.lines.map(
                                      (item, itemIndex) =>
                                        itemIndex === index
                                          ? {
                                              ...item,
                                              name: event.target.value,
                                            }
                                          : item
                                    ),
                                  }))
                                }
                              />
                            </label>
                            <label className="field-label">
                              Cantidad
                              <input
                                required
                                type="number"
                                min="1"
                                step="1"
                                value={line.qty}
                                onChange={event =>
                                  setSaleDraft(current => ({
                                    ...current,
                                    lines: current.lines.map(
                                      (item, itemIndex) =>
                                        itemIndex === index
                                          ? { ...item, qty: event.target.value }
                                          : item
                                    ),
                                  }))
                                }
                              />
                            </label>
                            <label className="field-label">
                              Precio unitario
                              <input
                                required
                                type="number"
                                min="0"
                                step="0.01"
                                value={line.price}
                                onChange={event =>
                                  setSaleDraft(current => ({
                                    ...current,
                                    lines: current.lines.map(
                                      (item, itemIndex) =>
                                        itemIndex === index
                                          ? {
                                              ...item,
                                              price: event.target.value,
                                            }
                                          : item
                                    ),
                                  }))
                                }
                              />
                            </label>
                            <button
                              type="button"
                              className="secondary-btn"
                              onClick={() =>
                                setSaleDraft(current => ({
                                  ...current,
                                  lines: current.lines.filter(
                                    (_, itemIndex) => itemIndex !== index
                                  ),
                                }))
                              }
                            >
                              Quitar
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() =>
                            setSaleDraft(current => ({
                              ...current,
                              lines: [
                                ...current.lines,
                                {
                                  name: "Producto",
                                  price: "0",
                                  qty: "1",
                                  original: {
                                    product: { name: "Producto", price: 0 },
                                    qty: 1,
                                    extras: [],
                                    variant: "",
                                    removed: [],
                                    note: "",
                                  },
                                },
                              ],
                            }))
                          }
                        >
                          Agregar artículo
                        </button>
                      </div>
                      <div className="form-grid">
                        <label className="field-label">
                          Cargo de envío
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={saleDraft.shippingFee}
                            onChange={event =>
                              setSaleDraft({
                                ...saleDraft,
                                shippingFee: event.target.value,
                              })
                            }
                          />
                        </label>
                        <label className="field-label">
                          Método de pago
                          <input
                            required
                            maxLength={40}
                            value={saleDraft.paymentMethod}
                            onChange={event =>
                              setSaleDraft({
                                ...saleDraft,
                                paymentMethod: event.target.value,
                              })
                            }
                          />
                        </label>
                        <label className="field-label">
                          Efectivo recibido
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={saleDraft.cashReceived}
                            onChange={event =>
                              setSaleDraft({
                                ...saleDraft,
                                cashReceived: event.target.value,
                              })
                            }
                          />
                        </label>
                      </div>
                      <p>
                        <b>Subtotal:</b>{" "}
                        {formatMoney(
                          getSaleSubtotal(fromSaleLines(saleDraft.lines))
                        )}{" "}
                        · <b>Total estimado:</b>{" "}
                        {formatMoney(
                          getSaleSubtotal(fromSaleLines(saleDraft.lines)) +
                            (Number(saleDraft.shippingFee) || 0)
                        )}
                      </p>
                      <div className="dialog-foot">
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() => setEditingSale(null)}
                        >
                          Descartar
                        </button>
                        <button
                          className="primary-btn"
                          type="submit"
                          disabled={busy}
                        >
                          {busy ? "Guardando…" : "Guardar cambios"}
                        </button>
                      </div>
                    </form>
                  </section>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
