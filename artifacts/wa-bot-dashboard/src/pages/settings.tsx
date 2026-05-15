import { useGetSettings, useUpdateSettings, useGetIsipulsaBalance, getGetSettingsQueryKey, getGetIsipulsaBalanceQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Save, Loader2, Eye, EyeOff, Wallet, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-card-border rounded-lg p-5 space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Field({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
      <div>
        <p className="text-xs font-medium text-foreground">{label}</p>
        {description && <p className="text-[11px] text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <div className="sm:col-span-2">{children}</div>
    </div>
  );
}

export default function Settings() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: settings, isLoading } = useGetSettings();
  const { data: balance, isFetching: balanceFetching } = useGetIsipulsaBalance();
  const updateMutation = useUpdateSettings();

  const [form, setForm] = useState({
    isipulsaUsername: "",
    isipulsaToken: "",
    ownerNumber: "",
    botName: "",
    appVersionCode: "",
  });
  const [showToken, setShowToken] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        isipulsaUsername: settings.isipulsaUsername || "",
        isipulsaToken: "",
        ownerNumber: settings.ownerNumber || "",
        botName: settings.botName || "",
        appVersionCode: settings.appVersionCode || "",
      });
    }
  }, [settings]);

  const set = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDirty(true);
  };

  const handleSave = () => {
    const payload: Record<string, string> = {
      isipulsaUsername: form.isipulsaUsername,
      ownerNumber: form.ownerNumber,
      botName: form.botName,
      appVersionCode: form.appVersionCode,
    };
    if (form.isipulsaToken) payload.isipulsaToken = form.isipulsaToken;

    updateMutation.mutate(
      { data: payload },
      {
        onSuccess: () => {
          toast({ title: "Pengaturan disimpan" });
          setDirty(false);
          setForm((f) => ({ ...f, isipulsaToken: "" }));
          queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetIsipulsaBalanceQueryKey() });
        },
        onError: () => toast({ title: "Gagal menyimpan", variant: "destructive" }),
      }
    );
  };

  if (isLoading) {
    return (
      <div className="p-6 flex items-center gap-2 text-muted-foreground">
        <Loader2 size={16} className="animate-spin" />
        <span className="text-sm">Memuat pengaturan...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Pengaturan</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Konfigurasi bot dan kredensial isipulsa</p>
        </div>
        <Button
          onClick={handleSave}
          disabled={!dirty || updateMutation.isPending}
          size="sm"
          data-testid="button-save-settings"
        >
          {updateMutation.isPending ? <Loader2 size={14} className="animate-spin mr-1.5" /> : <Save size={14} className="mr-1.5" />}
          Simpan
        </Button>
      </div>

      {/* Balance card */}
      <div className="bg-card border border-card-border rounded-lg p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
            <Wallet size={16} className="text-primary" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Saldo isipulsa</p>
            <p className="text-lg font-bold text-foreground" data-testid="text-balance">{balance?.balance_str ?? "—"}</p>
            {balance?.username && <p className="text-[11px] text-muted-foreground">{balance.username}</p>}
          </div>
        </div>
        <button
          onClick={() => queryClient.invalidateQueries({ queryKey: getGetIsipulsaBalanceQueryKey() })}
          disabled={balanceFetching}
          className="text-muted-foreground hover:text-foreground transition-colors"
          data-testid="button-refresh-balance"
        >
          <RefreshCw size={14} className={balanceFetching ? "animate-spin" : ""} />
        </button>
      </div>

      <Section title="Kredensial isipulsa" description="Username dan token untuk API isipulsa.web.id">
        <Field label="Username" description="Username akun isipulsa">
          <Input
            value={form.isipulsaUsername}
            onChange={(e) => set("isipulsaUsername", e.target.value)}
            placeholder="username isipulsa"
            className="h-8 text-sm"
            data-testid="input-isipulsa-username"
          />
        </Field>
        <Field label="Token" description={settings?.isipulsaTokenMasked ? `Token tersimpan: ${settings.isipulsaTokenMasked}` : "Token belum diset"}>
          <div className="relative">
            <Input
              type={showToken ? "text" : "password"}
              value={form.isipulsaToken}
              onChange={(e) => set("isipulsaToken", e.target.value)}
              placeholder="Masukkan token baru untuk menggantinya"
              className="h-8 text-sm pr-9"
              data-testid="input-isipulsa-token"
            />
            <button
              onClick={() => setShowToken(!showToken)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              data-testid="button-toggle-token"
            >
              {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </Field>
        <Field label="App Version Code" description="Versi aplikasi isipulsa (default: 250608)">
          <Input
            value={form.appVersionCode}
            onChange={(e) => set("appVersionCode", e.target.value)}
            placeholder="250608"
            className="h-8 text-sm"
            data-testid="input-app-version"
          />
        </Field>
      </Section>

      <Section title="Konfigurasi Bot" description="Identitas dan owner bot WhatsApp">
        <Field label="Nama Bot" description="Nama yang ditampilkan bot">
          <Input
            value={form.botName}
            onChange={(e) => set("botName", e.target.value)}
            placeholder="Bot Pulsa"
            className="h-8 text-sm"
            data-testid="input-bot-name"
          />
        </Field>
        <Field label="Nomor Owner" description="Nomor WhatsApp owner (format: 628xxx)">
          <Input
            value={form.ownerNumber}
            onChange={(e) => set("ownerNumber", e.target.value)}
            placeholder="628123456789"
            className="h-8 text-sm font-mono"
            data-testid="input-owner-number"
          />
        </Field>
      </Section>

      <Section title="Command Bot (Referensi)">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            { group: "Owner", cmds: [
              { cmd: ".saldo", desc: "Cek saldo bot" },
              { cmd: ".trx [n]", desc: "Transaksi terakhir" },
              { cmd: ".addpaket", desc: "Tambah paket (multi-step)" },
              { cmd: ".importpaket", desc: "Import bulk dari JSON" },
              { cmd: ".delpaket <kode>", desc: "Hapus paket" },
              { cmd: ".editpaket <kode> harga <baru>", desc: "Edit harga" },
            ]},
            { group: "Semua User", cmds: [
              { cmd: ".loginpulsa", desc: "Login akun isipulsa" },
              { cmd: ".logoutpulsa", desc: "Logout akun" },
              { cmd: ".saldoku", desc: "Cek saldo sendiri" },
              { cmd: ".listpaket [op]", desc: "Daftar paket" },
              { cmd: ".cekop <nomor>", desc: "Deteksi operator" },
              { cmd: ".beli <nomor> <kode>", desc: "Beli paket" },
            ]},
          ].map(({ group, cmds }) => (
            <div key={group}>
              <p className="text-xs font-semibold text-foreground mb-2">{group}</p>
              <div className="space-y-1.5">
                {cmds.map(({ cmd, desc }) => (
                  <div key={cmd} className="flex items-start gap-2">
                    <code className="px-1 py-0.5 rounded bg-muted text-primary font-mono text-[10px] shrink-0">{cmd}</code>
                    <span className="text-muted-foreground text-[11px]">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
