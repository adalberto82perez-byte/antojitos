import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  QrCode,
  Search,
  Settings,
  ReceiptText,
  Sun,
  Moon,
  Wifi,
  WifiOff,
  Plus,
  Minus,
  Trash2,
  Printer,
  Store,
  Smartphone,
  Users,
  Package,
  X,
  Check,
  ChevronDown,
  SlidersHorizontal,
  RefreshCw,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { chanMenu, defaultBusiness, type Product } from "@/features/pos/seed";
import {
  db,
  type Business,
  type Sale,
  type LocalProduct,
} from "@/lib/offline/db";
import { formatMoney, makeId } from "@/lib/offline/utils";
import {
  nextTextScale,
  parseTextScale,
  TEXT_SCALE_STORAGE_KEY,
  type TextScale,
} from "@/features/pos/textScale";
import type { CachedCloudIdentity } from "@/lib/cloud/supabase";
import {
  createDeviceActivation,
  deleteProductFromCloud,
  inviteBusinessMember,
  isDeviceActive,
  listBusinessDevices,
  listBusinessMembers,
  saveBusinessToCloud,
  saveProductToCloud,
  setBusinessDeviceActive,
  setBusinessMemberActive,
  setPlatformDeviceLimit,
  syncPendingMetadata,
  syncPendingSales,
  resolveSaleConflict,
  type CloudDevice,
  type CloudMember,
  renameBusinessMember,
} from "@/lib/cloud/supabase";
import {
  DEFAULT_OPERATING_DAY_END,
  DEFAULT_OPERATING_DAY_START,
  getCurrentOperationalDayKey,
  getOperatingDayKey,
  isValidOperatingHours,
  selectHistorySales,
  summarizeHistorySales,
} from "@/features/pos/operatingDay";

type CartLine = {
  key: string;
  product: LocalProduct;
  qty: number;
  variant: string;
  removed: string[];
  extras: { name: string; price: number }[];
  note: string;
};
type UserRow = {
  id: string;
  name: string;
  role: "owner" | "manager" | "cashier";
};
type SaleEditLine = {
  name: string;
  price: string;
  qty: string;
  original: unknown;
};
type SaleEditDraft = {
  lines: SaleEditLine[];
  deliveryType: "pickup" | "delivery";
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  shippingFee: string;
  paymentStatus: "paid" | "pay_on_delivery";
  paymentMethod: string;
  received: string;
};
const starterBusiness: Business = {
  id: "biz-chan",
  ...defaultBusiness,
  deviceLimit: 1,
  createdAt: new Date().toISOString(),
  operatingDayStart: DEFAULT_OPERATING_DAY_START,
  operatingDayEnd: DEFAULT_OPERATING_DAY_END,
};

export default function Home({
  cloudIdentity,
  onCloudSignOut,
}: {
  cloudIdentity?: CachedCloudIdentity | null;
  onCloudSignOut?: () => void;
}) {
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Todos");
  const [dark, setDark] = useState(false);
  const [textScale, setTextScale] = useState<TextScale>(() =>
    parseTextScale(localStorage.getItem(TEXT_SCALE_STORAGE_KEY))
  );
  const [drawer, setDrawer] = useState(false);
  const [modal, setModal] = useState<
    "checkout" | "customize" | "admin" | "history" | "activation" | null
  >(null);
  const [tab, setTab] = useState("business");
  const [editing, setEditing] = useState<LocalProduct | null>(null);
  const [selected, setSelected] = useState<LocalProduct | null>(null);
  const [qty, setQty] = useState(1);
  const [variant, setVariant] = useState("");
  const [removed, setRemoved] = useState<string[]>([]);
  const [extras, setExtras] = useState<{ name: string; price: number }[]>([]);
  const [note, setNote] = useState("");
  const [pay, setPay] = useState("Efectivo");
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "pay_on_delivery">("paid");
  const [received, setReceived] = useState(0);
  const [deliveryType, setDeliveryType] = useState<"pickup" | "delivery">("pickup");
  const [shippingFee, setShippingFee] = useState(0);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [saleDraft, setSaleDraft] = useState<SaleEditDraft | null>(null);
  const [toast, setToast] = useState("");
  const [bizForm, setBizForm] = useState<Business>(starterBusiness);
  const [prodForm, setProdForm] = useState({
    name: "",
    category: "Hamburguesas",
    price: "",
    icon: "🍽️",
    desc: "",
    image: "",
  });
  const [newBizName, setNewBizName] = useState("");
  const [printerName, setPrinterName] = useState(
    localStorage.getItem("antojitos-printer") || ""
  );
  const [paperWidth, setPaperWidth] = useState<"58mm" | "80mm">(() =>
    localStorage.getItem("antojitos-paper-width") === "80mm" ? "80mm" : "58mm"
  );
  const [ticketPrintMode, setTicketPrintMode] = useState<"together" | "sequential">(() => {
    const initialBusinessId =
      new URLSearchParams(window.location.search).get("business") ||
      localStorage.getItem("antojitos-active-business") ||
      "biz-chan";
    return localStorage.getItem(`antojitos-ticket-print-mode:${initialBusinessId}`) === "sequential"
      ? "sequential"
      : "together";
  });
  const [searchHistory, setSearchHistory] = useState(false);
  const [showPendingOnly, setShowPendingOnly] = useState(false);
  const [selectedPendingSaleIds, setSelectedPendingSaleIds] = useState<string[]>([]);
  const [batchPaymentMethod, setBatchPaymentMethod] = useState<
    "Efectivo" | "Tarjeta" | "Transferencia"
  >("Efectivo");
  const [offlineStatus, setOfflineStatus] = useState(!navigator.onLine);
  const [cashier, setCashier] = useState<UserRow>(() =>
    JSON.parse(
      localStorage.getItem("antojitos-cashier") ||
        '{"id":"cashier-demo","name":"Caja principal","role":"owner"}'
    )
  );
  const [activationCode, setActivationCode] = useState("");
  const [newCashier, setNewCashier] = useState("");
  const [users, setUsers] = useState<UserRow[]>(() =>
    JSON.parse(
      localStorage.getItem("antojitos-users") ||
        '[{"id":"cashier-demo","name":"Caja principal","role":"owner"}]'
    )
  );
  const [cloudMembers, setCloudMembers] = useState<CloudMember[]>([]);
  const [cloudDevices, setCloudDevices] = useState<CloudDevice[]>([]);
  const [inviteMethod, setInviteMethod] = useState<
    "email" | "whatsapp" | "manual"
  >("email");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteUsername, setInviteUsername] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<"manager" | "cashier">(
    "cashier"
  );
  const [issuedCredentials, setIssuedCredentials] = useState<{
    login: string;
    password: string;
    mode: "whatsapp" | "manual";
  } | null>(null);
  const [whatsappShareUrl, setWhatsappShareUrl] = useState("");
  const [syncBusy, setSyncBusy] = useState(false);
  const [historyDate, setHistoryDate] = useState(() =>
    getCurrentOperationalDayKey(
      new Date(),
      DEFAULT_OPERATING_DAY_START,
      DEFAULT_OPERATING_DAY_END
    )
  );
  const [historyAllDates, setHistoryAllDates] = useState(false);
  const [deviceAuthorization, setDeviceAuthorization] = useState<{
    key: string;
    authorized: boolean;
  } | null>(null);

  const businesses = useLiveQuery(() => db.businesses.toArray(), [], []);
  const businessParam = new URLSearchParams(window.location.search).get(
    "business"
  );
  const requestedBizId =
    businessParam ||
    localStorage.getItem("antojitos-active-business") ||
    "biz-chan";
  const allowedBizIds =
    cloudIdentity?.access.map(entry => entry.businessId) ?? [];
  const activeBizId = cloudIdentity
    ? allowedBizIds.includes(requestedBizId)
      ? requestedBizId
      : allowedBizIds[0] || ""
    : requestedBizId;
  const saleDraftStorageKey = activeBizId
    ? `antojitos-active-sale-v1:${activeBizId}`
    : "";
  const restoredSaleDraftKey = useRef<string | null>(null);
  useEffect(() => {
    if (!saleDraftStorageKey || restoredSaleDraftKey.current === saleDraftStorageKey)
      return;
    let live = true;
    void (async () => {
      try {
        const saved =
          (await db.activeOrderDrafts.get(saleDraftStorageKey)) ??
          (() => {
            try {
              return JSON.parse(
                localStorage.getItem(saleDraftStorageKey) || "null"
              );
            } catch {
              return null;
            }
          })();
        if (!live) return;
        restoredSaleDraftKey.current = saleDraftStorageKey;
        if (!saved) return;
        if (Array.isArray(saved.cart) && saved.cart.length) {
          setCart(saved.cart as CartLine[]);
          setModal("checkout");
        }
        if (saved.pay) setPay(saved.pay);
        if (saved.paymentStatus) setPaymentStatus(saved.paymentStatus);
        if (typeof saved.received === "number") setReceived(saved.received);
        if (saved.deliveryType) setDeliveryType(saved.deliveryType);
        if (typeof saved.shippingFee === "number") setShippingFee(saved.shippingFee);
        if (typeof saved.customerName === "string") setCustomerName(saved.customerName);
        if (typeof saved.customerPhone === "string") setCustomerPhone(saved.customerPhone);
        if (typeof saved.deliveryAddress === "string") setDeliveryAddress(saved.deliveryAddress);
        announce("Se recuperó el pedido que estaba capturándose");
      } catch {
        restoredSaleDraftKey.current = saleDraftStorageKey;
      }
    })();
    return () => {
      live = false;
    };
  }, [saleDraftStorageKey]);
  useEffect(() => {
    if (!saleDraftStorageKey || restoredSaleDraftKey.current !== saleDraftStorageKey)
      return;
    const hasDraft =
      cart.length > 0 ||
      Boolean(customerName || customerPhone || deliveryAddress) ||
      deliveryType === "delivery" ||
      paymentStatus === "pay_on_delivery";
    if (!hasDraft) {
      void db.activeOrderDrafts.delete(saleDraftStorageKey);
      localStorage.removeItem(saleDraftStorageKey);
      return;
    }
    const draft = {
      id: saleDraftStorageKey,
      cart,
      pay,
      paymentStatus,
      received,
      deliveryType,
      shippingFee,
      customerName,
      customerPhone,
      deliveryAddress,
      updatedAt: new Date().toISOString(),
    };
    void db.activeOrderDrafts.put(draft);
    localStorage.setItem(
      saleDraftStorageKey,
      JSON.stringify({
        cart,
        pay,
        paymentStatus,
        received,
        deliveryType,
        shippingFee,
        customerName,
        customerPhone,
        deliveryAddress,
      })
    );
  }, [
    saleDraftStorageKey,
    cart,
    pay,
    paymentStatus,
    received,
    deliveryType,
    shippingFee,
    customerName,
    customerPhone,
    deliveryAddress,
  ]);
  const deviceFingerprint = localStorage.getItem("antojitos-device-id") || "";
  const deviceAuthorizationKey = `${activeBizId}:${deviceFingerprint}`;
  const deviceAuthorized =
    deviceAuthorization?.key === deviceAuthorizationKey &&
    deviceAuthorization.authorized;
  const business =
    businesses?.find(b => b.id === activeBizId) ??
    businesses?.[0] ??
    starterBusiness;
  const operatingDayStart =
    business.operatingDayStart ?? DEFAULT_OPERATING_DAY_START;
  const operatingDayEnd = business.operatingDayEnd ?? DEFAULT_OPERATING_DAY_END;
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--pos-text-scale",
      String(textScale / 100)
    );
    localStorage.setItem(TEXT_SCALE_STORAGE_KEY, String(textScale));
  }, [textScale]);
  useEffect(() => {
    const storedMode = localStorage.getItem(`antojitos-ticket-print-mode:${activeBizId}`);
    setTicketPrintMode(storedMode === "sequential" ? "sequential" : "together");
  }, [activeBizId]);
  const products = useLiveQuery(
    () => db.products.where("businessId").equals(activeBizId).toArray(),
    [activeBizId],
    []
  );
  const sales = useLiveQuery(
    () =>
      db.sales.where("businessId").equals(activeBizId).toArray().then(rows =>
        rows.sort(
          (a, b) =>
            Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
            b.folio.localeCompare(a.folio, "es", { numeric: true })
        )
      ),
    [activeBizId],
    []
  );
  const categoryOrder = [
    "Hot Dogs",
    "Hot Dog Paquetes",
    "Hamburguesas Clasicas",
    "Hamburguesas Clasica Paquete",
    "Hamburguesas Carne Elegir",
    "Hamburguesas Carne Elegir Paquete",
    "Papas a la francesa",
    "Tostitos",
    "Esquites",
    "Churros",
    "Refrescos",
  ];
  const productCategories = Array.from(new Set((products || []).map(p => p.category)));
  const categories = [
    "Todos",
    ...categoryOrder.filter(c => productCategories.includes(c)),
    ...productCategories.filter(c => !categoryOrder.includes(c)),
  ];
  const filtered = (products || []).filter(
    p =>
      p.active &&
      (category === "Todos" || p.category === category) &&
      (!query ||
        `${p.name} ${p.category} ${p.desc}`
          .toLowerCase()
          .includes(query.toLowerCase()))
  ).sort(
    (a, b) =>
      a.price - b.price || a.name.localeCompare(b.name, "es", { sensitivity: "base" })
  );
  const subtotal = cart.reduce(
    (sum, line) =>
      sum +
      (line.product.price + line.extras.reduce((x, e) => x + e.price, 0)) *
        line.qty,
    0
  );
  const total = subtotal + shippingFee;
  const count = cart.reduce((sum, x) => sum + x.qty, 0);
  const currentOperatingDay = getCurrentOperationalDayKey(
    new Date(),
    operatingDayStart,
    operatingDayEnd
  );
  const daySales = (sales || []).filter(
    sale =>
      !sale.voidedAt &&
      getOperatingDayKey(sale.createdAt, operatingDayStart, operatingDayEnd) ===
        currentOperatingDay
  );
  const historySales = selectHistorySales(
    sales || [],
    historyDate,
    historyAllDates,
    operatingDayStart,
    operatingDayEnd
  );
  const historySummary = summarizeHistorySales(historySales);
  // Las cuentas por cobrar no deben desaparecer al cambiar de día: pueden
  // haberse generado ayer y seguir pendientes hasta que se confirme el pago.
  const pendingSales = (sales || []).filter(
    sale => !sale.voidedAt && sale.paymentStatus === "pay_on_delivery"
  );
  const visibleSales = showPendingOnly ? pendingSales : historySales;
  const saleDraftSubtotal = saleDraft?.lines.reduce((sum, line) => {
    const original = line.original as any;
    const extras = Array.isArray(original?.extras)
      ? original.extras.reduce(
          (amount: number, extra: any) => amount + (Number(extra?.price) || 0),
          0
        )
      : 0;
    return sum + ((Number(line.price) || 0) + extras) * (Number(line.qty) || 0);
  }, 0) ?? 0;
  const saleDraftTotal =
    saleDraftSubtotal +
    (saleDraft?.deliveryType === "delivery"
      ? Number(saleDraft.shippingFee) || 0
      : 0);

  useEffect(() => {
    const init = async () => {
      if (!localStorage.getItem("antojitos-device-id"))
        localStorage.setItem("antojitos-device-id", makeId());
      // Paint the local POS first. IndexedDB may take a moment to wake after
      // Android suspends Chrome; it must not keep the cashier on the loading
      // screen while the existing local data is being opened or seeded.
      setReady(true);
      try {
        if (!cloudIdentity && (await db.businesses.count()) === 0)
          await db.businesses.put(starterBusiness);
        if (!cloudIdentity && (await db.products.count()) === 0)
          await db.products.bulkPut(
            chanMenu.map(p => ({
              ...p,
              businessId: starterBusiness.id,
              active: true,
            }))
          );
      } catch (error) {
        console.error("No se pudo preparar la base local al iniciar", error);
      }
    };
    void init();
    const update = () => setOfflineStatus(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [cloudIdentity]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 2800);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    localStorage.setItem("antojitos-users", JSON.stringify(users));
  }, [users]);
  useEffect(() => {
    if (!cloudIdentity) return;
    localStorage.setItem("antojitos-active-business", activeBizId);
    const access =
      cloudIdentity.access.find(entry => entry.businessId === activeBizId) ??
      cloudIdentity.access[0];
    if (access)
      setCashier({
        id: cloudIdentity.userId,
        name:
          access.displayName ||
          cloudIdentity.displayName ||
          cloudIdentity.email,
        role: access.role,
      });
  }, [cloudIdentity, activeBizId]);
  useEffect(() => {
    if (!cloudIdentity || !activeBizId || !navigator.onLine) return;
    let live = true;
    void Promise.all([
      listBusinessMembers(activeBizId),
      cloudIdentity.isPlatformAdmin === true
        ? listBusinessDevices(activeBizId)
        : Promise.resolve([] as CloudDevice[]),
    ])
      .then(([members, devices]) => {
        if (live) {
          setCloudMembers(members);
          setCloudDevices(devices);
        }
      })
      .catch(() => {
        if (live) {
          setCloudMembers([]);
          setCloudDevices([]);
        }
      });
    return () => {
      live = false;
    };
  }, [cloudIdentity, activeBizId]);
  useEffect(() => {
    if (!cloudIdentity || !activeBizId) {
      setDeviceAuthorization(null);
      return;
    }
    const fingerprint = localStorage.getItem("antojitos-device-id") || "";
    const cacheKey = `antojitos-device-authorized:${activeBizId}:${fingerprint}`;
    const key = `${activeBizId}:${fingerprint}`;
    const cachedAuthorization = localStorage.getItem(cacheKey) === "true";
    setDeviceAuthorization({
      key,
      authorized: !navigator.onLine && cachedAuthorization,
    });
    if (!fingerprint || !navigator.onLine) return;
    let live = true;
    void isDeviceActive(activeBizId, fingerprint)
      .then(active => {
        localStorage.setItem(cacheKey, active ? "true" : "false");
        if (live) setDeviceAuthorization({ key, authorized: active });
      })
      .catch(() => {
        if (live)
          setDeviceAuthorization({ key, authorized: cachedAuthorization });
      });
    return () => {
      live = false;
    };
  }, [cloudIdentity?.userId, activeBizId, offlineStatus]);

  const announce = (text: string) => setToast(text);
  const activeAccess = cloudIdentity?.access.find(
    entry => entry.businessId === activeBizId
  );
  const canManageSales =
    !cloudIdentity ||
    (deviceAuthorized &&
      ["owner", "manager", "cashier"].includes(activeAccess?.role ?? ""));
  const canManageBusiness =
    !cloudIdentity ||
    activeAccess?.role === "owner" ||
    activeAccess?.role === "manager";
  const canViewAllHistory = canManageBusiness || cloudIdentity?.isPlatformAdmin === true;
  const canCreateSale = !cloudIdentity || deviceAuthorized;

  useEffect(() => {
    setHistoryDate(
      getCurrentOperationalDayKey(
        new Date(),
        operatingDayStart,
        operatingDayEnd
      )
    );
    setHistoryAllDates(false);
    setShowPendingOnly(false);
  }, [activeBizId, operatingDayStart, operatingDayEnd]);

  useEffect(() => {
    if (!cloudIdentity || !activeBizId) return;
    let running = false;
    const retryQueue = async () => {
      if (!navigator.onLine || running) return;
      running = true;
      try {
        await syncPendingMetadata(allowedBizIds);
        await syncPendingSales(cloudIdentity.userId, allowedBizIds);
      } catch (error) {
        console.error("No se pudo reintentar la cola offline", error);
      } finally {
        running = false;
      }
    };
    const retryWhenVisible = () => {
      if (document.visibilityState === "visible") void retryQueue();
    };
    window.addEventListener("online", retryQueue);
    window.addEventListener("focus", retryWhenVisible);
    window.addEventListener("pageshow", retryWhenVisible);
    document.addEventListener("visibilitychange", retryWhenVisible);
    // Chrome puede no emitir el evento `online`; mientras la caja esté abierta,
    // reintenta periódicamente las ventas pendientes o fallidas. Nunca elimina
    // una venta local; los conflictos quedan reservados para revisión explícita.
    const retryTimer = window.setInterval(retryQueue, 15_000);
    void retryQueue();
    return () => {
      window.removeEventListener("online", retryQueue);
      window.removeEventListener("focus", retryWhenVisible);
      window.removeEventListener("pageshow", retryWhenVisible);
      document.removeEventListener("visibilitychange", retryWhenVisible);
      window.clearInterval(retryTimer);
    };
  }, [cloudIdentity?.userId, activeBizId]);
  const openCustomize = (product: LocalProduct) => {
    setSelected(product);
    setQty(1);
    setVariant(product.variants?.[0] || "");
    setRemoved([]);
    setExtras([]);
    setNote("");
    setModal("customize");
  };
  const addToCart = (item: CartLine) => {
    setCart(c => [...c, item]);
    announce(`${item.qty} × ${item.product.name} agregado`);
    setModal(null);
  };
  const completeSale = async () => {
    if (cloudIdentity && !deviceAuthorized) {
      announce(
        "Este equipo no está autorizado. Actívalo con el QR del negocio antes de vender."
      );
      return;
    }
    if (!customerName.trim()) {
      announce("Escribe el nombre del cliente antes de guardar la venta");
      return;
    }
    if (deliveryType === "delivery" && !deliveryAddress.trim()) {
      announce("Escribe la dirección de entrega antes de cerrar la venta");
      return;
    }
    if (paymentStatus === "pay_on_delivery" && deliveryType !== "delivery") {
      announce("El pago al entregar sólo se puede usar en pedidos a domicilio");
      return;
    }
    if (paymentStatus === "paid" && pay === "Efectivo" && received < total) {
      announce("El efectivo recibido no cubre el total");
      return;
    }
    const ticketWindow = window.open(
      "",
      "print-ticket",
      "width=420,height=720"
    );
    const id = makeId();
    const createdAt = new Date().toISOString();
    const dateStamp = new Date(createdAt)
      .toLocaleDateString("es-MX")
      .replaceAll("/", "");
    const actorId = cloudIdentity?.userId ?? cashier.id;
    const actorName =
      activeAccess?.displayName || cloudIdentity?.displayName || cashier.name;
    const sale: Sale = {
      id,
      businessId: business.id,
      folio: `${dateStamp}-${id}`,
      createdAt,
      items: cart.map(x => ({ ...x })),
      total,
      shippingFee: deliveryType === "delivery" ? shippingFee : 0,
      deliveryType,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      deliveryAddress: deliveryType === "delivery" ? deliveryAddress.trim() : "",
      paymentStatus,
      paidAt: paymentStatus === "paid" ? createdAt : null,
      paymentMethod:
        paymentStatus === "pay_on_delivery" ? "Pago al entregar" : pay,
      received:
        paymentStatus === "pay_on_delivery"
          ? 0
          : pay === "Efectivo"
            ? received
            : total,
      change:
        paymentStatus === "paid" && pay === "Efectivo"
          ? Math.max(0, received - total)
          : 0,
      cashierId: actorId,
      cashierName: actorName,
      deviceId: localStorage.getItem("antojitos-device-id") || "device-local",
      syncStatus: cloudIdentity ? "pending" : "synced",
    };
    await db.sales.add(sale);
    setCart([]);
    setModal(null);
    setReceived(0);
    setShippingFee(0);
    setDeliveryType("pickup");
    setCustomerName("");
    setCustomerPhone("");
    setDeliveryAddress("");
    setPaymentStatus("paid");
    setPay("Efectivo");
    announce("Venta guardada localmente; sincronizando si hay conexión");
    if (ticketWindow) printSale(sale, ticketWindow);
    else
      announce(
        "Venta guardada. Permite ventanas emergentes para imprimir; puedes reimprimirla desde el historial."
      );
    if (cloudIdentity && navigator.onLine)
      void syncPendingSales(cloudIdentity.userId, allowedBizIds).then(
        ({ synced }) => {
          if (synced) announce("Venta sincronizada con Supabase");
        }
      );
  };
  const beginSaleEdit = (sale: Sale) => {
    if (!canManageSales || sale.voidedAt) return;
    setEditingSale(sale);
    setSaleDraft({
      lines: (sale.items as any[]).map(raw => ({
        name: String(raw?.product?.name ?? "Producto"),
        price: String(Number(raw?.product?.price) || 0),
        qty: String(Number(raw?.qty) || 1),
        original: raw,
      })),
      deliveryType: sale.deliveryType ?? "pickup",
      customerName: sale.customerName ?? "",
      customerPhone: sale.customerPhone ?? "",
      deliveryAddress: sale.deliveryAddress ?? "",
      shippingFee: String(sale.shippingFee ?? 0),
      paymentStatus: sale.paymentStatus ?? "paid",
      paymentMethod: sale.paymentMethod,
      received: String(sale.received ?? 0),
    });
  };
  const persistSaleChange = async (sale: Sale) => {
    await db.sales.put(sale);
    if (cloudIdentity && navigator.onLine) {
      const result = await syncPendingSales(cloudIdentity.userId, allowedBizIds);
      if (result.failed)
        announce("Cambio guardado localmente; revisa su estado de sincronización");
      else announce("Cambio de venta sincronizado");
    } else if (cloudIdentity) {
      announce("Cambio guardado en este equipo; pendiente de conexión");
    } else announce("Cambio guardado en este equipo");
  };
  const saveSaleChanges = async () => {
    if (!editingSale || !saleDraft || !canManageSales) return;
    const validLines = saleDraft.lines.every(
      line =>
        line.name.trim() &&
        Number.isFinite(Number(line.price)) &&
        Number(line.price) >= 0 &&
        Number.isInteger(Number(line.qty)) &&
        Number(line.qty) > 0
    );
    if (!saleDraft.lines.length || !validLines) {
      announce("Cada artículo necesita nombre, precio válido y cantidad entera mayor a cero");
      return;
    }
    const items = saleDraft.lines.map(line => {
      const original =
        line.original && typeof line.original === "object"
          ? (line.original as Record<string, any>)
          : {};
      const product =
        original.product && typeof original.product === "object"
          ? original.product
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
    const itemSubtotal = items.reduce((sum, raw: any) => {
      const extrasTotal = Array.isArray(raw.extras)
        ? raw.extras.reduce((value: number, extra: any) => value + (Number(extra.price) || 0), 0)
        : 0;
      return sum + ((Number(raw.product?.price) || 0) + extrasTotal) * (Number(raw.qty) || 0);
    }, 0);
    const shippingFee =
      saleDraft.deliveryType === "delivery" ? Number(saleDraft.shippingFee) : 0;
    const allowedShippingFees = [0, 10, 15, 20, 25, 30, 35];
    const total = Math.round((itemSubtotal + shippingFee) * 100) / 100;
    if (!allowedShippingFees.includes(shippingFee)) {
      announce("El cargo de envío debe ser gratis o uno de los montos autorizados");
      return;
    }
    if (!saleDraft.customerName.trim()) {
      announce("La venta requiere nombre del cliente");
      return;
    }
    if (saleDraft.deliveryType === "delivery" && !saleDraft.deliveryAddress.trim()) {
      announce("El domicilio requiere dirección");
      return;
    }
    if (
      saleDraft.paymentStatus === "pay_on_delivery" &&
      saleDraft.deliveryType !== "delivery"
    ) {
      announce("El pago al entregar sólo aplica a pedidos a domicilio");
      return;
    }
    const paymentMethod =
      saleDraft.paymentStatus === "pay_on_delivery"
        ? "Pago al entregar"
        : saleDraft.paymentMethod;
    if (
      saleDraft.paymentStatus === "paid" &&
      !["Efectivo", "Tarjeta", "Transferencia"].includes(paymentMethod)
    ) {
      announce("Elige un método de pago válido");
      return;
    }
    const received =
      saleDraft.paymentStatus === "pay_on_delivery"
        ? 0
        : paymentMethod === "Efectivo"
          ? Number(saleDraft.received)
          : total;
    if (
      saleDraft.paymentStatus === "paid" &&
      paymentMethod === "Efectivo" &&
      (!Number.isFinite(received) || received < total)
    ) {
      announce("El efectivo recibido no puede ser menor que el total");
      return;
    }
    const updated: Sale = {
      ...editingSale,
      items,
      total,
      deliveryType: saleDraft.deliveryType,
      customerName: saleDraft.customerName.trim(),
      customerPhone: saleDraft.customerPhone.trim(),
      deliveryAddress:
        saleDraft.deliveryType === "delivery" ? saleDraft.deliveryAddress.trim() : "",
      shippingFee,
      paymentStatus: saleDraft.paymentStatus,
      paidAt:
        saleDraft.paymentStatus === "paid"
          ? editingSale.paymentStatus === "paid"
            ? editingSale.paidAt ?? editingSale.createdAt
            : new Date().toISOString()
          : null,
      paymentMethod,
      received,
      change: paymentMethod === "Efectivo" ? Math.max(0, received - total) : 0,
      updatedAt: new Date().toISOString(),
      syncStatus: cloudIdentity ? "pending" : "synced",
      syncError: undefined,
    };
    try {
      await persistSaleChange(updated);
      setEditingSale(null);
      setSaleDraft(null);
    } catch (error) {
      announce(error instanceof Error ? error.message : "No se pudo guardar la edición");
    }
  };
  const voidSale = async (sale: Sale) => {
    if (!canManageSales || sale.voidedAt) return;
    const reason = window.prompt(`Motivo para anular la venta ${sale.folio}:`);
    if (reason === null) return;
    if (!reason.trim()) {
      announce("Escribe el motivo; la venta no se anuló");
      return;
    }
    if (!window.confirm(`¿Anular la venta ${sale.folio}? Se conservará en el historial con el motivo.`))
      return;
    const voidedAt = new Date().toISOString();
    try {
      await persistSaleChange({
        ...sale,
        voidedAt,
        voidedBy: cloudIdentity?.userId ?? cashier.id,
        voidReason: reason.trim(),
        updatedAt: voidedAt,
        syncStatus: cloudIdentity ? "pending" : "synced",
        syncError: undefined,
      });
    } catch (error) {
      announce(error instanceof Error ? error.message : "No se pudo anular la venta");
    }
  };
  const markSalePaid = async (sale: Sale) => {
    if (!canManageSales || sale.voidedAt || sale.paymentStatus !== "pay_on_delivery") return;
    const method = window.prompt(
      "Método de pago recibido: Efectivo, Tarjeta o Transferencia",
      "Efectivo"
    );
    if (method === null) return;
    const normalizedMethod = ["Efectivo", "Tarjeta", "Transferencia"].find(
      value => value.toLowerCase() === method.trim().toLowerCase()
    );
    if (!normalizedMethod) {
      announce("Método no válido; usa Efectivo, Tarjeta o Transferencia");
      return;
    }
    const received =
      normalizedMethod === "Efectivo"
        ? Number(window.prompt("Efectivo recibido", String(sale.total)))
        : sale.total;
    if (!Number.isFinite(received) || received < sale.total) {
      announce("El efectivo recibido debe cubrir el total");
      return;
    }
    try {
      await persistSaleChange({
        ...sale,
        paymentStatus: "paid",
        paidAt: new Date().toISOString(),
        paymentMethod: normalizedMethod,
        received,
        change: normalizedMethod === "Efectivo" ? received - sale.total : 0,
        updatedAt: new Date().toISOString(),
        syncStatus: cloudIdentity ? "pending" : "synced",
        syncError: undefined,
      });
    } catch (error) {
      announce(error instanceof Error ? error.message : "No se pudo actualizar el pago");
    }
  };
  const markAllPendingSalesPaid = async () => {
    if (!canManageSales || !pendingSales.length) return;
    const selected = selectedPendingSaleIds.length
      ? pendingSales.filter(sale => selectedPendingSaleIds.includes(sale.id))
      : pendingSales;
    if (!selected.length) {
      announce("Selecciona una o más ventas pendientes");
      return;
    }
    const method = batchPaymentMethod;
    if (method === "Efectivo" && !window.confirm(
      "Se registrará cada venta en efectivo por el importe exacto, sin cambio. Si alguna llevó cambio, márcala individualmente. ¿Continuar?"
    )) return;
    if (!window.confirm(`¿Marcar ${selected.length} ventas como pagadas con ${method}?`)) return;
    const paidAt = new Date().toISOString();
    const updates = selected.map(sale => ({
      ...sale,
      paymentStatus: "paid" as const,
      paidAt,
      paymentMethod: method,
      received: sale.total,
      change: 0,
      updatedAt: paidAt,
      syncStatus: cloudIdentity ? "pending" as const : "synced" as const,
      syncError: undefined,
    }));
    try {
      await db.sales.bulkPut(updates);
      if (cloudIdentity && navigator.onLine) {
        const result = await syncPendingSales(cloudIdentity.userId, allowedBizIds);
        setSelectedPendingSaleIds([]);
        announce(result.failed
          ? `${updates.length} pagos guardados; algunos siguen pendientes de sincronizar`
          : `${updates.length} ventas marcadas como pagadas`);
      } else {
        setSelectedPendingSaleIds([]);
        announce(cloudIdentity
          ? `${updates.length} pagos guardados en este equipo; se sincronizarán al recuperar internet`
          : `${updates.length} ventas marcadas como pagadas`);
      }
    } catch (error) {
      announce(error instanceof Error ? error.message : "No se pudieron actualizar los pagos");
    }
  };
  const handleSaleConflict = async (
    sale: Sale,
    choice: "remote" | "local"
  ) => {
    if (!canManageSales || !cloudIdentity || !navigator.onLine) return;
    if (
      choice === "local" &&
      !window.confirm(
        `Aplicar los cambios locales de ${sale.folio} sobre la versión actual de la nube? La identidad original se conserva y se registrará una nueva edición.`
      )
    )
      return;
    try {
      await resolveSaleConflict(sale.id, choice);
      if (choice === "local")
        await syncPendingSales(cloudIdentity.userId, allowedBizIds);
      announce(
        choice === "local"
          ? "Versión local aplicada; revisa el estado de sincronización"
          : "Se descartaron los cambios locales y se restauró la versión de la nube"
      );
    } catch (error) {
      announce(error instanceof Error ? error.message : "No se pudo resolver el conflicto");
    }
  };
  const printSale = (
    sale: Sale,
    preparedWindow?: Window | null,
    businessOverride?: Business
  ) => {
    const ticketBusiness =
      businessOverride ??
      businesses?.find(entry => entry.id === sale.businessId) ??
      business;
    const printWindow =
      preparedWindow ?? window.open("", "print-ticket", "width=420,height=720");
    if (!printWindow) {
      announce("Permite ventanas emergentes para imprimir");
      return;
    }
    printWindow.opener = null;
    const doc = printWindow.document;
    doc.title = `Ticket ${sale.folio}`;
    const style = doc.createElement("style");
    const printableWidth = paperWidth === "58mm" ? "50mm" : "72mm";
    style.textContent = `body{font:11px/1.25 monospace;padding:3px}.ticket{max-width:300px;margin:0 auto;padding-bottom:0;overflow-wrap:anywhere}.ticket h2,.ticket>p:first-of-type,.copy-label{text-align:center}.copy-label{font-size:14px;font-weight:bold;border:1px solid #111;padding:3px;margin:5px 0}.ticket p{margin:2px 0}.line{display:flex;justify-content:space-between;gap:6px}.line b{white-space:nowrap}.item-line{font-weight:bold}.item-detail{display:block;margin:1px 0 1px 12px}hr{border:0;border-top:1px dashed #888;margin:4px 0}.print-prompt{text-align:center;font:14px/1.4 sans-serif;padding:16px}.print-prompt button{font:inherit;padding:10px 14px;margin-top:12px}@media print{@page{size:${paperWidth} auto;margin:0}body{width:${paperWidth};margin:0;padding:1mm;box-sizing:border-box}.ticket{width:${printableWidth};max-width:none;margin:0 auto 4mm;padding-bottom:3mm;overflow-wrap:anywhere}.print-prompt{display:none}}`;
    doc.head.replaceChildren(style);
    const saleShipping = Number(sale.shippingFee) || 0;
    const isDelivery =
      sale.deliveryType === "delivery" ||
      saleShipping > 0 ||
      Boolean(sale.deliveryAddress?.trim());
    const isPaid = sale.paymentStatus !== "pay_on_delivery";
    const copyLabels =
      ticketBusiness.ticketCopies === 1
        ? [
            isDelivery
              ? "COCINA / CLIENTE"
              : "COCINA / CLIENTE",
          ]
        : ["COCINA", "CLIENTE"];
    const buildTicket = (copyLabel: string) => {
      const article = doc.createElement("article");
      article.className = "ticket";
      const addText = (tag: string, text: string, className = "") => {
        const node = doc.createElement(tag);
        node.textContent = text;
        if (className) node.className = className;
        article.appendChild(node);
        return node;
      };
      const addAmountLine = (label: string, amount: number) => {
        const line = doc.createElement("p");
        line.className = "line";
        const labelNode = doc.createElement("span");
        labelNode.textContent = label;
        const amountNode = doc.createElement("b");
        amountNode.textContent = formatMoney(amount);
        line.append(labelNode, amountNode);
        article.appendChild(line);
      };

      addText("h2", ticketBusiness.name);
      addText("p", ticketBusiness.subtitle);
      if (ticketBusiness.phone?.trim())
        addText("p", `Celular del negocio: ${ticketBusiness.phone.trim()}`);
      addText("div", copyLabel, "copy-label");
      article.appendChild(doc.createElement("hr"));
      addText("b", `Ticket ${sale.folio}`);
      addText("p", new Date(sale.createdAt).toLocaleString("es-MX"));
      if (sale.customerName?.trim())
        addText("p", `Cliente: ${sale.customerName.trim()}`);
      if (sale.customerPhone?.trim())
        addText("p", `Teléfono: ${sale.customerPhone.trim()}`);
      if (isDelivery) {
        addText("p", "ENTREGA A DOMICILIO");
      } else addText("p", "RECOGER EN LOCAL");
      sale.items.forEach((raw: any) => {
        const item = raw as any;
        const qty = Number(item.qty) || 0;
        const extras = Array.isArray(item.extras) ? item.extras : [];
        const extrasTotal = extras.reduce(
          (sum: number, extra: any) => sum + (Number(extra?.price) || 0),
          0
        );
        const line = doc.createElement("p");
        line.className = "line item-line";
        const itemLabel = doc.createElement("span");
        itemLabel.textContent = `${qty} × ${String(item.product?.name ?? "Producto")}`;
        const itemAmount = doc.createElement("b");
        itemAmount.textContent = formatMoney(
          ((Number(item.product?.price) || 0) + extrasTotal) * qty
        );
        line.append(itemLabel, itemAmount);
        article.appendChild(line);
        if (item.variant)
          addText("small", `Opción: ${String(item.variant)}`, "item-detail");
        if (extras.length)
          addText(
            "small",
            `Extras: ${extras
              .map(
                (extra: any) =>
                  `${String(extra?.name ?? "Extra")} (+${formatMoney(Number(extra?.price) || 0)})`
              )
              .join(", ")}`,
            "item-detail"
          );
        if (Array.isArray(item.removed) && item.removed.length)
          addText(
            "small",
            `SIN: ${item.removed.map(String).join(", ")}`,
            "item-detail"
          );
        if (item.note)
          addText(
            "small",
            `Nota para cocina: ${String(item.note)}`,
            "item-detail"
          );
      });
      article.appendChild(doc.createElement("hr"));
      if (isDelivery)
        addAmountLine("Subtotal", sale.total - saleShipping);
      if (isDelivery && sale.deliveryAddress?.trim())
        addText("p", `Dirección de entrega: ${sale.deliveryAddress.trim()}`);
      if (isDelivery) addAmountLine("Envío", saleShipping);
      addAmountLine("TOTAL", sale.total);
      addText(
        "p",
        isPaid
          ? `PAGADO · ${sale.paymentMethod}`
          : "PENDIENTE · PAGO AL ENTREGAR"
      );
      if (isPaid && sale.paymentMethod.toLowerCase() === "efectivo") {
        addAmountLine("Recibido", sale.received);
        addAmountLine("Cambio", sale.change);
      }
      addText("p", `Atendió: ${sale.cashierName}`);
      if (ticketBusiness.footer?.trim()) addText("p", ticketBusiness.footer);
      return article;
    };
    const printCopy = (index: number) => {
      doc.body.replaceChildren(buildTicket(copyLabels[index]));
      printWindow.setTimeout(() => printWindow.print(), 100);
    };
    if (copyLabels.length === 1 || ticketPrintMode === "together") {
      printWindow.onafterprint = () => printWindow.close();
      doc.body.replaceChildren(...copyLabels.map(buildTicket));
    } else {
      let currentCopy = 0;
      printWindow.onafterprint = () => {
        if (currentCopy === 0) {
          currentCopy = 1;
          const prompt = doc.createElement("main");
          prompt.className = "print-prompt";
          const message = doc.createElement("p");
          message.textContent = "Retira el ticket de COCINA y confirma para imprimir el ticket del CLIENTE.";
          const button = doc.createElement("button");
          button.type = "button";
          button.textContent = "Ya retiré Cocina · Imprimir Cliente";
          button.onclick = () => printCopy(1);
          prompt.append(message, button);
          doc.body.replaceChildren(prompt);
        } else {
          printWindow.close();
        }
      };
      doc.body.replaceChildren(buildTicket(copyLabels[0]));
    }
    printWindow.focus();
    printWindow.setTimeout(() => printWindow.print(), 100);
  };
  const updateBusiness = async () => {
    const operatingDayStart =
      bizForm.operatingDayStart ?? DEFAULT_OPERATING_DAY_START;
    const operatingDayEnd = bizForm.operatingDayEnd ?? DEFAULT_OPERATING_DAY_END;
    if (!isValidOperatingHours(operatingDayStart, operatingDayEnd)) {
      announce("Configura horas válidas y diferentes para inicio y cierre del día operativo");
      return;
    }
    const pending = {
      ...bizForm,
      operatingDayStart,
      operatingDayEnd,
      cloudPending: Boolean(cloudIdentity),
    };
    setBizForm(pending);
    await db.businesses.put(pending);
    if (cloudIdentity && navigator.onLine) {
      try {
        await saveBusinessToCloud(pending);
        await db.businesses.update(pending.id, { cloudPending: false });
        announce("Datos del negocio actualizados en la nube");
      } catch {
        announce(
          "Guardado en este equipo; se reintentará al recuperar internet"
        );
      }
    } else
      announce(
        cloudIdentity
          ? "Guardado en este equipo; pendiente de conexión"
          : "Datos del negocio guardados en este equipo"
      );
  };
  const updateDeviceLimit = async () => {
    const deviceLimit = Number(bizForm.deviceLimit);
    if (
      !Number.isInteger(deviceLimit) ||
      deviceLimit < 1 ||
      deviceLimit > 1000
    ) {
      announce("El límite debe ser un número entero entre 1 y 1000");
      return;
    }
    if (!cloudIdentity) {
      await db.businesses.update(activeBizId, { deviceLimit });
      announce("Límite de equipos guardado en este equipo");
      return;
    }
    if (cloudIdentity.isPlatformAdmin !== true) {
      announce("Sólo el superadministrador puede cambiar este límite");
      return;
    }
    if (!navigator.onLine) {
      announce("Necesitas conexión para guardar el límite de equipos");
      return;
    }
    try {
      await setPlatformDeviceLimit(activeBizId, deviceLimit);
      await db.businesses.update(activeBizId, { deviceLimit });
      announce("Límite de equipos actualizado en la nube");
    } catch (error) {
      console.error("No se pudo actualizar el límite de equipos", error);
      announce(
        "No se pudo guardar el límite; revisa tu conexión y vuelve a intentarlo"
      );
    }
  };
  const saveProduct = async () => {
    const price = Number(prodForm.price);
    if (!prodForm.name.trim() || !Number.isFinite(price) || price < 0) {
      announce("Ingresa nombre y precio válido");
      return;
    }
    const row: LocalProduct = {
      ...(editing || ({} as LocalProduct)),
      id: editing?.id || makeId(),
      businessId: business.id,
      name: prodForm.name,
      category: prodForm.category || "General",
      price,
      icon: prodForm.icon || "🍽️",
      desc: prodForm.desc,
      image: prodForm.image || undefined,
      variants: editing?.variants || [],
      ingredients: editing?.ingredients || [],
      extras: editing?.extras || [],
      active: true,
    };
    const pendingRow = { ...row, cloudPending: Boolean(cloudIdentity) };
    await db.products.put(pendingRow);
    if (cloudIdentity && navigator.onLine) {
      try {
        await saveProductToCloud(pendingRow);
        await db.products.update(row.id, { cloudPending: false });
        announce("Producto guardado en la nube");
      } catch {
        announce(
          "Producto guardado localmente; se sincronizará al recuperar internet"
        );
      }
    } else
      announce(
        cloudIdentity
          ? "Producto guardado localmente; pendiente de conexión"
          : "Producto guardado localmente"
      );
    setEditing(null);
    setProdForm({
      name: "",
      category: "Hamburguesas",
      price: "",
      icon: "🍽️",
      desc: "",
      image: "",
    });
  };
  const startEdit = (p: LocalProduct) => {
    setEditing(p);
    setProdForm({
      name: p.name,
      category: p.category,
      price: String(p.price),
      icon: p.icon,
      desc: p.desc || "",
      image: p.image || "",
    });
  };
  const removeProduct = async (product: LocalProduct) => {
    if (cloudIdentity) {
      const hidden = { ...product, active: false, cloudPending: true };
      await db.products.put(hidden);
      if (navigator.onLine)
        try {
          await deleteProductFromCloud(product);
          await db.products.delete(product.id);
          announce("Producto eliminado de la nube");
          return;
        } catch {
          announce(
            "Producto oculto localmente; eliminación pendiente de conexión"
          );
          return;
        }
      announce("Producto oculto localmente; eliminación pendiente de conexión");
    } else {
      await db.products.delete(product.id);
      announce("Producto eliminado");
    }
  };
  const addBusiness = async () => {
    if (cloudIdentity) {
      announce("Los negocios nuevos se crean desde /superadmin");
      return;
    }
    if (!newBizName.trim()) return;
    const b: Business = {
      id: makeId(),
      name: newBizName.trim(),
      subtitle: "Nuevo negocio",
      footer: "¡Gracias por su compra!",
      currency: "MXN",
      logo: "🏪",
      deviceLimit: 1,
      createdAt: new Date().toISOString(),
      phone: "",
      ticketCopies: 2,
    };
    await db.businesses.add(b);
    localStorage.setItem("antojitos-active-business", b.id);
    setNewBizName("");
    setModal(null);
    announce("Negocio creado en este dispositivo");
  };
  const createActivation = async () => {
    try {
      const url = await createDeviceActivation(
        business.id,
        business.deviceLimit
      );
      setActivationCode(url);
      announce("QR real creado; caduca en 15 minutos");
    } catch (caught) {
      announce(
        caught instanceof Error ? caught.message : "No se pudo crear el QR"
      );
    }
  };
  const reloadCloudAdmin = async () => {
    if (!cloudIdentity || !navigator.onLine) return;
    try {
      const [members, devices] = await Promise.all([
        listBusinessMembers(activeBizId),
        cloudIdentity.isPlatformAdmin === true
          ? listBusinessDevices(activeBizId)
          : Promise.resolve([] as CloudDevice[]),
      ]);
      setCloudMembers(members);
      setCloudDevices(devices);
    } catch (caught) {
      announce(
        caught instanceof Error
          ? caught.message
          : "No se pudo actualizar la administración"
      );
    }
  };
  const sendInvite = async () => {
    if (!inviteName.trim()) {
      announce("Escribe el nombre de la persona");
      return;
    }
    if (inviteMethod === "email" && !inviteEmail.trim()) {
      announce("Escribe el correo electrónico");
      return;
    }
    if (inviteMethod === "whatsapp" && !invitePhone.trim()) {
      announce(
        "Escribe el teléfono con código de país, por ejemplo +525512345678"
      );
      return;
    }
    if (inviteMethod === "manual" && !inviteUsername.trim()) {
      announce("Escribe un usuario de acceso");
      return;
    }
    if (
      inviteMethod === "whatsapp" &&
      !window.confirm(
        `Se creará una cuenta vinculada a ${invitePhone.trim()}. ¿Confirmas que este número pertenece a ${inviteName.trim()} y tiene WhatsApp?`
      )
    )
      return;
    const whatsappTab =
      inviteMethod === "whatsapp" ? window.open("about:blank", "_blank") : null;
    try {
      const result = await inviteBusinessMember(activeBizId, {
        mode: inviteMethod,
        displayName: inviteName,
        email: inviteMethod === "email" ? inviteEmail : undefined,
        phone: inviteMethod === "whatsapp" ? invitePhone : undefined,
        username: inviteMethod === "manual" ? inviteUsername : undefined,
        role: inviteRole,
      });
      if (inviteMethod === "email") {
        setInviteEmail("");
        announce(
          result.existing_account
            ? "La cuenta ya existía; se agregó el acceso al negocio y puede entrar con su contraseña actual."
            : "Invitación por correo enviada; la persona deberá aceptar el enlace."
        );
      } else if (inviteMethod === "manual") {
        if (result.temporary_password && result.username)
          setIssuedCredentials({
            login: result.username,
            password: result.temporary_password,
            mode: "manual",
          });
        announce(
          result.existing_account
            ? "Ese usuario ya existía; se agregó al negocio."
            : "Usuario creado. Entrega la contraseña temporal en privado; deberá cambiarla al entrar."
        );
        setInviteUsername("");
      } else {
        const phone = result.phone || invitePhone.trim();
        const login = phone;
        if (result.temporary_password)
          setIssuedCredentials({
            login,
            password: result.temporary_password,
            mode: "whatsapp",
          });
        const credentials = result.temporary_password
          ? `Tu acceso: teléfono ${phone}; contraseña temporal ${result.temporary_password}. Al entrar tendrás que elegir una contraseña nueva.`
          : `Esta cuenta ya existía. Usa tus credenciales actuales; no se generó una contraseña nueva.`;
        const message = `Hola ${inviteName.trim()}, te invitaron a usar Antojitos POS en ${business.name}.
Abre ${location.origin}
${credentials}`;
        const shareUrl = `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
        setWhatsappShareUrl(shareUrl);
        if (whatsappTab) whatsappTab.location.href = shareUrl;
        announce(
          whatsappTab
            ? "Se abrió WhatsApp con la invitación preparada; confirma el envío."
            : "Cuenta creada; abre el enlace de WhatsApp para compartir la invitación."
        );
        setInvitePhone("");
      }
      setInviteName("");
      await reloadCloudAdmin();
    } catch (caught) {
      whatsappTab?.close();
      announce(
        caught instanceof Error
          ? caught.message
          : "No se pudo invitar al usuario"
      );
    }
  };
  const connectPrinter = async () => {
    const agent = navigator.userAgent;
    if (/Android/i.test(agent))
      announce(
        "Redlemon 84530: empareja Printer001 en Bluetooth, activa ESCPrint Service en Impresión de Android y selecciónalo en el diálogo al imprimir. La PWA no puede hacer SPP directo."
      );
    else if (/Windows/i.test(agent))
      announce(
        "Redlemon 84530 en Windows: empareja Printer001 (PIN 0000), instala el controlador POS80 y selecciona su impresora en el diálogo de Windows."
      );
    else
      announce(
        "La PWA usa el diálogo de impresión del sistema; impresoras Bluetooth requieren un servicio o controlador compatible instalado en el dispositivo."
      );
  };
  const exportBackup = async () => {
    const payload = {
      businesses: await db.businesses.toArray(),
      products: await db.products.toArray(),
      sales: await db.sales.toArray(),
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
    );
    a.download = "antojitos-respaldo.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (!ready)
    return (
      <div className="loading-screen">
        <span className="brand-mark">🍔</span>
        <b>Preparando caja offline…</b>
      </div>
    );
  return (
    <div className="pos-app">
      <header className="topbar">
        <div className="brand-block">
          <span className="brand-mark">{business.logo || "🍽️"}</span>
          <div>
            <h1>{business.name}</h1>
            <p>{business.subtitle}</p>
          </div>
        </div>
        <div
          className={`connection-pill ${offlineStatus ? "is-offline" : "is-online"}`}
          title={
            offlineStatus
              ? "Modo sin conexión; los datos quedan guardados en este equipo"
              : "Conexión disponible"
          }
        >
          {offlineStatus ? <WifiOff size={15} /> : <Wifi size={15} />}
          <span>
            {offlineStatus
              ? "Sin conexión"
              : cloudIdentity
                ? "Nube activa"
                : "En este equipo"}
          </span>
        </div>
        <div className="top-actions">
          {cloudIdentity ? (
            <label className="cashier-select">
              {cloudIdentity.displayName || cloudIdentity.email}
              {cloudIdentity.access.length > 1 && (
                <select
                  value={activeBizId}
                  onChange={e => {
                    localStorage.setItem(
                      "antojitos-active-business",
                      e.target.value
                    );
                    location.href = `/?business=${encodeURIComponent(e.target.value)}`;
                  }}
                >
                  {businesses
                    ?.filter(b => allowedBizIds.includes(b.id))
                    .map(b => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              )}
            </label>
          ) : (
            <label className="cashier-select">
              Caja{" "}
              <select
                value={cashier.id}
                onChange={e => {
                  const u = users.find(x => x.id === e.target.value);
                  if (u) {
                    setCashier(u);
                    localStorage.setItem(
                      "antojitos-cashier",
                      JSON.stringify(u)
                    );
                  }
                }}
              >
                {users.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            className="icon-btn"
            onClick={() => {
              setModal("history");
              if (cloudIdentity && navigator.onLine)
                window.dispatchEvent(new Event("antojitos:refresh-cloud"));
            }}
            title="Historial"
          >
            <ReceiptText size={19} />
            <span className="desktop-label">Ventas</span>
            <b>{daySales.length}</b>
          </button>
          {canManageBusiness && (
            <button
              className="icon-btn"
              onClick={() => {
                setBizForm(business);
                setModal("admin");
              }}
              title="Administrar"
            >
              <Settings size={19} />
              <span className="desktop-label">Admin</span>
            </button>
          )}
          <button
            className="icon-btn font-scale-button"
            onClick={() => setTextScale(current => nextTextScale(current))}
            title={`Tamaño de letra ${textScale}%. Toca para cambiar.`}
            aria-label={`Tamaño de letra ${textScale} por ciento. Cambiar tamaño.`}
          >
            <span aria-hidden="true">A+</span>
            <span className="desktop-label"> {textScale}%</span>
          </button>
          {cloudIdentity && cloudIdentity.isPlatformAdmin === true && (
            <a
              className="icon-btn"
              href="/superadmin"
              title="Superadministración"
            >
              <Store size={18} />
              <span className="desktop-label">Global</span>
            </a>
          )}
          <button
            className="icon-btn"
            onClick={() => setDark(!dark)}
            title="Cambiar tema"
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          {cloudIdentity && onCloudSignOut && (
            <button
              className="icon-btn"
              onClick={() => void onCloudSignOut()}
              title="Cerrar sesión"
            >
              Salir
            </button>
          )}
        </div>
      </header>
      {cloudIdentity &&
        cloudIdentity.isPlatformAdmin === true &&
        !deviceAuthorized && (
          <div className="notice-box warning" style={{ margin: "16px 20px 0" }}>
            <b>Acceso administrativo global; caja sin activar</b>
            <p>
              Puedes consultar ventas y configurar los negocios. Para registrar
              ventas desde este equipo, primero actívalo con el QR del negocio.
            </p>
          </div>
        )}
      <main className="pos-layout">
        <section className="catalog-panel">
          <div className="catalog-tools">
            <div className="search-field">
              <Search size={18} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Buscar producto…"
              />
              <button
                onClick={() => setQuery("")}
                aria-label="Limpiar búsqueda"
              >
                <X size={15} />
              </button>
            </div>
            <div className="category-row">
              {categories.map(c => (
                <button
                  key={c}
                  className={
                    category === c ? "category-chip active" : "category-chip"
                  }
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="product-grid">
            {filtered.map(p => (
              <button
                className="product-card"
                key={p.id}
                onClick={() => openCustomize(p)}
              >
                <div className="product-visual">
                  {p.image ? (
                    <img src={p.image} alt="" />
                  ) : (
                    <span>{p.icon || "🍽️"}</span>
                  )}
                  <span className="add-dot">
                    <Plus size={16} />
                  </span>
                </div>
                <div className="product-info">
                  <small>{p.category}</small>
                  <strong>{p.name}</strong>
                  <span>{p.desc}</span>
                  <b>{formatMoney(p.price)}</b>
                </div>
              </button>
            ))}
          </div>
          {filtered.length === 0 && (
            <div className="empty-state">
              <span>🍽️</span>
              <b>No encontramos productos</b>
              <button
                className="text-button"
                onClick={() => {
                  setQuery("");
                  setCategory("Todos");
                }}
              >
                Ver todo el menú
              </button>
            </div>
          )}
        </section>
        <aside className="cart-panel">
          <CartContents
            cart={cart}
            total={subtotal}
            setCart={setCart}
            checkout={() => {
              setShippingFee(0);
              setDeliveryType("pickup");
              setCustomerName("");
              setCustomerPhone("");
              setDeliveryAddress("");
              setPaymentStatus("paid");
              setPay("Efectivo");
              setReceived(subtotal);
              setModal("checkout");
            }}
            clear={() => setCart([])}
            checkoutDisabled={!canCreateSale}
          />
        </aside>
      </main>
      <div className="mobile-cartbar">
        <button onClick={() => setDrawer(true)}>
          <span className="cart-count">{count}</span>
          <span>Ver comanda</span>
          <b>{formatMoney(subtotal)}</b>
          <ChevronDown size={16} />
        </button>
      </div>
      {drawer && (
        <div className="drawer-backdrop" onClick={() => setDrawer(false)}>
          <div className="mobile-drawer" onClick={e => e.stopPropagation()}>
            <button className="close-drawer" onClick={() => setDrawer(false)}>
              <X /> Cerrar comanda
            </button>
            <CartContents
              cart={cart}
              total={subtotal}
              setCart={setCart}
              checkout={() => {
              setDrawer(false);
              setShippingFee(0);
              setDeliveryType("pickup");
              setCustomerName("");
              setCustomerPhone("");
              setDeliveryAddress("");
              setPaymentStatus("paid");
              setPay("Efectivo");
              setReceived(subtotal);
                setModal("checkout");
              }}
              clear={() => setCart([])}
              checkoutDisabled={!canCreateSale}
            />
          </div>
        </div>
      )}
      {modal === "customize" && selected && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div
            className="dialog customize-dialog"
            onClick={e => e.stopPropagation()}
          >
            <div className="dialog-head">
              <div>
                <small>PERSONALIZA TU ORDEN</small>
                <h2>{selected.name}</h2>
                <p>Base {formatMoney(selected.price)}</p>
              </div>
              <button className="icon-btn" onClick={() => setModal(null)}>
                <X />
              </button>
            </div>
            <div className="dialog-body">
              {!!selected.variants?.length && (
                <section className="option-group">
                  <h3>Elige opción</h3>
                  <div className="option-list">
                    {selected.variants.map(v => (
                      <button
                        className={variant === v ? "option selected" : "option"}
                        key={v}
                        onClick={() => setVariant(v)}
                      >
                        {v}
                        {variant === v && <Check size={15} />}
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {!!selected.ingredients?.length && (
                <section className="option-group">
                  <h3>Quitar ingredientes</h3>
                  <div className="option-list">
                    {selected.ingredients.map(i => (
                      <button
                        className={
                          removed.includes(i) ? "option removed" : "option"
                        }
                        key={i}
                        onClick={() =>
                          setRemoved(x =>
                            x.includes(i) ? x.filter(y => y !== i) : [...x, i]
                          )
                        }
                      >
                        {removed.includes(i) ? "Sin " : ""}
                        {i}
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {!!selected.extras?.length && (
                <section className="option-group">
                  <h3>Extras</h3>
                  <div className="option-list">
                    {selected.extras.map((x, i) => (
                      <button
                        className={
                          extras.some(y => y.name === x.name)
                            ? "option selected"
                            : "option"
                        }
                        key={i}
                        onClick={() =>
                          setExtras(cur =>
                            cur.some(y => y.name === x.name)
                              ? cur.filter(y => y.name !== x.name)
                              : [...cur, x]
                          )
                        }
                      >
                        {x.name} +{formatMoney(x.price)}
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <label className="field-label">
                Nota para cocina
                <input
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="Ej. salsa aparte"
                />
              </label>
            </div>
            <div className="dialog-foot">
              <div className="qty-stepper">
                <button onClick={() => setQty(Math.max(1, qty - 1))}>
                  <Minus size={16} />
                </button>
                <b>{qty}</b>
                <button onClick={() => setQty(qty + 1)}>
                  <Plus size={16} />
                </button>
              </div>
              <button
                className="primary-btn grow"
                onClick={() =>
                  addToCart({
                    key: makeId(),
                    product: selected,
                    qty,
                    variant,
                    removed,
                    extras,
                    note,
                  })
                }
              >
                Agregar ·{" "}
                {formatMoney(
                  (selected.price + extras.reduce((a, x) => a + x.price, 0)) *
                    qty
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {modal === "checkout" && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div
            className="dialog checkout-dialog"
            onClick={e => e.stopPropagation()}
          >
            <div className="dialog-head">
              <div>
                <small>REGISTRAR VENTA</small>
                <h2>Cobrar orden</h2>
              </div>
              <button className="icon-btn" onClick={() => setModal(null)}>
                <X />
              </button>
            </div>
            <section className="option-group">
              <h3>Tipo de entrega</h3>
              <p className="checkout-help">
                El modo de entrega es independiente del cargo. Puedes registrar domicilio con envío gratuito.
              </p>
              <div className="option-list">
                <button
                  className={deliveryType === "pickup" ? "option selected" : "option"}
                  onClick={() => {
                    setDeliveryType("pickup");
                    setShippingFee(0);
                    setDeliveryAddress("");
                    if (paymentStatus === "pay_on_delivery") {
                      setPaymentStatus("paid");
                      setPay("Efectivo");
                      setReceived(subtotal);
                    }
                  }}
                >
                  Recoger en local
                </button>
                <button
                  className={deliveryType === "delivery" ? "option selected" : "option"}
                  onClick={() => setDeliveryType("delivery")}
                >
                  Entrega a domicilio
                </button>
              </div>
            </section>
            <label className="field-label delivery-address-field">
              Nombre del cliente <span aria-hidden="true">*</span>
              <input
                required
                maxLength={100}
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                placeholder="Nombre para identificar la venta"
              />
            </label>
            <label className="field-label delivery-address-field">
              Teléfono del cliente <small>(opcional)</small>
              <input
                type="tel"
                maxLength={30}
                value={customerPhone}
                onChange={e => setCustomerPhone(e.target.value)}
                placeholder="Ej. 5512345678"
              />
            </label>
            {deliveryType === "delivery" && (
              <>
                <section className="option-group">
                  <h3>Cargo de envío</h3>
                  <div className="option-list">
                    {[0, 10, 15, 20, 25, 30, 35].map(amount => (
                      <button
                        className={shippingFee === amount ? "option selected" : "option"}
                        key={amount}
                        onClick={() => {
                          setShippingFee(amount);
                          if (paymentStatus === "paid" && pay === "Efectivo" && received === total)
                            setReceived(subtotal + amount);
                        }}
                      >
                        {amount === 0 ? "Gratis" : `$${amount}`}
                      </button>
                    ))}
                  </div>
                </section>
                <label className="field-label delivery-address-field">
                  Dirección de entrega
                  <textarea
                    required
                    value={deliveryAddress}
                    onChange={e => setDeliveryAddress(e.target.value)}
                    placeholder="Calle, número, colonia y referencias"
                    rows={3}
                  />
                </label>
              </>
            )}
            <div className="total-banner">
              <span>
                {deliveryType === "delivery"
                  ? `Subtotal ${formatMoney(subtotal)} + envío ${formatMoney(shippingFee)}`
                  : "Total a cobrar"}
              </span>
              <strong>{formatMoney(total)}</strong>
            </div>
            <section className="option-group">
              <h3>Estado del pago</h3>
              <div className="option-list">
                <button
                  className={paymentStatus === "paid" ? "option selected" : "option"}
                  onClick={() => {
                    setPaymentStatus("paid");
                    if (pay === "Pago al entregar") setPay("Efectivo");
                    setReceived(total);
                  }}
                >
                  Pagado ahora
                </button>
                {deliveryType === "delivery" && (
                  <button
                    className={paymentStatus === "pay_on_delivery" ? "option selected" : "option"}
                    onClick={() => {
                      setPaymentStatus("pay_on_delivery");
                      setPay("Pago al entregar");
                      setReceived(0);
                    }}
                  >
                    Pago al entregar
                  </button>
                )}
              </div>
            </section>
            {paymentStatus === "paid" && (
              <div className="pay-methods">
                {["Efectivo", "Tarjeta", "Transferencia"].map(m => (
                  <button
                    key={m}
                    className={pay === m ? "pay-choice chosen" : "pay-choice"}
                    onClick={() => {
                      setPay(m);
                      if (m !== "Efectivo") setReceived(total);
                    }}
                  >
                    {m === "Efectivo" ? "💵" : m === "Tarjeta" ? "💳" : "📱"} {m}
                  </button>
                ))}
              </div>
            )}
            {paymentStatus === "paid" && pay === "Efectivo" && (
              <div className="cash-fields">
                <label className="field-label">
                  Efectivo recibido
                  <input
                    type="number"
                    min="0"
                    value={received}
                    onChange={e => setReceived(Number(e.target.value))}
                  />
                </label>
                <div className="quick-cash">
                  {["Exacto", 50, 100, 200, 500].map(n => (
                    <button
                      key={n}
                      onClick={() =>
                        setReceived(n === "Exacto" ? total : Number(n))
                      }
                    >
                      {n === "Exacto" ? n : `$${n}`}
                    </button>
                  ))}
                </div>
                <p className="change-line">
                  Cambio{" "}
                  <strong>{formatMoney(Math.max(0, received - total))}</strong>
                </p>
              </div>
            )}
            <div className="dialog-foot">
              <button
                className="secondary-btn grow"
                onClick={() => setModal(null)}
              >
                Cancelar
              </button>
              <button
                className="primary-btn grow"
                onClick={() => void completeSale()}
              >
                <Check size={18} /> {paymentStatus === "paid" ? "Cobrar y guardar" : "Guardar pendiente"}
              </button>
            </div>
            <p className="offline-note">
              La venta se guarda primero en este equipo y se sincroniza al
              recuperar internet.
            </p>
          </div>
        </div>
      )}
      {modal === "history" && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div
            className="dialog wide-dialog"
            onClick={e => e.stopPropagation()}
          >
            <div className="dialog-head">
              <div>
                <small>{historyAllDates ? "RESUMEN HISTÓRICO" : "RESUMEN DEL DÍA OPERATIVO"}</small>
                <h2>Historial de ventas</h2>
              </div>
              <button className="icon-btn" onClick={() => setModal(null)}>
                <X />
              </button>
            </div>
            <div className="sale-actions" style={{ justifyContent: "space-between", gap: 8, margin: "0 14px 10px", flexWrap: "wrap" }}>
              {canViewAllHistory && (
                <label className="text-button">
                  <input
                    type="checkbox"
                    checked={historyAllDates}
                    onChange={event => {
                      setHistoryAllDates(event.target.checked);
                      setShowPendingOnly(false);
                      setSelectedPendingSaleIds([]);
                    }}
                  />
                  Todas las fechas
                </label>
              )}
              <label className="field-label" style={{ margin: 0 }}>
                Fecha de operación
                <input
                  type="date"
                  value={historyDate}
                  disabled={historyAllDates}
                  onChange={event => {
                    setHistoryDate(event.target.value);
                    setShowPendingOnly(false);
                    setSelectedPendingSaleIds([]);
                  }}
                />
              </label>
            </div>
            {!historyAllDates && (
              <small className="offline-note" style={{ margin: "0 14px 10px" }}>
                Turno {operatingDayStart}–{operatingDayEnd} (hora local)
              </small>
            )}
            <div className="summary-stats">
              <div>
                <small>Cobrado</small>
                <strong>{formatMoney(historySummary.collectedTotal)}</strong>
              </div>
              <div>
                <small>Vendido</small>
                <strong>{formatMoney(historySummary.salesTotal)}</strong>
              </div>
              <div>
                <small>Por cobrar</small>
                <strong>{formatMoney(historySummary.pendingTotal)}</strong>
              </div>
              <div>
                <small>Órdenes</small>
                <strong>{historySummary.orderCount}</strong>
              </div>
              <div>
                <small>Pago al entregar</small>
                <strong>{historySummary.payOnDeliveryCount}</strong>
              </div>
            </div>
              <div className="sale-actions" style={{ justifyContent: "space-between", margin: "12px 0" }}>
                <button
                  className={showPendingOnly ? "text-button active" : "text-button"}
                  onClick={() => setShowPendingOnly(value => !value)}
                >
                  {showPendingOnly
                    ? "Mostrar todas las ventas"
                    : `Solo pendientes de cobro · todas las fechas (${pendingSales.length}) · ${formatMoney(pendingSales.reduce((sum, sale) => sum + sale.total, 0))}`}
                </button>
              </div>
              {showPendingOnly && canManageSales && pendingSales.length > 0 && (
                <div className="sale-actions" style={{ gap: 8, alignItems: "center", margin: "0 0 12px" }}>
                  <label className="text-button">
                    <input
                      type="checkbox"
                      checked={selectedPendingSaleIds.length === pendingSales.length}
                      onChange={event =>
                        setSelectedPendingSaleIds(
                          event.target.checked ? pendingSales.map(sale => sale.id) : []
                        )
                      }
                    />
                    Todas ({pendingSales.length})
                  </label>
                  <select
                    value={batchPaymentMethod}
                    onChange={event =>
                      setBatchPaymentMethod(
                        event.target.value as "Efectivo" | "Tarjeta" | "Transferencia"
                      )
                    }
                  >
                    <option>Efectivo</option>
                    <option>Tarjeta</option>
                    <option>Transferencia</option>
                  </select>
                  <button className="text-button" onClick={() => void markAllPendingSalesPaid()}>
                    Confirmar {selectedPendingSaleIds.length || pendingSales.length}
                  </button>
                </div>
              )}
            <div className="sale-list">
              {visibleSales.length === 0 ? (
                <p className="empty-copy">
                  {showPendingOnly
                    ? "No hay ventas pendientes de cobro."
                    : "Todavía no hay ventas. Cada venta se conservará en este equipo."}
                </p>
              ) : (
                visibleSales.map(s => (
                  <div className="sale-row" key={s.id}>
                    {s.paymentStatus === "pay_on_delivery" && canManageSales && (
                      <input
                        type="checkbox"
                        checked={selectedPendingSaleIds.includes(s.id)}
                        onChange={event =>
                          setSelectedPendingSaleIds(current =>
                            event.target.checked
                              ? [...new Set([...current, s.id])]
                              : current.filter(id => id !== s.id)
                          )
                        }
                        aria-label={`Seleccionar venta ${s.folio}`}
                      />
                    )}
                    <div>
                      <strong>#{s.folio}</strong>
                      <small>
                        {new Date(s.createdAt).toLocaleString("es-MX")} ·{" "}
                        {s.cashierName} · {s.deliveryType === "delivery" ? `Domicilio${s.customerName ? ` · ${s.customerName}` : ""}` : "Recoger"}
                      </small>
                      <small>
                        {(s.items as any[])
                          .map(item => `${Number(item?.qty) || 1}× ${item?.product?.name ?? "Producto"}`)
                          .join(" · ")}
                      </small>
                      {(s.customerName || s.customerPhone || s.deliveryAddress) && (
                        <small>
                          Cliente: {s.customerName || "Sin nombre"}
                          {s.customerPhone ? ` · Tel: ${s.customerPhone}` : ""}
                          {s.deliveryAddress ? ` · Domicilio: ${s.deliveryAddress}` : ""}
                        </small>
                      )}
                      <small>
                        {s.paymentStatus === "pay_on_delivery"
                          ? "PENDIENTE DE PAGO · Pago al entregar"
                          : `PAGADA · ${s.paymentMethod}`}
                        {!cloudIdentity
                          ? " · Sólo en este equipo"
                          : s.syncStatus === "pending"
                            ? " · Sincronización pendiente"
                            : s.syncStatus === "failed"
                              ? " · Error de sincronización"
                              : s.syncStatus === "conflict"
                                ? " · Conflicto: requiere revisión"
                                : " · Sincronizada"}
                      </small>
                      {s.syncError && s.syncStatus !== "synced" && (
                        <small>{s.syncError}</small>
                      )}
                      {s.voidedAt && (
                        <small style={{ color: "#b91c1c" }}>
                          ANULADA · {s.voidReason || "Sin motivo"} · {s.voidedBy || "autor no disponible"} · {new Date(s.voidedAt).toLocaleString("es-MX")}
                        </small>
                      )}
                    </div>
                    <b
                      style={{
                        color: s.voidedAt ? "#b91c1c" : undefined,
                        textDecoration: s.voidedAt ? "line-through" : undefined,
                      }}
                    >
                      {formatMoney(s.total)}
                    </b>
                    <div className="sale-actions">
                      {!s.voidedAt && (
                        <>
                          <button
                            className="icon-btn small"
                            onClick={() => printSale(s)}
                            title="Reimprimir ticket"
                          >
                            <Printer size={17} />
                          </button>
                          {canManageSales && (
                            <>
                              <button className="text-button" onClick={() => beginSaleEdit(s)}>
                                Editar
                              </button>
                              {s.paymentStatus === "pay_on_delivery" && (
                                <button className="text-button" onClick={() => void markSalePaid(s)}>
                                  Marcar pagada
                                </button>
                              )}
                              <button className="text-button" onClick={() => void voidSale(s)}>
                                Anular
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                    {s.syncStatus === "conflict" && cloudIdentity && canManageSales && (
                      <div className="sale-actions">
                        <button
                          className="text-button"
                          disabled={!navigator.onLine}
                          onClick={() => void handleSaleConflict(s, "remote")}
                        >
                          Usar versión de nube
                        </button>
                        <button
                          className="text-button"
                          disabled={!navigator.onLine}
                          onClick={() => void handleSaleConflict(s, "local")}
                        >
                          Aplicar cambios locales…
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
            <div className="dialog-foot">
              <button
                className="secondary-btn"
                onClick={() => void exportBackup()}
              >
                Exportar respaldo JSON
              </button>
              <button className="primary-btn" onClick={() => setModal(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      {editingSale && saleDraft && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 50 }}
          onClick={() => {
            setEditingSale(null);
            setSaleDraft(null);
          }}
        >
          <section
            className="dialog wide-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sale-edit-title"
            onClick={event => event.stopPropagation()}
          >
            <div className="dialog-head">
              <div>
                <small>CAMBIO AUDITADO · IDENTIDAD ORIGINAL INTACTA</small>
                <h2 id="sale-edit-title">Editar venta #{editingSale.folio}</h2>
              </div>
              <button
                className="icon-btn"
                onClick={() => {
                  setEditingSale(null);
                  setSaleDraft(null);
                }}
                aria-label="Cerrar edición"
              >
                <X />
              </button>
            </div>
            <div className="dialog-body">
              <p className="checkout-help">
                Folio, fecha de venta, cajero original y dispositivo se conservan. La edición se guarda primero en este equipo.
              </p>
              <h3>Artículos</h3>
              {saleDraft.lines.map((line, index) => {
                const original = line.original as any;
                const preserved = [
                  original?.variant ? `Opción: ${original.variant}` : "",
                  Array.isArray(original?.extras) && original.extras.length
                    ? `Extras: ${original.extras.map((extra: any) => extra.name).join(", ")}`
                    : "",
                  Array.isArray(original?.removed) && original.removed.length
                    ? `Sin: ${original.removed.join(", ")}`
                    : "",
                  original?.note ? `Nota: ${original.note}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <div className="sale-row" key={index}>
                    <label className="field-label">
                      Producto
                      <input
                        required
                        value={line.name}
                        onChange={event =>
                          setSaleDraft(current =>
                            current
                              ? {
                                  ...current,
                                  lines: current.lines.map((entry, entryIndex) =>
                                    entryIndex === index
                                      ? { ...entry, name: event.target.value }
                                      : entry
                                  ),
                                }
                              : current
                          )
                        }
                      />
                    </label>
                    <label className="field-label">
                      Precio base
                      <input
                        required
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.price}
                        onChange={event =>
                          setSaleDraft(current =>
                            current
                              ? {
                                  ...current,
                                  lines: current.lines.map((entry, entryIndex) =>
                                    entryIndex === index
                                      ? { ...entry, price: event.target.value }
                                      : entry
                                  ),
                                }
                              : current
                          )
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
                          setSaleDraft(current =>
                            current
                              ? {
                                  ...current,
                                  lines: current.lines.map((entry, entryIndex) =>
                                    entryIndex === index
                                      ? { ...entry, qty: event.target.value }
                                      : entry
                                  ),
                                }
                              : current
                          )
                        }
                      />
                    </label>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() =>
                        setSaleDraft(current =>
                          current
                            ? {
                                ...current,
                                lines: current.lines.filter((_, i) => i !== index),
                              }
                            : current
                        )
                      }
                    >
                      Quitar
                    </button>
                    {preserved && <small>{preserved} (se conserva)</small>}
                  </div>
                );
              })}
              <button
                className="secondary-btn"
                type="button"
                onClick={() =>
                  setSaleDraft(current =>
                    current
                      ? {
                          ...current,
                          lines: [
                            ...current.lines,
                            {
                              name: "",
                              price: "0",
                              qty: "1",
                              original: { product: {}, extras: [], removed: [], note: "" },
                            },
                          ],
                        }
                      : current
                  )
                }
              >
                <Plus size={16} /> Agregar artículo
              </button>
              <div className="form-grid">
                <label className="field-label">
                  Tipo de entrega
                  <select
                    value={saleDraft.deliveryType}
                    onChange={event => {
                      const next = event.target.value as "pickup" | "delivery";
                      setSaleDraft(current =>
                        current
                          ? {
                              ...current,
                              deliveryType: next,
                              ...(next === "pickup"
                                ? {
                                    deliveryAddress: "",
                                    shippingFee: "0",
                                    paymentStatus: "paid" as const,
                                    paymentMethod:
                                      current.paymentMethod === "Pago al entregar"
                                        ? "Efectivo"
                                        : current.paymentMethod,
                                  }
                                : {}),
                            }
                          : current
                      );
                    }}
                  >
                    <option value="pickup">Recoger en local</option>
                    <option value="delivery">Entrega a domicilio</option>
                  </select>
                </label>
                {saleDraft.deliveryType === "delivery" && (
                  <label className="field-label">
                    Cargo de envío
                    <select
                      value={saleDraft.shippingFee}
                      onChange={event =>
                        setSaleDraft(current =>
                          current ? { ...current, shippingFee: event.target.value } : current
                        )
                      }
                    >
                      {[0, 10, 15, 20, 25, 30, 35].map(amount => (
                        <option key={amount} value={amount}>
                          {amount === 0 ? "Gratis" : formatMoney(amount)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="field-label">
                  Nombre del cliente *
                  <input
                    required
                    value={saleDraft.customerName}
                    onChange={event =>
                      setSaleDraft(current =>
                        current ? { ...current, customerName: event.target.value } : current
                      )
                    }
                  />
                </label>
                <label className="field-label">
                  Teléfono del cliente (opcional)
                  <input
                    type="tel"
                    value={saleDraft.customerPhone}
                    onChange={event =>
                      setSaleDraft(current =>
                        current ? { ...current, customerPhone: event.target.value } : current
                      )
                    }
                  />
                </label>
                {saleDraft.deliveryType === "delivery" && (
                  <label className="field-label">
                    Dirección
                    <textarea
                      required
                      value={saleDraft.deliveryAddress}
                      onChange={event =>
                        setSaleDraft(current =>
                          current ? { ...current, deliveryAddress: event.target.value } : current
                        )
                      }
                    />
                  </label>
                )}
                <label className="field-label">
                  Estado del pago
                  <select
                    value={saleDraft.paymentStatus}
                    onChange={event => {
                      const status = event.target.value as "paid" | "pay_on_delivery";
                      setSaleDraft(current =>
                        current
                          ? {
                              ...current,
                              paymentStatus: status,
                              paymentMethod:
                                status === "pay_on_delivery"
                                  ? "Pago al entregar"
                                  : current.paymentMethod === "Pago al entregar"
                                    ? "Efectivo"
                                    : current.paymentMethod,
                              received:
                                status === "pay_on_delivery"
                                  ? "0"
                                  : String(saleDraftTotal),
                            }
                          : current
                      );
                    }}
                  >
                    <option value="paid">Pagada</option>
                    {saleDraft.deliveryType === "delivery" && (
                      <option value="pay_on_delivery">Pago al entregar</option>
                    )}
                  </select>
                </label>
                {saleDraft.paymentStatus === "paid" && (
                  <label className="field-label">
                    Método de pago
                    <select
                      value={saleDraft.paymentMethod}
                      onChange={event =>
                        setSaleDraft(current =>
                          current
                            ? {
                                ...current,
                                paymentMethod: event.target.value,
                                received:
                                  event.target.value === "Efectivo"
                                    ? current.received
                                    : String(saleDraftTotal),
                              }
                            : current
                        )
                      }
                    >
                      <option value="Efectivo">Efectivo</option>
                      <option value="Tarjeta">Tarjeta</option>
                      <option value="Transferencia">Transferencia</option>
                    </select>
                  </label>
                )}
                {saleDraft.paymentStatus === "paid" && saleDraft.paymentMethod === "Efectivo" && (
                  <label className="field-label">
                    Efectivo recibido
                    <input
                      type="number"
                      min={saleDraftTotal}
                      step="0.01"
                      value={saleDraft.received}
                      onChange={event =>
                        setSaleDraft(current =>
                          current ? { ...current, received: event.target.value } : current
                        )
                      }
                    />
                  </label>
                )}
              </div>
              <div className="total-banner">
                <span>Total actualizado</span>
                <strong>{formatMoney(saleDraftTotal)}</strong>
              </div>
            </div>
            <div className="dialog-foot">
              <button
                className="secondary-btn grow"
                onClick={() => {
                  setEditingSale(null);
                  setSaleDraft(null);
                }}
              >
                Descartar
              </button>
              <button className="primary-btn grow" onClick={() => void saveSaleChanges()}>
                Guardar cambios
              </button>
            </div>
          </section>
        </div>
      )}
      {modal === "admin" && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div
            className="dialog admin-dialog"
            onClick={e => e.stopPropagation()}
          >
            <div className="dialog-head">
              <div>
                <small>PANEL DEL NEGOCIO</small>
                <h2>Administración</h2>
              </div>
              <button className="icon-btn" onClick={() => setModal(null)}>
                <X />
              </button>
            </div>
            <div className="admin-tabs">
              {[
                ["business", "Negocio", Store],
                ["products", "Menú", Package],
                ["devices", "Dispositivos", Smartphone],
                ["users", "Usuarios", Users],
                ["printer", "Impresora", Printer],
                ["cloud", "Supabase", RefreshCw],
              ].map(([id, label, Icon]: any) => (
                <button
                  className={tab === id ? "admin-tab active" : "admin-tab"}
                  key={id}
                  onClick={() => setTab(id)}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>
            <div className="admin-content">
              {tab === "business" && (
                <>
                  <div className="form-grid">
                    <label className="field-label">
                      Nombre
                      <input
                        value={bizForm.name}
                        onChange={e =>
                          setBizForm({ ...bizForm, name: e.target.value })
                        }
                      />
                    </label>
                    <label className="field-label">
                      Giro / subtítulo
                      <input
                        value={bizForm.subtitle}
                        onChange={e =>
                          setBizForm({ ...bizForm, subtitle: e.target.value })
                        }
                      />
                    </label>
                    <label className="field-label">
                      Pie de ticket
                      <input
                        value={bizForm.footer}
                        onChange={e =>
                          setBizForm({ ...bizForm, footer: e.target.value })
                        }
                      />
                    </label>
                    <label className="field-label">
                      Celular del negocio
                      <input
                        type="tel"
                        value={bizForm.phone ?? ""}
                        onChange={e =>
                          setBizForm({ ...bizForm, phone: e.target.value })
                        }
                        placeholder="Ej. 55 1234 5678"
                      />
                    </label>
                    <label className="field-label">
                      Icono / logo
                      <input
                        value={bizForm.logo}
                        onChange={e =>
                          setBizForm({ ...bizForm, logo: e.target.value })
                        }
                      />
                    </label>
                    <label className="field-label">
                      Inicio del día operativo
                      <input
                        type="time"
                        step="60"
                        required
                        value={bizForm.operatingDayStart?.slice(0, 5) ?? DEFAULT_OPERATING_DAY_START}
                        onChange={e =>
                          setBizForm({ ...bizForm, operatingDayStart: e.target.value })
                        }
                      />
                    </label>
                    <label className="field-label">
                      Fin del día operativo
                      <input
                        type="time"
                        step="60"
                        required
                        value={bizForm.operatingDayEnd?.slice(0, 5) ?? DEFAULT_OPERATING_DAY_END}
                        onChange={e =>
                          setBizForm({ ...bizForm, operatingDayEnd: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <p className="offline-note">
                    El horario usa la hora local del equipo. Si el fin es anterior al inicio, el día operativo continúa después de medianoche; las ventas fuera del horario aparecen en “Todas las fechas”.
                  </p>
                  <button
                    className="primary-btn"
                    onClick={() => void updateBusiness()}
                  >
                    {cloudIdentity
                      ? "Guardar cambios del negocio"
                      : "Guardar en este equipo"}
                  </button>
                  {cloudIdentity ? (
                    <div className="notice-box">
                      <b>Negocios de la plataforma</b>
                      <p>
                        Los negocios se crean desde el panel global. Este panel
                        administra el negocio seleccionado, su perfil y su menú.
                      </p>
                      {cloudIdentity?.isPlatformAdmin === true && (
                        <a className="text-button" href="/superadmin">
                          Abrir superadministración
                        </a>
                      )}
                    </div>
                  ) : (
                    <>
                      <hr />
                      <h3>Negocios en este equipo</h3>
                      <div className="new-business-row">
                        <input
                          value={newBizName}
                          onChange={e => setNewBizName(e.target.value)}
                          placeholder="Nombre del nuevo negocio"
                        />
                        <button
                          className="secondary-btn"
                          onClick={() => void addBusiness()}
                        >
                          <Plus size={16} /> Agregar
                        </button>
                      </div>
                      {(businesses || []).map(b => (
                        <div className="simple-row" key={b.id}>
                          <span>
                            {b.logo} {b.name}
                          </span>
                          <button
                            className="text-button"
                            onClick={() => {
                              localStorage.setItem(
                                "antojitos-active-business",
                                b.id
                              );
                              setModal(null);
                              location.reload();
                            }}
                          >
                            Abrir
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}
              {tab === "products" && (
                <>
                  <div className="product-editor">
                    <h3>{editing ? "Editar producto" : "Agregar producto"}</h3>
                    <div className="form-grid">
                      <label className="field-label">
                        Nombre
                        <input
                          value={prodForm.name}
                          onChange={e =>
                            setProdForm({ ...prodForm, name: e.target.value })
                          }
                          placeholder="Ej. Torta especial"
                        />
                      </label>
                      <label className="field-label">
                        Categoría
                        <input
                          list="categories"
                          value={prodForm.category}
                          onChange={e =>
                            setProdForm({
                              ...prodForm,
                              category: e.target.value,
                            })
                          }
                        />
                        <datalist id="categories">
                          {categories.map(c => (
                            <option key={c} />
                          ))}
                        </datalist>
                      </label>
                      <label className="field-label">
                        Precio {business.currency}
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={prodForm.price}
                          onChange={e =>
                            setProdForm({ ...prodForm, price: e.target.value })
                          }
                        />
                      </label>
                      <label className="field-label">
                        Icono emoji
                        <input
                          value={prodForm.icon}
                          onChange={e =>
                            setProdForm({ ...prodForm, icon: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    <label className="field-label">
                      Descripción
                      <input
                        value={prodForm.desc}
                        onChange={e =>
                          setProdForm({ ...prodForm, desc: e.target.value })
                        }
                      />
                    </label>
                    <label className="field-label">
                      URL de imagen del producto
                      <input
                        type="url"
                        value={prodForm.image}
                        onChange={e =>
                          setProdForm({ ...prodForm, image: e.target.value })
                        }
                        placeholder="https://…"
                      />
                    </label>
                    <div className="new-business-row">
                      <button
                        className="primary-btn"
                        onClick={() => void saveProduct()}
                      >
                        <Plus size={16} />
                        {editing ? "Guardar cambios" : "Crear producto"}
                      </button>
                      {editing && (
                        <button
                          className="secondary-btn"
                          onClick={() => {
                            setEditing(null);
                            setProdForm({
                              name: "",
                              category: "Hamburguesas",
                              price: "",
                              icon: "🍽️",
                              desc: "",
                              image: "",
                            });
                          }}
                        >
                          Cancelar edición
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="admin-product-list">
                    {(products || [])
                      .filter(p => p.active)
                      .map(p => (
                        <div className="admin-product-row" key={p.id}>
                          <span>
                            {p.image ? (
                              <img
                                src={p.image}
                                alt=""
                                width="36"
                                height="36"
                                style={{ objectFit: "cover", borderRadius: 8 }}
                              />
                            ) : (
                              p.icon
                            )}{" "}
                            <b>{p.name}</b>
                            <small>
                              {p.category} · {formatMoney(p.price)}
                            </small>
                          </span>
                          <button
                            className="text-button"
                            onClick={() => startEdit(p)}
                          >
                            Editar
                          </button>
                          <button
                            className="danger-icon"
                            onClick={() => void removeProduct(p)}
                            title="Eliminar"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
                  </div>
                </>
              )}
              {tab === "devices" && (
                <>
                  {cloudIdentity && cloudIdentity.isPlatformAdmin !== true ? (
                    <div className="notice-box">
                      <b>Activación de equipos</b>
                      <p>
                        El límite de equipos y la emisión, consulta o revocación
                        de permisos/licencias los controla el superadministrador
                        de la plataforma.
                      </p>
                    </div>
                  ) : cloudIdentity ? (
                    <>
                      <div className="notice-box">
                        <b>Activaciones protegidas</b>
                        <p>
                          Cada QR es de un solo uso y vence en 15 minutos. El
                          equipo nuevo debe iniciar sesión con un miembro del
                          negocio o con la cuenta superadministradora; el POS
                          queda guardado localmente para operar sin internet.
                        </p>
                      </div>
                      <label className="field-label">
                        Límite de equipos activos
                        <input
                          type="number"
                          min="1"
                          max="1000"
                          value={bizForm.deviceLimit}
                          onChange={e =>
                            setBizForm({
                              ...bizForm,
                              deviceLimit: Math.max(1, Number(e.target.value)),
                            })
                          }
                        />
                      </label>
                      <button
                        className="primary-btn"
                        onClick={() => void updateDeviceLimit()}
                      >
                        Guardar límite
                      </button>
                      <button
                        className="secondary-btn"
                        onClick={() => void createActivation()}
                      >
                        Generar QR de activación
                      </button>
                      {activationCode && (
                        <div className="qr-box">
                          <QRCodeSVG value={activationCode} size={176} />
                          <code>{activationCode}</code>
                          <button
                            className="secondary-btn"
                            onClick={() =>
                              navigator.clipboard?.writeText(activationCode)
                            }
                          >
                            Copiar URL
                          </button>
                        </div>
                      )}
                      <h3>
                        Equipos registrados (
                        {cloudDevices.filter(device => device.active).length}/
                        {business.deviceLimit})
                      </h3>
                      {cloudDevices.map(device => (
                        <div className="simple-row" key={device.id}>
                          <span>
                            <Smartphone size={16} />
                            {device.label || "Caja"}{" "}
                            <small>
                              {device.device_fingerprint.slice(-8)} ·{" "}
                              {device.active ? "Activo" : "Revocado"}
                            </small>
                          </span>
                          <button
                            className="text-button"
                            onClick={async () => {
                              try {
                                await setBusinessDeviceActive(
                                  activeBizId,
                                  device.id,
                                  !device.active
                                );
                                await reloadCloudAdmin();
                              } catch (caught) {
                                announce(
                                  caught instanceof Error
                                    ? caught.message
                                    : "No se pudo actualizar el equipo"
                                );
                              }
                            }}
                          >
                            {device.active ? "Revocar" : "Reactivar"}
                          </button>
                        </div>
                      ))}
                    </>
                  ) : (
                    <>
                      <div className="notice-box">
                        <b>Administración local de muestra</b>
                        <p>
                          El QR de demostración local no activa equipos remotos.
                          Conecta Supabase para obtener la lista de equipos y
                          enlaces reales.
                        </p>
                      </div>
                      <label className="field-label">
                        Dispositivos autorizados para este negocio
                        <input
                          type="number"
                          min="1"
                          max="1000"
                          value={bizForm.deviceLimit}
                          onChange={e =>
                            setBizForm({
                              ...bizForm,
                              deviceLimit: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      <button
                        className="primary-btn"
                        onClick={() => void updateDeviceLimit()}
                      >
                        Guardar límite
                      </button>
                      <button
                        className="secondary-btn"
                        onClick={() => {
                          setActivationCode(
                            `${location.origin}/activate?token=DEMO-${makeId()}`
                          );
                        }}
                      >
                        Generar QR de demostración
                      </button>
                      {activationCode && (
                        <div className="qr-box">
                          <QRCodeSVG value={activationCode} size={176} />
                          <code>{activationCode}</code>
                        </div>
                      )}
                    </>
                  )}
                  <div className="notice-box">
                    <b>Este dispositivo</b>
                    <p>{localStorage.getItem("antojitos-device-id")}</p>
                    <small>
                      Un dispositivo offline no recibe revocaciones hasta que
                      reconecta.
                    </small>
                  </div>
                </>
              )}
              {tab === "users" && (
                <>
                  {cloudIdentity ? (
                    <>
                      <div className="notice-box">
                        <b>Usuarios y accesos</b>
                        <p>
                          Invita por correo o WhatsApp, o crea un usuario sin
                          datos de contacto. Las altas y credenciales temporales
                          sólo las pueden crear el propietario o gerente; el
                          gerente sólo puede dar rol de cajero. Las contraseñas
                          temporales se muestran una vez y se deben cambiar al
                          primer acceso.
                        </p>
                      </div>
                      <div className="form-grid">
                        <label className="field-label">
                          Método de acceso
                          <select
                            value={inviteMethod}
                            onChange={event => {
                              setInviteMethod(
                                event.target.value as
                                  | "email"
                                  | "whatsapp"
                                  | "manual"
                              );
                              setIssuedCredentials(null);
                              setWhatsappShareUrl("");
                            }}
                          >
                            <option value="email">Invitación por correo</option>
                            <option value="whatsapp">
                              Invitación por WhatsApp
                            </option>
                            <option value="manual">
                              Alta sin correo ni teléfono
                            </option>
                          </select>
                        </label>
                        <label className="field-label">
                          Nombre de la persona
                          <input
                            value={inviteName}
                            onChange={event =>
                              setInviteName(event.target.value)
                            }
                            maxLength={80}
                            placeholder="Ej. Ana López"
                          />
                        </label>
                      </div>
                      {inviteMethod === "email" && (
                        <label className="field-label">
                          Correo electrónico
                          <input
                            type="email"
                            value={inviteEmail}
                            onChange={event =>
                              setInviteEmail(event.target.value)
                            }
                            placeholder="nombre@ejemplo.com"
                          />
                        </label>
                      )}
                      {inviteMethod === "whatsapp" && (
                        <label className="field-label">
                          Celular con WhatsApp
                          <input
                            type="tel"
                            value={invitePhone}
                            onChange={event =>
                              setInvitePhone(event.target.value)
                            }
                            placeholder="+525512345678"
                          />
                          <small>
                            Incluye código de país. Se abrirá WhatsApp con el
                            enlace y una contraseña temporal; revisa el mensaje
                            antes de enviarlo.
                          </small>
                        </label>
                      )}
                      {inviteMethod === "manual" && (
                        <label className="field-label">
                          Usuario para iniciar sesión
                          <input
                            value={inviteUsername}
                            onChange={event =>
                              setInviteUsername(event.target.value)
                            }
                            autoCapitalize="none"
                            maxLength={32}
                            placeholder="ana.caja"
                          />
                          <small>
                            Usa de 3 a 32 caracteres: letras minúsculas,
                            números, punto, guion o guion bajo. La app genera
                            una contraseña temporal.
                          </small>
                        </label>
                      )}
                      <div className="new-business-row">
                        <label className="field-label">
                          Rol
                          <select
                            aria-label="Rol"
                            value={inviteRole}
                            onChange={event =>
                              setInviteRole(
                                event.target.value as "manager" | "cashier"
                              )
                            }
                          >
                            <option value="cashier">Cajero</option>
                            {activeAccess?.role === "owner" && (
                              <option value="manager">Gerente</option>
                            )}
                          </select>
                        </label>
                        <button
                          className="secondary-btn"
                          onClick={() => void sendInvite()}
                        >
                          {inviteMethod === "email"
                            ? "Enviar invitación"
                            : inviteMethod === "whatsapp"
                              ? "Crear y compartir por WhatsApp"
                              : "Crear usuario"}
                        </button>
                      </div>
                      {issuedCredentials && (
                        <div className="notice-box">
                          <b>
                            Credenciales temporales ·{" "}
                            {issuedCredentials.mode === "manual"
                              ? "alta manual"
                              : "WhatsApp"}
                          </b>
                          <p>
                            Usuario de acceso:{" "}
                            <strong>{issuedCredentials.login}</strong>
                          </p>
                          <p>
                            Contraseña temporal:{" "}
                            <code>{issuedCredentials.password}</code>
                          </p>
                          <button
                            className="text-button"
                            onClick={() =>
                              void navigator.clipboard?.writeText(
                                `Usuario: ${issuedCredentials.login}\nContraseña temporal: ${issuedCredentials.password}`
                              )
                            }
                          >
                            Copiar credenciales
                          </button>
                          <p>
                            Entrando con la clave temporal, la persona debe
                            cambiarla. Guárdala ahora: no se vuelve a mostrar.
                          </p>
                        </div>
                      )}
                      {whatsappShareUrl && (
                        <p>
                          <a
                            className="text-button"
                            href={whatsappShareUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Abrir WhatsApp para enviar la invitación
                          </a>
                        </p>
                      )}
                      <h3>Usuarios del negocio</h3>
                      {cloudMembers.map(member => (
                        <div className="simple-row" key={member.user_id}>
                          <span>
                            <Users size={16} />
                            {member.display_name ||
                              member.user_id.slice(0, 8)}{" "}
                            <small>
                              {member.role} ·{" "}
                              {member.active ? "Activo" : "Desactivado"}
                            </small>
                          </span>
                          <div>
                            <button
                              className="text-button"
                              disabled={
                                member.role === "owner" ||
                                member.user_id === cloudIdentity.userId
                              }
                              onClick={async () => {
                                const name = window.prompt(
                                  "Nombre visible",
                                  member.display_name
                                );
                                if (name === null) return;
                                try {
                                  await renameBusinessMember(
                                    activeBizId,
                                    member.user_id,
                                    name
                                  );
                                  await reloadCloudAdmin();
                                } catch (caught) {
                                  announce(
                                    caught instanceof Error
                                      ? caught.message
                                      : "No se pudo cambiar el nombre"
                                  );
                                }
                              }}
                            >
                              Nombre
                            </button>
                            <button
                              className="text-button"
                              disabled={
                                member.role === "owner" ||
                                member.user_id === cloudIdentity.userId
                              }
                              onClick={async () => {
                                try {
                                  await setBusinessMemberActive(
                                    activeBizId,
                                    member.user_id,
                                    !member.active
                                  );
                                  await reloadCloudAdmin();
                                } catch (caught) {
                                  announce(
                                    caught instanceof Error
                                      ? caught.message
                                      : "No se pudo cambiar el acceso"
                                  );
                                }
                              }}
                            >
                              {member.active ? "Desactivar" : "Activar"}
                            </button>
                          </div>
                        </div>
                      ))}
                    </>
                  ) : (
                    <>
                      <div className="notice-box">
                        <b>Usuarios de caja local</b>
                        <p>
                          Estos nombres sólo se guardan en este equipo; para dar
                          acceso remoto usa una invitación de correo/WhatsApp o
                          crea una cuenta desde un usuario propietario o
                          gerente.
                        </p>
                      </div>
                      <div className="new-business-row">
                        <input
                          value={newCashier}
                          onChange={e => setNewCashier(e.target.value)}
                          placeholder="Nombre de usuario de caja"
                        />
                        <button
                          className="secondary-btn"
                          onClick={() => {
                            if (!newCashier.trim()) return;
                            const u = {
                              id: makeId(),
                              name: newCashier.trim(),
                              role: "cashier" as const,
                            };
                            setUsers(x => [...x, u]);
                            setNewCashier("");
                          }}
                        >
                          Crear usuario local
                        </button>
                      </div>
                      {users.map(u => (
                        <div className="simple-row" key={u.id}>
                          <span>
                            <Users size={16} />
                            {u.name} <small>{u.role}</small>
                          </span>
                          <button
                            className="text-button"
                            onClick={() => {
                              setCashier(u);
                              localStorage.setItem(
                                "antojitos-cashier",
                                JSON.stringify(u)
                              );
                            }}
                          >
                            Usar en caja
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}
              {tab === "printer" && (
                <>
                  <div className="notice-box">
                    <b>Impresión del sistema · {printerName || "Sin referencia guardada"}</b>
                    <p>
                      Esta PWA no puede hablar directamente con todos los protocolos Bluetooth. El manual del modelo 84530 documenta ESCPrint Service en Android y Bluetooth clásico SPP más controlador POS80/puerto COM en Windows. Al imprimir, el diálogo del sistema envía el ticket al servicio o controlador que esté instalado y seleccionado.
                    </p>
                    <p>
                      En Android, empareja <b>Printer001</b>, activa el servicio de impresión ESCPrint Service en los ajustes de Android y selecciónalo en el diálogo de impresión. En Windows, empareja Printer001 con PIN 0000, instala el controlador POS80 y usa su impresora/puerto COM.
                    </p>
                    <a
                      className="text-button"
                      href="https://www.redlemon.com.mx/pages/manual-84530-mini-impresora-bt"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Abrir manual oficial del modelo 84530
                    </a>
                  </div>
                  <button
                    className="primary-btn"
                    onClick={() => void connectPrinter()}
                  >
                    Ver instrucciones de configuración
                  </button>
                  <label className="field-label">
                    Nombre de referencia
                    <input
                      value={printerName}
                      onChange={event => {
                        setPrinterName(event.target.value);
                        localStorage.setItem("antojitos-printer", event.target.value);
                      }}
                      placeholder="Ej. Printer001 / POS80"
                    />
                    <small>Este nombre se guarda localmente para referencia; la PWA no selecciona ni reconecta un dispositivo Bluetooth desde el navegador.</small>
                  </label>
                  <button
                    className="secondary-btn"
                    onClick={() => {
                      const sample: Sale = {
                        id: "test",
                        businessId: business.id,
                        folio: "PRUEBA",
                        createdAt: new Date().toISOString(),
                        items: [
                          {
                            product: {
                              name: "Marquesita de prueba",
                              price: 40,
                            },
                            qty: 1,
                            extras: [
                              { name: "Nutella", price: 10 },
                              { name: "Lechera", price: 10 },
                            ],
                            variant: "Queso de bola",
                            removed: [],
                            note: "Lechera aparte",
                          },
                          {
                            product: {
                              name: "Hamburguesa de prueba",
                              price: 60,
                            },
                            qty: 1,
                            extras: [],
                            variant: "Sirloin",
                            removed: ["Cebolla"],
                            note: "",
                          },
                        ],
                        total: 135,
                        shippingFee: 15,
                        deliveryType: "delivery",
                        customerName: "Cliente de prueba",
                        deliveryAddress:
                          "Calle y número de prueba, colonia Centro",
                        paymentStatus: "paid",
                        paidAt: new Date().toISOString(),
                        paymentMethod: "Prueba",
                        received: 135,
                        change: 0,
                        cashierId: "",
                        cashierName: "Prueba",
                        deviceId: "",
                        syncStatus: "synced",
                      };
                      printSale(sample, undefined, { ...business, ...bizForm });
                    }}
                  >
                    Probar impresión del navegador
                  </button>
                  <label className="field-label">
                    Ancho del papel
                    <select
                      value={paperWidth}
                      onChange={e => {
                        const width = e.target.value as "58mm" | "80mm";
                        setPaperWidth(width);
                        localStorage.setItem("antojitos-paper-width", width);
                      }}
                    >
                      <option value="58mm">58 mm</option>
                      <option value="80mm">80 mm</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Copias por venta
                    <select
                      value={bizForm.ticketCopies ?? 2}
                      onChange={e =>
                        setBizForm({
                          ...bizForm,
                          ticketCopies: Number(e.target.value) as 1 | 2,
                        })
                      }
                    >
                      <option value={2}>2 copias</option>
                      <option value={1}>1 copia</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Envío de copias a la impresora
                    <select
                      value={ticketPrintMode}
                      onChange={event => {
                        const mode = event.target.value as "together" | "sequential";
                        setTicketPrintMode(mode);
                        localStorage.setItem(`antojitos-ticket-print-mode:${activeBizId}`, mode);
                      }}
                    >
                      <option value="together">Juntas · un solo envío (recomendado)</option>
                      <option value="sequential">Una por una · confirmar entre copias</option>
                    </select>
                    <small>Esta opción se guarda en este teléfono porque depende del servicio de impresión instalado.</small>
                  </label>
                  <button
                    className="primary-btn"
                    onClick={() => void updateBusiness()}
                  >
                    Guardar configuración de impresión
                  </button>
                </>
              )}
              {tab === "cloud" && (
                <>
                  <div className="notice-box">
                    <b>{cloudIdentity ? "Supabase conectado" : "Modo local"}</b>
                    <p>
                      {cloudIdentity
                        ? `Sesión: ${cloudIdentity.email}. Superadministrador reconocido: ${cloudIdentity.isPlatformAdmin ? "sí" : "no"}. El negocio, menú y ventas se almacenan primero en IndexedDB; la cola se intenta sincronizar al volver la conexión.`
                        : "Supabase no está configurado en este entorno; las ventas permanecen en IndexedDB."}
                    </p>
                  </div>
                  <p>
                    Ventas pendientes:{" "}
                    {
                      (sales || []).filter(s => s.syncStatus === "pending")
                        .length
                    }{" "}
                    · ventas con error de sincronización:{" "}
                    {
                      (sales || []).filter(s => s.syncStatus === "failed")
                        .length
                    }{" "}
                    · cambios de menú pendientes:{" "}
                    {(products || []).filter(p => p.cloudPending).length +
                      (business?.cloudPending ? 1 : 0)}
                  </p>
                  {cloudIdentity?.cloudSalesDiagnostics && (
                    <p>
                      Última descarga de ventas desde Supabase: {" "}
                      <b>{cloudIdentity.cloudSalesDiagnostics.received}</b>{" "}
                      recibida(s), <b>{cloudIdentity.cloudSalesDiagnostics.stored}</b>{" "}
                      guardada(s) localmente, negocios consultados: {" "}
                      {cloudIdentity.cloudSalesDiagnostics.businessIds.join(", ") || "ninguno"}. {" "}
                      <small>
                        {new Date(cloudIdentity.cloudSalesDiagnostics.fetchedAt).toLocaleString("es-MX")}
                      </small>
                    </p>
                  )}
                  <button
                    className="secondary-btn"
                    disabled={!cloudIdentity || syncBusy || !navigator.onLine}
                    onClick={async () => {
                      if (!cloudIdentity) return;
                      setSyncBusy(true);
                      try {
                        const metadata =
                          await syncPendingMetadata(allowedBizIds);
                        const salesResult = await syncPendingSales(
                          cloudIdentity.userId,
                          allowedBizIds
                        );
                        window.dispatchEvent(new Event("antojitos:refresh-cloud"));
                        announce(
                          `Sincronización: ${metadata.synced} cambio(s), ${salesResult.synced} venta(s), ${metadata.failed + salesResult.failed} pendiente(s)`
                        );
                      } catch (error) {
                        console.error("No se pudo forzar la sincronización", error);
                        announce(
                          error instanceof Error
                            ? `No se pudo sincronizar: ${error.message}`
                            : "No se pudo sincronizar; las ventas siguen guardadas en este teléfono"
                        );
                      } finally {
                        setSyncBusy(false);
                      }
                    }}
                  >
                    {syncBusy ? "Sincronizando…" : "Sincronizar ahora"}
                  </button>
                  <button
                    className="secondary-btn"
                    onClick={() => void exportBackup()}
                  >
                    Exportar respaldo JSON
                  </button>
                  {cloudIdentity && onCloudSignOut && (
                    <button
                      className="secondary-btn"
                      onClick={() => void onCloudSignOut()}
                    >
                      Cerrar sesión
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {toast && <div className="toast-message">{toast}</div>}
    </div>
  );
}

function CartContents({
  cart,
  total,
  setCart,
  checkout,
  clear,
  checkoutDisabled = false,
}: {
  cart: CartLine[];
  total: number;
  setCart: (fn: (x: CartLine[]) => CartLine[]) => void;
  checkout: () => void;
  clear: () => void;
  checkoutDisabled?: boolean;
}) {
  const amount = cart.reduce((a, x) => a + x.qty, 0);
  return (
    <>
      <div className="cart-heading">
        <div>
          <small>ORDEN ACTUAL</small>
          <h2>
            Comanda <span>#{String(Date.now()).slice(-3)}</span>
          </h2>
          <p>
            {amount} {amount === 1 ? "artículo" : "artículos"}
          </p>
        </div>
        <button className="text-button" onClick={clear} disabled={!cart.length}>
          <Trash2 size={15} /> Vaciar
        </button>
      </div>
      <div className="cart-items">
        {cart.length === 0 ? (
          <div className="cart-empty">
            <span>🧾</span>
            <b>Tu comanda está vacía</b>
            <small>Toca un producto para comenzar</small>
          </div>
        ) : (
          cart.map(line => (
            <div className="cart-line" key={line.key}>
              <div className="cart-line-icon">{line.product.icon}</div>
              <div className="cart-line-info">
                <b>{line.product.name}</b>
                {line.variant && <small>{line.variant}</small>}
                {line.removed.map(x => (
                  <small key={x}>Sin {x}</small>
                ))}
                {line.extras.map(x => (
                  <small key={x.name}>+ {x.name}</small>
                ))}
                {line.note && <small>Nota: {line.note}</small>}
                <strong>
                  {formatMoney(
                    (line.product.price +
                      line.extras.reduce((a, x) => a + x.price, 0)) *
                      line.qty
                  )}
                </strong>
              </div>
              <div className="mini-stepper">
                <button
                  onClick={() =>
                    setCart(c =>
                      c.flatMap(x =>
                        x.key !== line.key
                          ? [x]
                          : x.qty > 1
                            ? [{ ...x, qty: x.qty - 1 }]
                            : []
                      )
                    )
                  }
                >
                  <Minus size={14} />
                </button>
                <b>{line.qty}</b>
                <button
                  onClick={() =>
                    setCart(c =>
                      c.map(x =>
                        x.key === line.key ? { ...x, qty: x.qty + 1 } : x
                      )
                    )
                  }
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
      <div className="cart-total">
        <div>
          <span>Total</span>
          <strong>{formatMoney(total)}</strong>
        </div>
        <button
          className="primary-btn checkout-button"
          disabled={!cart.length || checkoutDisabled}
          onClick={checkout}
        >
          Cobrar orden <span>→</span>
        </button>
      </div>
    </>
  );
}
