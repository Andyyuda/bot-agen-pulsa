import { useListTransactions } from "@workspace/api-client-react";
import { useState } from "react";
import { CheckCircle2, Clock, CornerDownLeft, XCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { getListTransactionsQueryKey } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

const LIMITS = [10, 20, 50];

function StatusIcon({ is_success, is_in_process, is_refund }: { is_success: boolean; is_in_process: boolean; is_refund: boolean }) {
  if (is_success) return <CheckCircle2 size={15} className="text-primary shrink-0" />;
  if (is_in_process) return <Clock size={15} className="text-yellow-400 shrink-0 animate-pulse" />;
  if (is_refund) return <CornerDownLeft size={15} className="text-blue-400 shrink-0" />;
  return <XCircle size={15} className="text-destructive shrink-0" />;
}

function statusLabel(t: { is_success: boolean; is_in_process: boolean; is_refund: boolean }) {
  if (t.is_success) return { text: "Sukses", cls: "text-primary bg-primary/10 border-primary/20" };
  if (t.is_in_process) return { text: "Proses", cls: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20" };
  if (t.is_refund) return { text: "Refund", cls: "text-blue-400 bg-blue-500/10 border-blue-500/20" };
  return { text: "Gagal", cls: "text-destructive bg-destructive/10 border-destructive/20" };
}

export default function Transactions() {
  const [limit, setLimit] = useState(10);
  const queryClient = useQueryClient();

  const { data, isLoading, isFetching } = useListTransactions({ limit });

  const results = data?.results ?? [];
  const total = data?.total;

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: getListTransactionsQueryKey() });
  };

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Transaksi</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {total != null ? `Total ${total} transaksi` : "Riwayat transaksi isipulsa"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {LIMITS.map((l) => (
            <button
              key={l}
              onClick={() => setLimit(l)}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                limit === l ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-accent"
              )}
              data-testid={`limit-${l}`}
            >
              {l}
            </button>
          ))}
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isFetching} data-testid="button-refresh">
            <RefreshCw size={14} className={cn(isFetching && "animate-spin")} />
          </Button>
        </div>
      </div>

      <div className="bg-card border border-card-border rounded-lg overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16 gap-2">
            <Loader2 size={18} className="animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat transaksi...</p>
          </div>
        ) : !results.length ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2">
            <p className="text-sm text-muted-foreground">Belum ada transaksi atau kredensial isipulsa belum dikonfigurasi</p>
            <p className="text-xs text-muted-foreground">Atur kredensial di halaman Pengaturan</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">Status</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">Paket</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">Nomor</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">Harga</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium hidden md:table-cell">ID</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium hidden lg:table-cell">Tanggal</th>
              </tr>
            </thead>
            <tbody>
              {results.map((t, idx) => {
                const status = statusLabel(t);
                return (
                  <tr
                    key={t.id ?? idx}
                    className="border-b border-card-border last:border-0 hover:bg-accent/30 transition-colors"
                    data-testid={`row-transaction-${idx}`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <StatusIcon {...t} />
                        <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium hidden sm:inline", status.cls)}>
                          {status.text}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-foreground max-w-40 truncate">{t.voucher_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-foreground">{t.phone}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-foreground whitespace-nowrap">{t.price_str}</td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <code className="text-[10px] text-muted-foreground font-mono">{t.voucher_id ?? "—"}</code>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground hidden lg:table-cell whitespace-nowrap">{t.date}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
