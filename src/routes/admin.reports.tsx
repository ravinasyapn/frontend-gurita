import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, useEffect } from "react";
import { useStore, actions } from "@/lib/kasir";
import {
  Printer,
  Calendar as CalendarIcon,
  Package,
  Wallet,
  Receipt,
  Users,
  QrCode,
  Banknote,
  ClipboardList,
  Search,
} from "lucide-react";

export const Route = createFileRoute("/admin/reports")({
  head: () => ({ meta: [{ title: "Laporan Penjualan — Admin" }] }),
  component: ReportsPage,
});

// ============================================================
// Types (bentuk internal halaman — diisi dari data ASLI store)
// ============================================================
type PayMethod = "tunai" | "non-tunai";

type Tx = {
  id: string;
  receipt_no: string;
  event_date: string; // YYYY-MM-DD (lokal)
  customer_name: string;
  cashier_id: string;
  cashier_name: string;
  payment_method: PayMethod;
  peserta: number;
  total_amount: number;
  created_at: string;
};

type Item = {
  transaction_id: string;
  product_name: string;
  category: string;
  qty: number;
  price: number;
  subtotal: number;
};


// ============================================================
// Helpers
// ============================================================
const fmt = (n: number) => "Rp " + Number(n || 0).toLocaleString("id-ID");
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtDate = (s: string) =>
  new Date(s + "T00:00:00").toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
const monthKey = (d: string) => d.slice(0, 7);
const fmtMonth = (m: string) =>
  new Date(m + "-01T00:00:00").toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });

// ============================================================
// Page
// ============================================================
type ViewMode = "event" | "bulanan";

function ReportsPage() {
  // --- Data ASLI dari store (terhubung ke backend Laravel via /api/transaksi) ---
  const { transactions, products, categories, settings, usingDummy } = useStore();

  // Pastikan data tersinkron walau owner langsung membuka halaman ini.
  useEffect(() => {
    actions.syncAll();
  }, []);

  // Default rentang: dari awal bulan berjalan s/d hari ini.
  const now = new Date();
  const [from, setFrom] = useState(ymd(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(ymd(now));
  const [mode, setMode] = useState<ViewMode>("event");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<"semua" | "tunai" | "non-tunai">("semua");
  const [cashierFilter, setCashierFilter] = useState("semua");

  // Lookup kategori berdasarkan nama produk (item_transaksi tidak menyimpan kategori).
  const categoryOf = useMemo(() => {
    const byName = new Map(products.map((p) => [p.name, p.categoryId]));
    const catName = new Map(categories.map((c) => [c.id, c.name]));
    return (productName: string) => {
      const catId = byName.get(productName);
      return (catId && catName.get(catId)) || "—";
    };
  }, [products, categories]);

  // --- Adaptor: transaksi asli -> bentuk Tx / Item yang dipakai tabel di bawah ---
  const allTxs: Tx[] = useMemo(
    () =>
      transactions.map((t) => {
        const d = new Date(t.date);
        const eventDate = isNaN(d.getTime()) ? to : ymd(d);
        const kasir = t.cashier_name || "Kasir";
        return {
          id: String(t.id),
          receipt_no: String(t.id),
          event_date: eventDate,
          customer_name: t.customer,
          cashier_id: kasir, // tanpa tabel kasir terpisah, pakai nama sebagai kunci
          cashier_name: kasir,
          payment_method: (t.method === "Non Tunai" ? "non-tunai" : "tunai") as PayMethod,
          peserta: 0, // DB tidak melacak peserta workshop
          total_amount: t.subtotal,
          created_at: t.date,
        };
      }),
    [transactions, to],
  );

  const allItems: Item[] = useMemo(
    () =>
      transactions.flatMap((t) =>
        (t.items || []).map((i) => ({
          transaction_id: String(t.id),
          product_name: i.name,
          category: categoryOf(i.name),
          qty: i.qty,
          price: i.price,
          subtotal: i.qty * i.price,
        })),
      ),
    [transactions, categoryOf],
  );

  const inRange = (d: string) => d >= from && d <= to;

  const txs = useMemo(() => allTxs.filter((t) => inRange(t.event_date)), [allTxs, from, to]);
  
  const cashierOptions = useMemo(() => {
    return Array.from(new Set(txs.map((t) => t.cashier_name))).sort();
  }, [txs]);

  const filteredTxs = useMemo(() => {
    const keyword = searchKeyword.trim().toLowerCase();
    return txs.filter((t) => {
      const matchKeyword = keyword === "" ||
        t.receipt_no.toLowerCase().includes(keyword) ||
        t.customer_name.toLowerCase().includes(keyword) ||
        t.cashier_name.toLowerCase().includes(keyword) ||
        t.payment_method.toLowerCase().includes(keyword) ||
        fmtDate(t.event_date).toLowerCase().includes(keyword);
      const matchPayment = paymentFilter === "semua" || t.payment_method === paymentFilter;
      const matchCashier = cashierFilter === "semua" || t.cashier_name === cashierFilter;
      return matchKeyword && matchPayment && matchCashier;
    }).sort((a,b)=>b.created_at.localeCompare(a.created_at));
  }, [txs, searchKeyword, paymentFilter, cashierFilter]);

const items = useMemo(() => {
    const txIds = new Set(txs.map((t) => t.id));
    return allItems.filter((i) => txIds.has(i.transaction_id));
  }, [allItems, txs]);

  // ---------- Header totals ----------
  const totals = useMemo(() => {
    const omzet = txs.reduce((s, x) => s + x.total_amount, 0);
    const tunai = txs.filter((x) => x.payment_method === "tunai").reduce((s, x) => s + x.total_amount, 0);
    const nonTunai = txs.filter((x) => x.payment_method === "non-tunai").reduce((s, x) => s + x.total_amount, 0);
    const peserta = txs.reduce((s, x) => s + x.peserta, 0);
  return { omzet, tunai, nonTunai, peserta, count: txs.length };
  }, [txs]);

  // ---------- Rekap produk (untuk restock) ----------
  const byProduct = useMemo(() => {
    const map = new Map<string, { name: string; category: string; qty: number; subtotal: number }>();
    for (const i of items) {
      const cur = map.get(i.product_name) ?? { name: i.product_name, category: i.category, qty: 0, subtotal: 0 };
      cur.qty += i.qty;
      cur.subtotal += i.subtotal;
      map.set(i.product_name, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [items]);

  // ---------- Recap rows by mode ----------
  type RecapRow = {
    key: string;
    label: string;
    sub: string;
    tx: number;
    peserta: number;
    tunai: number;
    nonTunai: number;
    total: number;
  };

  const recapRows: RecapRow[] = useMemo(() => {
    if (mode === "event") {
      const map = new Map<string, RecapRow>();
      for (const t of txs) {
        const cur =
          map.get(t.event_date) ?? {
            key: t.event_date,
            label: fmtDate(t.event_date),
            sub: settings.shopName || "Penjualan harian",
            tx: 0,
            peserta: 0,
            tunai: 0,
            nonTunai: 0,
            total: 0,
          };
        cur.tx += 1;
        cur.peserta += t.peserta;
        cur.total += t.total_amount;
        if (t.payment_method === "tunai") cur.tunai += t.total_amount;
        else cur.nonTunai += t.total_amount;
        map.set(t.event_date, cur);
      }
      return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
    }
    // bulanan
    const map = new Map<string, RecapRow>();
    for (const t of txs) {
      const k = monthKey(t.event_date);
      const cur =
        map.get(k) ?? {
          key: k,
          label: fmtMonth(k),
          sub: "Rekap bulanan gabungan",
          tx: 0,
          peserta: 0,
          tunai: 0,
          nonTunai: 0,
          total: 0,
        };
      cur.tx += 1;
      cur.peserta += t.peserta;
      cur.total += t.total_amount;
      if (t.payment_method === "tunai") cur.tunai += t.total_amount;
      else cur.nonTunai += t.total_amount;
      map.set(k, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [txs, mode, settings.shopName]);

  const handlePrint = () => {
    if (typeof window !== "undefined") window.print();
  };

  return (
    <div className="p-5 sm:p-8 lg:p-12 max-w-6xl mx-auto space-y-8 print:p-0 print:space-y-4 print:max-w-none reports-root">
      <PrintStyles />

      {/* ============ Page header ============ */}
      <header className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-[0.22em] font-bold text-accent/70">
            Laporan
          </div>
          <h1 className="font-serif italic text-4xl sm:text-5xl font-extrabold text-accent leading-tight">
            Laporan Penjualan
          </h1>
        </div>
        <button
          onClick={handlePrint}
          className="inline-flex items-center gap-2 rounded-full bg-accent text-accent-foreground font-semibold text-sm px-5 py-3 shadow-md hover:opacity-90 transition"
        >
          <Printer className="w-4 h-4" />
          Print to PDF
        </button>
      </header>

      {/* Print-only title block */}
      <div className="hidden print:block">
        <div className="text-center border-b-2 border-black pb-3 mb-4">
          <div className="text-xl font-extrabold tracking-tight">GURITA BOUQUET</div>
          <div className="text-sm font-semibold mt-0.5">Laporan Penjualan</div>
          <div className="text-xs mt-1">
            Periode {fmtDate(from)} — {fmtDate(to)} · Mode:{" "}
            {mode === "event" ? "Rekap Harian" : "Rekap Bulanan"}
          </div>
        </div>
      </div>

      {/* ============ Audit Header Cards ============ */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 print:gap-2">
        <StatCard
          icon={Wallet}
          label="Total Omzet"
          value={fmt(totals.omzet)}
          hint={`${totals.count} transaksi`}
          tone="accent"
        />
        <StatCard
          icon={Users}
          label="Total Transaksi"
          value={totals.count.toLocaleString("id-ID")}
          hint="Struk pada periode ini"
          tone="secondary"
        />
        <StatCard
          icon={Banknote}
          label="Total Tunai"
          value={fmt(totals.tunai)}
          hint={pct(totals.tunai, totals.omzet)}
          tone="green"
        />
        <StatCard
          icon={QrCode}
          label="Total Non Tunai"
          value={fmt(totals.nonTunai)}
          hint={pct(totals.nonTunai, totals.omzet)}
          tone="blue"
        />
      </section>

      {/* ============ Filter bar ============ */}
      <section className="bg-card border border-border rounded-2xl p-4 md:p-5 flex flex-wrap items-end gap-4 print:hidden">
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-accent/70" />
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-accent/70">
            Rentang tanggal
          </span>
        </div>
        <DateField label="Dari" value={from} onChange={setFrom} />
        <DateField label="Sampai" value={to} onChange={setTo} />

        <div className="ml-auto flex items-center gap-1 bg-secondary/60 border border-border rounded-full p-1">
          <ToggleBtn active={mode === "event"} onClick={() => setMode("event")}>
            Rekap Harian
          </ToggleBtn>
          <ToggleBtn active={mode === "bulanan"} onClick={() => setMode("bulanan")}>
            Rekap Bulanan
          </ToggleBtn>
        </div>
      </section>

      {/* ============ Recap table (event / bulanan) ============ */}
      <Section
        icon={ClipboardList}
        title={mode === "event" ? "Rekap per Hari" : "Rekap Bulanan"}
      >
        <Table>
          <THead>
            <TR>
              <TH>{mode === "event" ? "Tanggal" : "Bulan"}</TH>
              <TH className="text-right">Transaksi</TH>
              <TH className="text-right">Tunai</TH>
              <TH className="text-right">Non Tunai</TH>
              <TH className="text-right">Total</TH>
            </TR>
          </THead>
          <tbody>
            {recapRows.map((r) => (
              <TR key={r.key}>
                <TD className="font-semibold text-accent">{r.label}</TD>
                                <TD className="text-right tabular-nums">{r.tx}</TD>
                <TD className="text-right tabular-nums">{fmt(r.tunai)}</TD>
                <TD className="text-right tabular-nums">{fmt(r.nonTunai)}</TD>
                <TD className="text-right tabular-nums font-bold">{fmt(r.total)}</TD>
              </TR>
            ))}
            {recapRows.length === 0 && <EmptyRow cols={5} />}
          </tbody>
          <TFoot
            cells={[
              "Total",
              recapRows.reduce((s, r) => s + r.tx, 0).toString(),
              fmt(recapRows.reduce((s, r) => s + r.tunai, 0)),
              fmt(recapRows.reduce((s, r) => s + r.nonTunai, 0)),
              fmt(recapRows.reduce((s, r) => s + r.total, 0)),
            ]}
          />
        </Table>
      </Section>

      {/* ============ Rekap produk (restock) ============ */}
      <Section
        icon={Package}
        title="Rekap Produk Terjual"      >
        <Table>
          <THead>
            <TR>
              <TH>Produk</TH>
              <TH>Kategori</TH>
              <TH className="text-right">Qty Terjual</TH>
              <TH className="text-right">Subtotal</TH>
            </TR>
          </THead>
          <tbody>
            {byProduct.map((p) => (
              <TR key={p.name}>
                <TD className="font-semibold text-accent">{p.name}</TD>
                <TD className="text-foreground/70">{p.category}</TD>
                <TD className="text-right tabular-nums">{p.qty}</TD>
                <TD className="text-right tabular-nums">{fmt(p.subtotal)}</TD>
              </TR>
            ))}
            {byProduct.length === 0 && <EmptyRow cols={4} />}
          </tbody>
          <TFoot
            cells={[
              "Total",
              "",
              byProduct.reduce((s, p) => s + p.qty, 0).toString(),
              fmt(byProduct.reduce((s, p) => s + p.subtotal, 0)),
            ]}
          />
        </Table>
      </Section>

      {/* ============ Detail transaksi ============ */}
      <Section
        icon={Receipt}
        title="Detail Transaksi"      >
        <div className="mb-4 flex flex-wrap gap-3 print:hidden">
          <div className="relative flex-1 min-w-62.5">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/50"/>
            <input value={searchKeyword} onChange={(e)=>setSearchKeyword(e.target.value)} placeholder="Cari No. Struk, Pelanggan, Kasir..." className="w-full rounded-xl border border-border bg-background pl-10 pr-3 py-2 text-sm"/>
          </div>
          <select value={cashierFilter} onChange={(e)=>setCashierFilter(e.target.value)} className="rounded-xl border border-border px-3 py-2">
            <option value="semua">Semua Kasir</option>
            {cashierOptions.map(c=><option key={c} value={c}>{c}</option>)}
          </select>
          <select value={paymentFilter} onChange={(e)=>setPaymentFilter(e.target.value as any)} className="rounded-xl border border-border px-3 py-2">
            <option value="semua">Semua Metode</option>
            <option value="tunai">Tunai</option>
            <option value="non-tunai">Non Tunai</option>
          </select>
          <button onClick={()=>{setSearchKeyword("");setCashierFilter("semua");setPaymentFilter("semua");}} className="rounded-xl border px-4 py-2">Reset</button>
        </div>
        <Table>
          <THead>
            <TR>
              <TH>Waktu</TH>
              <TH>No. Struk</TH>
              <TH>Pelanggan</TH>
              <TH>Kasir</TH>
              <TH>Metode</TH>
              <TH className="text-right">Total</TH>
            </TR>
          </THead>
          <tbody>
            {filteredTxs.map((t) => (
                <TR key={t.id}>
                  <TD className="tabular-nums">
                    {fmtDate(t.event_date)}{" "}
                    <span className="text-foreground/50">
                      {new Date(t.created_at).toLocaleTimeString("id-ID", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </TD>
                  <TD className="font-mono text-xs text-accent">{t.receipt_no}</TD>
                  <TD>{t.customer_name}</TD>
                  <TD className="text-foreground/70">{t.cashier_name}</TD>
                  <TD>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                        t.payment_method === "tunai"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {t.payment_method === "tunai" ? (
                        <Banknote className="w-3 h-3" />
                      ) : (
                        <QrCode className="w-3 h-3" />
                      )}
                      {t.payment_method.toUpperCase()}
                    </span>
                  </TD>
                  <TD className="text-right tabular-nums font-bold">{fmt(t.total_amount)}</TD>
                </TR>
              ))}
            {filteredTxs.length === 0 && <EmptyRow cols={6} />}
          </tbody>
        </Table>
      </Section>

      {/* Print-only signature block */}
      <div className="hidden print:block mt-10">
        <div className="grid grid-cols-2 gap-12 text-xs">
          <div>
            <div>Mengetahui,</div>
            <div className="h-16" />
            <div className="border-t border-black pt-1 font-semibold">Supervisor</div>
          </div>
          <div>
            <div>Petugas Audit,</div>
            <div className="h-16" />
            <div className="border-t border-black pt-1 font-semibold">Kasir Penanggungjawab</div>
          </div>
        </div>
        <div className="text-[10px] text-center mt-6 text-black/60">
          Dicetak otomatis oleh sistem Gurita Bouquet · {new Date().toLocaleString("id-ID")}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// UI bits
// ============================================================
function pct(part: number, total: number) {
  if (!total) return "0%";
  return ((part / total) * 100).toFixed(1) + "% dari omzet";
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  hint: string;
  tone: "accent" | "secondary" | "green" | "blue";
}) {
  const toneMap = {
    accent: "bg-accent text-accent-foreground",
    secondary: "bg-secondary text-accent",
    green: "bg-emerald-100 text-emerald-700",
    blue: "bg-blue-100 text-blue-700",
  };
  return (
    <div className="bg-card border border-border rounded-2xl p-4 md:p-5 flex flex-col gap-3 print:p-3 print:rounded-lg">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-foreground/60">
          {label}
        </span>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${toneMap[tone]}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div className="text-xl md:text-2xl font-extrabold text-accent tabular-nums leading-none">
        {value}
      </div>
      <div className="text-[11px] text-foreground/60">{hint}</div>
    </div>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-[0.14em] font-bold text-accent/60">
        {label}
      </span>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
      />
    </label>
  );
}

function ToggleBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-1.5 rounded-full text-xs font-semibold transition ${
        active ? "bg-accent text-accent-foreground shadow-sm" : "text-accent/70 hover:text-accent"
      }`}
    >
      {children}
    </button>
  );
}

function Section({
  icon: Icon,
  title,
  sub,
  children,
}: {
  icon: typeof Wallet;
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-card border border-border rounded-2xl p-4 md:p-5 print:border-0 print:rounded-none print:p-0 print:break-inside-avoid">
      <div className="flex items-start gap-3 mb-3">
        <div className="w-9 h-9 rounded-xl bg-secondary text-accent flex items-center justify-center shrink-0 print:hidden">
          <Icon className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-base md:text-lg font-extrabold text-accent tracking-tight">
            {title}
          </h2>
          {sub && <p className="text-xs text-foreground/60 mt-0.5">{sub}</p>}
        </div>
      </div>
      <div className="overflow-x-auto -mx-4 md:mx-0 print:mx-0 print:overflow-visible">
        <div className="min-w-full px-4 md:px-0 print:px-0">{children}</div>
      </div>
    </section>
  );
}

function Table({ children }: { children: React.ReactNode }) {
  return <table className="w-full text-sm border-collapse">{children}</table>;
}
function THead({ children }: { children: React.ReactNode }) {
  return <thead className="bg-secondary/50 print:bg-transparent">{children}</thead>;
}
function TR({ children }: { children: React.ReactNode }) {
  return (
    <tr className="border-b border-border last:border-b-0 hover:bg-secondary/20 print:hover:bg-transparent">
      {children}
    </tr>
  );
}
function TH({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <th
      className={`px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-widest text-accent/70 print:py-1 print:border-b print:border-black ${className}`}
    >
      {children}
    </th>
  );
}
function TD({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-3 py-2.5 align-middle print:py-1 ${className}`}>{children}</td>;
}
function TFoot({ cells, numericFrom = 1 }: { cells: string[]; numericFrom?: number }) {
  return (
    <tfoot className="bg-secondary/40 font-bold text-accent print:bg-transparent print:border-t-2 print:border-black">
      <tr>
        {cells.map((c, i) => (
          <td
            key={i}
            className={`px-3 py-2.5 ${i >= numericFrom ? "text-right tabular-nums" : ""} print:py-1`}
          >
            {c}
          </td>
        ))}
      </tr>
    </tfoot>
  );
}
function EmptyRow({ cols }: { cols: number }) {
  return (
    <tr>
      <td colSpan={cols} className="px-3 py-8 text-center text-foreground/50 text-sm">
        Tidak ada data dalam rentang ini.
      </td>
    </tr>
  );
}

function PrintStyles() {
  return (
    <style>{`
      @media print {
        @page { size: A4; margin: 14mm; }
        html, body { background: #fff !important; }
        body * { visibility: hidden; }
        .reports-root, .reports-root * { visibility: visible; }
        .reports-root { position: absolute; inset: 0; width: 100%; color: #000; }
        .reports-root .bg-card { background: transparent !important; }
        .reports-root input, .reports-root textarea {
          color: #000 !important;
          background: transparent !important;
          border: 0 !important;
          padding: 0 !important;
        }
        .reports-root table { page-break-inside: auto; }
        .reports-root tr { page-break-inside: avoid; }
      }
    `}</style>
  );
}
