import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { QrCode, Search, Settings, ReceiptText, Sun, Moon, Wifi, WifiOff, Plus, Minus, Trash2, Printer, Store, Smartphone, Users, Package, X, Check, ChevronDown, SlidersHorizontal, RefreshCw } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { chanMenu, defaultBusiness, type Product } from "@/features/pos/seed";
import { db, type Business, type Sale, type LocalProduct } from "@/lib/offline/db";
import { formatMoney, makeId } from "@/lib/offline/utils";

type CartLine = { key: string; product: LocalProduct; qty: number; variant: string; removed: string[]; extras: { name: string; price: number }[]; note: string };
type UserRow = { id: string; name: string; role: "owner" | "cashier" };
const starterBusiness: Business = { id: "biz-chan", ...defaultBusiness, deviceLimit: 1, createdAt: new Date().toISOString() };

export default function Home() {
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Todos");
  const [dark, setDark] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [modal, setModal] = useState<"checkout" | "customize" | "admin" | "history" | "activation" | null>(null);
  const [tab, setTab] = useState("business");
  const [editing, setEditing] = useState<LocalProduct | null>(null);
  const [selected, setSelected] = useState<LocalProduct | null>(null);
  const [qty, setQty] = useState(1);
  const [variant, setVariant] = useState("");
  const [removed, setRemoved] = useState<string[]>([]);
  const [extras, setExtras] = useState<{ name: string; price: number }[]>([]);
  const [note, setNote] = useState("");
  const [pay, setPay] = useState("Efectivo");
  const [received, setReceived] = useState(0);
  const [toast, setToast] = useState("");
  const [bizForm, setBizForm] = useState<Business>(starterBusiness);
  const [prodForm, setProdForm] = useState({ name: "", category: "Hamburguesas", price: "", icon: "🍽️", desc: "" });
  const [newBizName, setNewBizName] = useState("");
  const [printerName, setPrinterName] = useState(localStorage.getItem("antojitos-printer") || "");
  const [searchHistory, setSearchHistory] = useState(false);
  const [offlineStatus, setOfflineStatus] = useState(!navigator.onLine);
  const [cashier, setCashier] = useState<UserRow>(() => JSON.parse(localStorage.getItem("antojitos-cashier") || '{"id":"cashier-demo","name":"Caja principal","role":"owner"}'));
  const [activationCode, setActivationCode] = useState("");
  const [newCashier, setNewCashier] = useState("");
  const [users, setUsers] = useState<UserRow[]>(() => JSON.parse(localStorage.getItem("antojitos-users") || '[{"id":"cashier-demo","name":"Caja principal","role":"owner"}]'));

  const businesses = useLiveQuery(() => db.businesses.toArray(), [], []);
  const activeBizId = localStorage.getItem("antojitos-active-business") || "biz-chan";
  const business = businesses?.find(b => b.id === activeBizId) ?? businesses?.[0] ?? starterBusiness;
  const products = useLiveQuery(() => db.products.where("businessId").equals(activeBizId).toArray(), [activeBizId], []);
  const sales = useLiveQuery(() => db.sales.where("businessId").equals(activeBizId).reverse().toArray(), [activeBizId], []);
  const categories = ["Todos", ...Array.from(new Set((products || []).map(p => p.category)))];
  const filtered = (products || []).filter(p => (category === "Todos" || p.category === category) && (!query || `${p.name} ${p.category} ${p.desc}`.toLowerCase().includes(query.toLowerCase())));
  const total = cart.reduce((sum, line) => sum + (line.product.price + line.extras.reduce((x, e) => x + e.price, 0)) * line.qty, 0);
  const count = cart.reduce((sum, x) => sum + x.qty, 0);
  const daySales = (sales || []).filter(s => new Date(s.createdAt).toDateString() === new Date().toDateString());

  useEffect(() => {
    const init = async () => {
      if ((await db.businesses.count()) === 0) await db.businesses.put(starterBusiness);
      if ((await db.products.count()) === 0) await db.products.bulkPut(chanMenu.map(p => ({ ...p, businessId: starterBusiness.id, active: true })));
      if (!localStorage.getItem("antojitos-device-id")) localStorage.setItem("antojitos-device-id", makeId());
      setReady(true);
    };
    void init();
    const update = () => setOfflineStatus(!navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2800); return () => clearTimeout(t); } }, [toast]);
  useEffect(() => { localStorage.setItem("antojitos-users", JSON.stringify(users)); }, [users]);

  const announce = (text: string) => setToast(text);
  const openCustomize = (product: LocalProduct) => { setSelected(product); setQty(1); setVariant(product.variants?.[0] || ""); setRemoved([]); setExtras([]); setNote(""); setModal("customize"); };
  const addToCart = (item: CartLine) => { setCart(c => [...c, item]); announce(`${item.qty} × ${item.product.name} agregado`); setModal(null); };
  const completeSale = async () => {
    if (pay === "Efectivo" && received < total) { announce("El efectivo recibido no cubre el total"); return; }
    const id = makeId();
    const createdAt = new Date().toISOString();
    const dateStamp = new Date(createdAt).toLocaleDateString("es-MX").replaceAll("/", "");
    const sale: Sale = { id, businessId: business.id, folio: `${dateStamp}-${id}`, createdAt, items: cart.map(x => ({ ...x })), total, paymentMethod: pay, received: pay === "Efectivo" ? received : total, change: pay === "Efectivo" ? Math.max(0, received - total) : 0, cashierId: cashier.id, cashierName: cashier.name, deviceId: localStorage.getItem("antojitos-device-id") || "device-local", syncStatus: "pending" };
    await db.sales.add(sale); setCart([]); setModal(null); setReceived(0); announce("Venta guardada en este equipo");
  };
  const printSale = (sale: Sale) => {
    const printWindow = window.open("", "print-ticket", "width=420,height=720");
    if (!printWindow) { announce("Permite ventanas emergentes para imprimir"); return; }
    printWindow.opener = null;
    const doc = printWindow.document;
    doc.title = `Ticket ${sale.folio}`;
    const style = doc.createElement("style");
    style.textContent = "body{font:14px monospace;padding:16px}.ticket{max-width:300px;margin:auto}.ticket h2,.ticket p:first-of-type{text-align:center}span{float:right}hr{border:0;border-top:1px dashed #888;margin:12px 0}@media print{body{width:72mm;margin:0}}";
    doc.head.replaceChildren(style);
    const article = doc.createElement("article");
    article.className = "ticket";
    const addText = (tag: string, text: string) => {
      const node = doc.createElement(tag);
      node.textContent = text;
      article.appendChild(node);
      return node;
    };
    addText("h2", business.name);
    addText("p", business.subtitle);
    article.appendChild(doc.createElement("hr"));
    addText("b", `Ticket ${sale.folio}`);
    addText("p", new Date(sale.createdAt).toLocaleString("es-MX"));
    sale.items.forEach((raw: any) => {
      const item = raw as any;
      const qty = Number(item.qty) || 0;
      const extras = Array.isArray(item.extras) ? item.extras : [];
      const extrasTotal = extras.reduce((sum: number, extra: any) => sum + (Number(extra.price) || 0), 0);
      const customizations = [item.variant ? `(${String(item.variant)})` : "", Array.isArray(item.removed) && item.removed.length ? `— sin ${item.removed.map(String).join(", ")}` : ""].filter(Boolean).join(" ");
      const line = doc.createElement("p");
      line.appendChild(doc.createTextNode(`${qty} × ${String(item.product?.name ?? "Producto")} ${customizations}`));
      const amount = doc.createElement("span");
      amount.textContent = formatMoney(((Number(item.product?.price) || 0) + extrasTotal) * qty);
      line.appendChild(amount);
      article.appendChild(line);
      if (item.note) addText("small", `Nota: ${String(item.note)}`);
    });
    article.appendChild(doc.createElement("hr"));
    addText("strong", `TOTAL ${formatMoney(sale.total)}`);
    addText("p", `Pago: ${sale.paymentMethod} · ${sale.cashierName}`);
    addText("p", business.footer);
    doc.body.replaceChildren(article);
    printWindow.onafterprint = () => printWindow.close();
    printWindow.focus();
    printWindow.setTimeout(() => printWindow.print(), 100);
  };
  const updateBusiness = async () => { await db.businesses.put(bizForm); announce("Datos del negocio guardados en este equipo"); };
  const saveProduct = async () => {
    const price = Number(prodForm.price); if (!prodForm.name.trim() || !Number.isFinite(price) || price < 0) { announce("Ingresa nombre y precio válido"); return; }
    const row: LocalProduct = { ...(editing || {} as LocalProduct), id: editing?.id || makeId(), businessId: business.id, name: prodForm.name, category: prodForm.category || "General", price, icon: prodForm.icon || "🍽️", desc: prodForm.desc, variants: editing?.variants || [], ingredients: editing?.ingredients || [], extras: editing?.extras || [], active: true };
    await db.products.put(row); setEditing(null); setProdForm({ name: "", category: "Hamburguesas", price: "", icon: "🍽️", desc: "" }); announce("Producto guardado localmente");
  };
  const startEdit = (p: LocalProduct) => { setEditing(p); setProdForm({ name: p.name, category: p.category, price: String(p.price), icon: p.icon, desc: p.desc || "" }); };
  const addBusiness = async () => { if (!newBizName.trim()) return; const b: Business = { id: makeId(), name: newBizName.trim(), subtitle: "Nuevo negocio", footer: "¡Gracias por su compra!", currency: "MXN", logo: "🏪", deviceLimit: 1, createdAt: new Date().toISOString() }; await db.businesses.add(b); localStorage.setItem("antojitos-active-business", b.id); setNewBizName(""); setModal(null); announce("Negocio creado en este dispositivo"); };
  const connectPrinter = async () => {
    const nav = navigator as any;
    if (!nav.bluetooth) { announce("Web Bluetooth no está disponible aquí; puedes imprimir con el navegador"); return; }
    try { const device = await nav.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ["000018f0-0000-1000-8000-00805f9b34fb"] }); const name = device.name || "Impresora Bluetooth"; setPrinterName(name); localStorage.setItem("antojitos-printer", name); announce(`Dispositivo detectado: ${name}. El envío directo depende del protocolo BLE de la impresora.`); }
    catch { announce("No se conectó una impresora Bluetooth"); }
  };
  const exportBackup = async () => { const payload = { businesses: await db.businesses.toArray(), products: await db.products.toArray(), sales: await db.sales.toArray() }; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })); a.download = "antojitos-respaldo.json"; a.click(); URL.revokeObjectURL(a.href); };

  if (!ready) return <div className="loading-screen"><span className="brand-mark">🍔</span><b>Preparando caja offline…</b></div>;
  return <div className="pos-app">
    <header className="topbar">
      <div className="brand-block"><span className="brand-mark">{business.logo || "🍽️"}</span><div><h1>{business.name}</h1><p>{business.subtitle}</p></div></div>
      <div className={`connection-pill ${offlineStatus ? "is-offline" : "is-online"}`} title={offlineStatus ? "Modo sin conexión" : "Conexión disponible"}>{offlineStatus ? <WifiOff size={15}/> : <Wifi size={15}/>}<span>{offlineStatus ? "Sin conexión" : "En este equipo"}</span></div>
      <div className="top-actions"><label className="cashier-select">Caja <select value={cashier.id} onChange={e => { const u=users.find(x=>x.id===e.target.value); if(u){setCashier(u); localStorage.setItem("antojitos-cashier",JSON.stringify(u));} }}>{users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <button className="icon-btn" onClick={() => setModal("history")} title="Historial"><ReceiptText size={19}/><span className="desktop-label">Ventas</span><b>{daySales.length}</b></button>
        <button className="icon-btn" onClick={() => { setBizForm(business); setModal("admin"); }} title="Administrar"><Settings size={19}/><span className="desktop-label">Admin</span></button>
        <button className="icon-btn" onClick={() => setDark(!dark)} title="Cambiar tema">{dark ? <Sun size={19}/> : <Moon size={19}/>}</button>
      </div>
    </header>
    <main className="pos-layout">
      <section className="catalog-panel">
        <div className="catalog-tools"><div className="search-field"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar producto…"/><button onClick={()=>setQuery("")} aria-label="Limpiar búsqueda"><X size={15}/></button></div><div className="category-row">{categories.map(c=><button key={c} className={category===c?"category-chip active":"category-chip"} onClick={()=>setCategory(c)}>{c}</button>)}</div></div>
        <div className="product-grid">{filtered.map(p=><button className="product-card" key={p.id} onClick={()=>openCustomize(p)}><div className="product-visual">{p.image?<img src={p.image} alt=""/>:<span>{p.icon || "🍽️"}</span>}<span className="add-dot"><Plus size={16}/></span></div><div className="product-info"><small>{p.category}</small><strong>{p.name}</strong><span>{p.desc}</span><b>{formatMoney(p.price)}</b></div></button>)}</div>
        {filtered.length===0&&<div className="empty-state"><span>🍽️</span><b>No encontramos productos</b><button className="text-button" onClick={()=>{setQuery("");setCategory("Todos");}}>Ver todo el menú</button></div>}
      </section>
      <aside className="cart-panel"><CartContents cart={cart} total={total} setCart={setCart} checkout={()=>{setReceived(total);setModal("checkout");}} clear={()=>setCart([])}/></aside>
    </main>
    <div className="mobile-cartbar"><button onClick={()=>setDrawer(true)}><span className="cart-count">{count}</span><span>Ver comanda</span><b>{formatMoney(total)}</b><ChevronDown size={16}/></button></div>
    {drawer&&<div className="drawer-backdrop" onClick={()=>setDrawer(false)}><div className="mobile-drawer" onClick={e=>e.stopPropagation()}><button className="close-drawer" onClick={()=>setDrawer(false)}><X/> Cerrar comanda</button><CartContents cart={cart} total={total} setCart={setCart} checkout={()=>{setDrawer(false);setReceived(total);setModal("checkout");}} clear={()=>setCart([])}/></div></div>}
    {modal==="customize"&&selected&&<div className="modal-backdrop" onClick={()=>setModal(null)}><div className="dialog customize-dialog" onClick={e=>e.stopPropagation()}><div className="dialog-head"><div><small>PERSONALIZA TU ORDEN</small><h2>{selected.name}</h2><p>Base {formatMoney(selected.price)}</p></div><button className="icon-btn" onClick={()=>setModal(null)}><X/></button></div><div className="dialog-body">{!!selected.variants?.length&&<section className="option-group"><h3>Elige opción</h3><div className="option-list">{selected.variants.map(v=><button className={variant===v?"option selected":"option"} key={v} onClick={()=>setVariant(v)}>{v}{variant===v&&<Check size={15}/>}</button>)}</div></section>}{!!selected.ingredients?.length&&<section className="option-group"><h3>Quitar ingredientes</h3><div className="option-list">{selected.ingredients.map(i=><button className={removed.includes(i)?"option removed":"option"} key={i} onClick={()=>setRemoved(x=>x.includes(i)?x.filter(y=>y!==i):[...x,i])}>{removed.includes(i)?"Sin ":""}{i}</button>)}</div></section>}{!!selected.extras?.length&&<section className="option-group"><h3>Extras</h3><div className="option-list">{selected.extras.map((x,i)=><button className={extras.some(y=>y.name===x.name)?"option selected":"option"} key={i} onClick={()=>setExtras(cur=>cur.some(y=>y.name===x.name)?cur.filter(y=>y.name!==x.name):[...cur,x])}>{x.name} +{formatMoney(x.price)}</button>)}</div></section>}<label className="field-label">Nota para cocina<input value={note} onChange={e=>setNote(e.target.value)} placeholder="Ej. salsa aparte"/></label></div><div className="dialog-foot"><div className="qty-stepper"><button onClick={()=>setQty(Math.max(1,qty-1))}><Minus size={16}/></button><b>{qty}</b><button onClick={()=>setQty(qty+1)}><Plus size={16}/></button></div><button className="primary-btn grow" onClick={()=>addToCart({key:makeId(),product:selected,qty,variant,removed,extras,note})}>Agregar · {formatMoney((selected.price+extras.reduce((a,x)=>a+x.price,0))*qty)}</button></div></div></div>}
    {modal==="checkout"&&<div className="modal-backdrop" onClick={()=>setModal(null)}><div className="dialog checkout-dialog" onClick={e=>e.stopPropagation()}><div className="dialog-head"><div><small>REGISTRAR VENTA</small><h2>Cobrar orden</h2></div><button className="icon-btn" onClick={()=>setModal(null)}><X/></button></div><div className="total-banner"><span>Total a cobrar</span><strong>{formatMoney(total)}</strong></div><div className="pay-methods">{["Efectivo","Tarjeta","Transferencia"].map(m=><button key={m} className={pay===m?"pay-choice chosen":"pay-choice"} onClick={()=>setPay(m)}>{m==="Efectivo"?"💵":m==="Tarjeta"?"💳":"📱"} {m}</button>)}</div>{pay==="Efectivo"&&<div className="cash-fields"><label className="field-label">Efectivo recibido<input type="number" min="0" value={received} onChange={e=>setReceived(Number(e.target.value))}/></label><div className="quick-cash">{["Exacto",50,100,200,500].map(n=><button key={n} onClick={()=>setReceived(n==="Exacto"?total:Number(n))}>{n==="Exacto"?n:`$${n}`}</button>)}</div><p className="change-line">Cambio <strong>{formatMoney(Math.max(0,received-total))}</strong></p></div>}<div className="dialog-foot"><button className="secondary-btn grow" onClick={()=>setModal(null)}>Cancelar</button><button className="primary-btn grow" onClick={()=>void completeSale()}><Check size={18}/> Guardar venta</button></div><p className="offline-note">Se guarda primero en este equipo. Sincronización nube pendiente de configurar.</p></div></div>}
    {modal==="history"&&<div className="modal-backdrop" onClick={()=>setModal(null)}><div className="dialog wide-dialog" onClick={e=>e.stopPropagation()}><div className="dialog-head"><div><small>RESUMEN DEL DÍA</small><h2>Historial de ventas</h2></div><button className="icon-btn" onClick={()=>setModal(null)}><X/></button></div><div className="summary-stats"><div><small>Vendido hoy</small><strong>{formatMoney(daySales.reduce((a,s)=>a+s.total,0))}</strong></div><div><small>Órdenes</small><strong>{daySales.length}</strong></div><div><small>Pendientes</small><strong>{(sales||[]).filter(s=>s.syncStatus==="pending").length}</strong></div></div><div className="sale-list">{(sales||[]).length===0?<p className="empty-copy">Todavía no hay ventas. Cada venta se conservará en este equipo.</p>:(sales||[]).map(s=><div className="sale-row" key={s.id}><div><strong>#{s.folio}</strong><small>{new Date(s.createdAt).toLocaleString("es-MX")} · {s.cashierName} · {s.paymentMethod}</small></div><b>{formatMoney(s.total)}</b><button className="icon-btn small" onClick={()=>printSale(s)} title="Imprimir ticket"><Printer size={17}/></button></div>)}</div><div className="dialog-foot"><button className="secondary-btn" onClick={()=>void exportBackup()}>Exportar respaldo JSON</button><button className="primary-btn" onClick={()=>setModal(null)}>Cerrar</button></div></div></div>}
    {modal==="admin"&&<div className="modal-backdrop" onClick={()=>setModal(null)}><div className="dialog admin-dialog" onClick={e=>e.stopPropagation()}><div className="dialog-head"><div><small>PANEL DEL NEGOCIO</small><h2>Administración</h2></div><button className="icon-btn" onClick={()=>setModal(null)}><X/></button></div><div className="admin-tabs">{[["business","Negocio",Store],["products","Menú",Package],["devices","Dispositivos",Smartphone],["users","Usuarios",Users],["printer","Impresora",Printer],["cloud","Supabase",RefreshCw]].map(([id,label,Icon]:any)=><button className={tab===id?"admin-tab active":"admin-tab"} key={id} onClick={()=>setTab(id)}><Icon size={16}/>{label}</button>)}</div><div className="admin-content">
      {tab==="business"&&<><div className="form-grid"><label className="field-label">Nombre<input value={bizForm.name} onChange={e=>setBizForm({...bizForm,name:e.target.value})}/></label><label className="field-label">Giro / subtítulo<input value={bizForm.subtitle} onChange={e=>setBizForm({...bizForm,subtitle:e.target.value})}/></label><label className="field-label">Pie de ticket<input value={bizForm.footer} onChange={e=>setBizForm({...bizForm,footer:e.target.value})}/></label><label className="field-label">Icono / logo<input value={bizForm.logo} onChange={e=>setBizForm({...bizForm,logo:e.target.value})}/></label></div><button className="primary-btn" onClick={()=>void updateBusiness()}>Guardar en este equipo</button><hr/><h3>Negocios en este equipo</h3><div className="new-business-row"><input value={newBizName} onChange={e=>setNewBizName(e.target.value)} placeholder="Nombre del nuevo negocio"/><button className="secondary-btn" onClick={()=>void addBusiness()}><Plus size={16}/> Agregar</button></div>{(businesses||[]).map(b=><div className="simple-row" key={b.id}><span>{b.logo} {b.name}</span><button className="text-button" onClick={()=>{localStorage.setItem("antojitos-active-business",b.id);setModal(null);location.reload();}}>Abrir</button></div>)}</>}
      {tab==="products"&&<><div className="product-editor"><h3>{editing?"Editar producto":"Agregar producto"}</h3><div className="form-grid"><label className="field-label">Nombre<input value={prodForm.name} onChange={e=>setProdForm({...prodForm,name:e.target.value})} placeholder="Ej. Torta especial"/></label><label className="field-label">Categoría<input list="categories" value={prodForm.category} onChange={e=>setProdForm({...prodForm,category:e.target.value})}/><datalist id="categories">{categories.map(c=><option key={c}/>)}</datalist></label><label className="field-label">Precio MXN<input type="number" value={prodForm.price} onChange={e=>setProdForm({...prodForm,price:e.target.value})}/></label><label className="field-label">Icono emoji<input value={prodForm.icon} onChange={e=>setProdForm({...prodForm,icon:e.target.value})}/></label></div><label className="field-label">Descripción<input value={prodForm.desc} onChange={e=>setProdForm({...prodForm,desc:e.target.value})}/></label><button className="primary-btn" onClick={()=>void saveProduct()}><Plus size={16}/>{editing?"Guardar cambios":"Crear producto"}</button></div><div className="admin-product-list">{(products||[]).map(p=><div className="admin-product-row" key={p.id}><span>{p.icon} <b>{p.name}</b><small>{p.category} · {formatMoney(p.price)}</small></span><button className="text-button" onClick={()=>startEdit(p)}>Editar</button><button className="danger-icon" onClick={()=>void db.products.delete(p.id)} title="Eliminar"><Trash2 size={16}/></button></div>)}</div></>}
      {tab==="devices"&&<><div className="notice-box"><b>Administración local de muestra</b><p>La generación del código se puede probar aquí. Para que active dispositivos reales y limite cuotas entre equipos, se requiere conectar Supabase y aplicar el esquema RLS incluido en la guía.</p></div><label className="field-label">Dispositivos autorizados para este negocio<input type="number" min="1" value={bizForm.deviceLimit} onChange={e=>setBizForm({...bizForm,deviceLimit:Number(e.target.value)})}/></label><button className="primary-btn" onClick={()=>void updateBusiness()}>Guardar límite</button><button className="secondary-btn" onClick={()=>{setActivationCode(`${location.origin}/activate/${makeId()}`);}}>Generar QR de activación demo</button>{activationCode&&<div className="qr-box"><QRCodeSVG value={activationCode} size={176}/><code>{activationCode}</code><button className="secondary-btn" onClick={()=>navigator.clipboard?.writeText(activationCode)}>Copiar URL</button></div>}<div className="notice-box"><b>Este dispositivo</b><p>{localStorage.getItem("antojitos-device-id")}</p><small>Un dispositivo desconectado no puede recibir revocaciones hasta reconectarse.</small></div></>}
      {tab==="users"&&<><div className="notice-box"><b>Usuarios de caja local</b><p>Estos nombres de muestra se guardan en el equipo. La creación de cuentas Supabase Auth y la gestión remota requieren credenciales y conexión configuradas.</p></div><div className="new-business-row"><input value={newCashier} onChange={e=>setNewCashier(e.target.value)} placeholder="Nombre de usuario de caja"/><button className="secondary-btn" onClick={()=>{if(!newCashier.trim())return; const u={id:makeId(),name:newCashier.trim(),role:"cashier" as const};setUsers(x=>[...x,u]);setNewCashier("");}}>Crear usuario local</button></div>{users.map(u=><div className="simple-row" key={u.id}><span><Users size={16}/>{u.name} <small>{u.role}</small></span><button className="text-button" onClick={()=>{setCashier(u);localStorage.setItem("antojitos-cashier",JSON.stringify(u));}}>Usar en caja</button></div>)}</>}
      {tab==="printer"&&<><div className="notice-box"><b>Impresora configurada: {printerName||"Ninguna"}</b><p>La detección Bluetooth BLE funciona solo en navegadores compatibles; el envío directo exige que la impresora exponga un servicio/protocolo admitido. Safari/iPhone o Bluetooth clásico pueden requerir el diálogo de imprimir o la aplicación del fabricante.</p></div><button className="primary-btn" onClick={()=>void connectPrinter()}>Buscar impresora BLE</button><button className="secondary-btn" onClick={()=>{const s=(sales||[])[0];if(s)printSale(s);else window.print();}}>Probar impresión del navegador</button><label className="field-label">Ancho del papel<select><option>58 mm</option><option>80 mm</option></select></label></>}
      {tab==="cloud"&&<><div className="notice-box warning"><b><WifiOff size={17}/> Sincronización Supabase sin configurar</b><p>La caja está funcionando localmente con IndexedDB. Agrega `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` en el panel de Render y aplica el SQL del directorio `supabase/`. Nunca agregues una clave `sb_secret_` al frontend.</p></div><p>Estado local: {(sales||[]).filter(s=>s.syncStatus==="pending").length} venta(s) pendiente(s). Se sincronizarán tras conectar el adaptador Supabase y habilitar políticas RLS; por ahora no se envían a la nube.</p><button className="secondary-btn" onClick={()=>void exportBackup()}>Exportar respaldo JSON</button></>}
      </div></div></div>}
    {toast&&<div className="toast-message">{toast}</div>}
  </div>;
}

function CartContents({cart,total,setCart,checkout,clear}:{cart:CartLine[];total:number;setCart:(fn:(x:CartLine[])=>CartLine[])=>void;checkout:()=>void;clear:()=>void}) {
  const amount=cart.reduce((a,x)=>a+x.qty,0);
  return <><div className="cart-heading"><div><small>ORDEN ACTUAL</small><h2>Comanda <span>#{String(Date.now()).slice(-3)}</span></h2><p>{amount} {amount===1?"artículo":"artículos"}</p></div><button className="text-button" onClick={clear} disabled={!cart.length}><Trash2 size={15}/> Vaciar</button></div><div className="cart-items">{cart.length===0?<div className="cart-empty"><span>🧾</span><b>Tu comanda está vacía</b><small>Toca un producto para comenzar</small></div>:cart.map(line=><div className="cart-line" key={line.key}><div className="cart-line-icon">{line.product.icon}</div><div className="cart-line-info"><b>{line.product.name}</b>{line.variant&&<small>{line.variant}</small>}{line.removed.map(x=><small key={x}>Sin {x}</small>)}{line.extras.map(x=><small key={x.name}>+ {x.name}</small>)}{line.note&&<small>Nota: {line.note}</small>}<strong>{formatMoney((line.product.price+line.extras.reduce((a,x)=>a+x.price,0))*line.qty)}</strong></div><div className="mini-stepper"><button onClick={()=>setCart(c=>c.flatMap(x=>x.key!==line.key?[x]:x.qty>1?[{...x,qty:x.qty-1}]:[]))}><Minus size={14}/></button><b>{line.qty}</b><button onClick={()=>setCart(c=>c.map(x=>x.key===line.key?{...x,qty:x.qty+1}:x))}><Plus size={14}/></button></div></div>)}</div><div className="cart-total"><div><span>Total</span><strong>{formatMoney(total)}</strong></div><button className="primary-btn checkout-button" disabled={!cart.length} onClick={checkout}>Cobrar orden <span>→</span></button></div></>;
}
