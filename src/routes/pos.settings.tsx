import { createFileRoute } from "@tanstack/react-router";
import { PosShell } from "@/components/kasir/CangkangKasir";
import { isOwner } from "@/lib/kasir";
import { pengaturanApi } from "@/lib/kasir/api";
import { Settings as SIcon, Save, ShieldAlert, Info } from "lucide-react";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/pos/settings")({ component: SettingsPage });

function SettingsPage() {
  const owner = isOwner();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    event_name: "",
    owner_address: "",
    owner_phone: "",
  });

  useEffect(() => {
    loadPengaturan();
  }, []);

  async function loadPengaturan() {
    try {
      const data = await pengaturanApi.get();
      setForm(data);
    } catch (e) {
      console.error(e);
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!owner) return;
    pengaturanApi.update(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  return (
    <PosShell>
      <div className="p-8 max-w-2xl space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-maroon flex items-center gap-2"><SIcon /> Pengaturan</h1>
        </div>

        <form onSubmit={save} className="bg-card rounded-2xl p-6 space-y-4 shadow-sm">
          <h3 className="font-display text-xl font-bold text-maroon">Informasi Toko</h3>

          <Field label="Nama Event" value={form.event_name} disabled={!owner}
            onChange={(v) => setForm({ ...form, event_name: v })} />
          <Field label="Nama Jalan" value={form.owner_address} disabled={!owner}
            onChange={(v) => setForm({ ...form, owner_address: v })} />
          <Field label="No. Telepon" value={form.owner_phone} disabled={!owner}
            onChange={(v) => setForm({ ...form, owner_phone: v })} />

          {owner && (
            <div className="flex items-center gap-3 pt-2">
              <button type="submit" className="btn-maroon flex items-center gap-2">
                <Save size={16} /> Simpan
              </button>
              {saved && <span className="text-sm font-semibold" style={{ color: "var(--olive)" }}>✓ Tersimpan</span>}
            </div>
          )}
        </form>
      </div>
    </PosShell>
  );
}

function Field({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div>
      <label className="text-sm font-semibold text-maroon">{label}</label>
      <input
        className={`input-pill mt-1 ${disabled ? "opacity-70 cursor-not-allowed bg-secondary" : ""}`}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
