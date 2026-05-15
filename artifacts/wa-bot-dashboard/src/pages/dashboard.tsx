import { useGetBotStatus, useGetStats, useGetIsipulsaBalance, useLogoutBot, useRestartBot, getGetBotStatusQueryKey, getGetStatsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { CheckCircle2, XCircle, Loader2, Wifi, WifiOff, Package, Users, TrendingUp, CheckCheck, Power, RefreshCw, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

function StatCard({ label, value, icon: Icon, sub }: { label: string; value: string | number; icon: React.ElementType; sub?: string }) {
  return (
    <div className="bg-card border border-card-border rounded-lg p-4" data-testid="card-stat">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{label}</p>
        <div className="w-7 h-7 rounded-md bg-primary/10 flex items-center justify-center">
          <Icon size={14} className="text-primary" />
        </div>
      </div>
      <p className="text-2xl font-bold text-foreground" data-testid="text-stat-value">{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  );
}

function OperatorBar({ operator, count, total }: { operator: string; count: number; total: number }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <p className="text-xs text-muted-foreground w-20 truncate">{operator}</p>
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs font-mono text-foreground w-8 text-right">{count}</p>
    </div>
  );
}

function formatUptime(seconds: number | null): string {
  if (!seconds) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}j ${m}m`;
  if (m > 0) return `${m}m ${s}d`;
  return `${s}d`;
}

export default function Dashboard() {
  const queryClient = useQueryClient();
  const { data: bot, isLoading: botLoading } = useGetBotStatus();
  const { data: stats, isLoading: statsLoading } = useGetStats();
  const { data: balance } = useGetIsipulsaBalance();
  const logoutMutation = useLogoutBot();
  const restartMutation = useRestartBot();

  // Poll bot status every 3 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: getGetBotStatusQueryKey() });
    }, 3000);
    return () => clearInterval(interval);
  }, [queryClient]);

  // Refresh stats less frequently
  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: getGetStatsQueryKey() });
    }, 15000);
    return () => clearInterval(interval);
  }, [queryClient]);

  const handleLogout = () => {
    logoutMutation.mutate(undefined, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetBotStatusQueryKey() }),
    });
  };

  const handleRestart = () => {
    restartMutation.mutate(undefined, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetBotStatusQueryKey() }),
    });
  };

  const totalPaket = stats?.totalPaket ?? 0;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Monitor status bot dan statistik</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRestart}
            disabled={restartMutation.isPending}
            data-testid="button-restart-bot"
          >
            {restartMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            <span className="ml-1.5">Restart</span>
          </Button>
          {bot?.connected && (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleLogout}
              disabled={logoutMutation.isPending}
              data-testid="button-logout-bot"
            >
              {logoutMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Power size={14} />}
              <span className="ml-1.5">Logout WA</span>
            </Button>
          )}
        </div>
      </div>

      {/* Bot status card */}
      <div className="bg-card border border-card-border rounded-lg p-5" data-testid="card-bot-status">
        {botLoading ? (
          <div className="flex items-center gap-3">
            <Loader2 size={18} className="animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat status bot...</p>
          </div>
        ) : bot?.connected ? (
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center">
                <Wifi size={18} className="text-primary" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-foreground" data-testid="text-bot-name">{bot.name || "WhatsApp Bot"}</p>
                  <Badge className="text-[10px] px-1.5 py-0 bg-primary/20 text-primary border-0">Terhubung</Badge>
                </div>
                <p className="text-sm text-muted-foreground mt-0.5" data-testid="text-bot-phone">{bot.phone || "—"}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Uptime</p>
              <p className="text-sm font-mono text-foreground" data-testid="text-bot-uptime">{formatUptime(bot.uptime ?? null)}</p>
            </div>
          </div>
        ) : bot?.state === "qr" || bot?.qr ? (
          <div className="flex flex-col items-center py-4 gap-4">
            <div className="flex items-center gap-2 text-yellow-400">
              <Loader2 size={16} className="animate-spin" />
              <p className="text-sm font-medium">Scan QR Code untuk menghubungkan WhatsApp</p>
            </div>
            {bot.qr && (
              <div className="bg-white p-3 rounded-lg shadow-lg">
                <img
                  src={bot.qr}
                  alt="WhatsApp QR Code"
                  className="w-52 h-52 block"
                  data-testid="img-qr-code"
                />
              </div>
            )}
            <p className="text-xs text-muted-foreground">Buka WhatsApp → Perangkat Tertaut → Tautkan Perangkat</p>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-destructive/15 flex items-center justify-center">
              <WifiOff size={18} className="text-destructive" />
            </div>
            <div>
              <p className="font-medium text-foreground">Bot Terputus</p>
              <p className="text-sm text-muted-foreground">Klik Restart untuk menghubungkan ulang</p>
            </div>
          </div>
        )}
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Paket"
          value={statsLoading ? "—" : totalPaket}
          icon={Package}
          sub={`${stats?.totalOperators ?? 0} operator`}
        />
        <StatCard
          label="Transaksi"
          value={statsLoading ? "—" : (stats?.recentTransactions ?? 0)}
          icon={TrendingUp}
          sub="20 terakhir"
        />
        <StatCard
          label="Sukses"
          value={statsLoading ? "—" : (stats?.successfulTransactions ?? 0)}
          icon={CheckCheck}
          sub="transaksi berhasil"
        />
        <StatCard
          label="Saldo"
          value={balance?.balance_str ?? "—"}
          icon={Wallet}
          sub={balance?.username || "isipulsa"}
        />
      </div>

      {/* Bottom grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Operator breakdown */}
        <div className="bg-card border border-card-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-4">
            <Users size={14} className="text-primary" />
            <p className="text-sm font-semibold text-foreground">Distribusi Operator</p>
          </div>
          {statsLoading ? (
            <div className="flex items-center gap-2 py-4">
              <Loader2 size={14} className="animate-spin text-muted-foreground" />
              <p className="text-xs text-muted-foreground">Memuat...</p>
            </div>
          ) : !stats?.operatorBreakdown?.length ? (
            <p className="text-xs text-muted-foreground py-4 text-center">Belum ada paket — tambahkan dari Katalog</p>
          ) : (
            <div className="space-y-3">
              {stats.operatorBreakdown
                .sort((a, b) => b.count - a.count)
                .map((op) => (
                  <OperatorBar
                    key={op.operator}
                    operator={op.operator}
                    count={op.count}
                    total={totalPaket}
                  />
                ))}
            </div>
          )}
        </div>

        {/* Bot info */}
        <div className="bg-card border border-card-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-4">
            <CheckCircle2 size={14} className="text-primary" />
            <p className="text-sm font-semibold text-foreground">Command Bot</p>
          </div>
          <div className="space-y-2 text-xs">
            {[
              { cmd: ".listpaket [op]", desc: "Daftar paket (filter operator)" },
              { cmd: ".beli <no> <kode>", desc: "Beli paket dengan konfirmasi" },
              { cmd: ".cekop <nomor>", desc: "Deteksi operator" },
              { cmd: ".saldoku", desc: "Cek saldo akun isipulsa" },
              { cmd: ".loginpulsa", desc: "Login akun isipulsa" },
              { cmd: ".saldo", desc: "Saldo owner (hanya owner)" },
              { cmd: ".trx [n]", desc: "n transaksi terakhir (owner)" },
              { cmd: ".addpaket", desc: "Tambah paket (owner)" },
            ].map(({ cmd, desc }) => (
              <div key={cmd} className="flex items-start gap-2">
                <code className={cn(
                  "px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0",
                  "bg-muted text-primary"
                )}>{cmd}</code>
                <span className="text-muted-foreground">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
