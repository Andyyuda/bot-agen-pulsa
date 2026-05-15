import {
  useListCatalog,
  useAddCatalogItem,
  useUpdateCatalogItem,
  useDeleteCatalogItem,
  useImportCatalog,
  getListCatalogQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Trash2, Pencil, Download, Loader2, Search, X, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const OPERATORS = ["Semua", "Telkomsel", "XL", "Axis", "Indosat", "Three", "Smartfren", "PLN", "Byu", "Umum"];

const operatorColors: Record<string, string> = {
  Telkomsel: "bg-red-500/15 text-red-400 border-red-500/20",
  XL: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  Axis: "bg-purple-500/15 text-purple-400 border-purple-500/20",
  Indosat: "bg-yellow-500/15 text-yellow-400 border-yellow-500/20",
  Three: "bg-green-500/15 text-green-400 border-green-500/20",
  Smartfren: "bg-orange-500/15 text-orange-400 border-orange-500/20",
  PLN: "bg-teal-500/15 text-teal-400 border-teal-500/20",
  Byu: "bg-pink-500/15 text-pink-400 border-pink-500/20",
  Umum: "bg-muted text-muted-foreground border-border",
};

const rp = (n: number) => `Rp ${Number(n).toLocaleString("id-ID")}`;

type CatalogFormData = { kode: string; voucherId: string; nama: string; harga: string };

export default function Catalog() {
  const [filterOp, setFilterOp] = useState("Semua");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editItem, setEditItem] = useState<{ kode: string; harga: number } | null>(null);
  const [editHarga, setEditHarga] = useState("");
  const [importJson, setImportJson] = useState("");

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: items = [], isLoading } = useListCatalog(
    filterOp !== "Semua" ? { operator: filterOp } : {}
  );

  const addMutation = useAddCatalogItem();
  const updateMutation = useUpdateCatalogItem();
  const deleteMutation = useDeleteCatalogItem();
  const importMutation = useImportCatalog();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListCatalogQueryKey() });

  const form = useForm<CatalogFormData>({
    defaultValues: { kode: "", voucherId: "", nama: "", harga: "" },
  });

  const filtered = items.filter((item) =>
    !search || item.nama.toLowerCase().includes(search.toLowerCase()) || item.kode.toLowerCase().includes(search.toLowerCase())
  );

  const handleAdd = (data: CatalogFormData) => {
    addMutation.mutate(
      { data: { kode: data.kode.toLowerCase().replace(/\s+/g, "_"), voucherId: data.voucherId, nama: data.nama, harga: parseInt(data.harga) } },
      {
        onSuccess: () => {
          toast({ title: "Paket ditambahkan" });
          form.reset();
          setShowAdd(false);
          invalidate();
        },
        onError: () => toast({ title: "Gagal menambahkan paket", variant: "destructive" }),
      }
    );
  };

  const handleDelete = (kode: string) => {
    deleteMutation.mutate(
      { kode },
      {
        onSuccess: () => { toast({ title: "Paket dihapus" }); invalidate(); },
        onError: () => toast({ title: "Gagal hapus", variant: "destructive" }),
      }
    );
  };

  const handleEdit = (kode: string) => {
    updateMutation.mutate(
      { kode, data: { harga: parseInt(editHarga) } },
      {
        onSuccess: () => { toast({ title: "Harga diperbarui" }); setEditItem(null); invalidate(); },
        onError: () => toast({ title: "Gagal update", variant: "destructive" }),
      }
    );
  };

  const handleImport = () => {
    importMutation.mutate(
      { data: { json: importJson } },
      {
        onSuccess: (res) => {
          toast({ title: `Import selesai — ${res.added} paket ditambahkan` });
          setShowImport(false);
          setImportJson("");
          invalidate();
        },
        onError: () => toast({ title: "JSON tidak valid", variant: "destructive" }),
      }
    );
  };

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Katalog Paket</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{items.length} paket tersedia</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowImport(true)} data-testid="button-import">
            <Download size={14} />
            <span className="ml-1.5">Import JSON</span>
          </Button>
          <Button size="sm" onClick={() => setShowAdd(true)} data-testid="button-add-paket">
            <Plus size={14} />
            <span className="ml-1.5">Tambah Paket</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-48 max-w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Cari paket..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-sm"
            data-testid="input-search"
          />
          {search && (
            <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
              <X size={12} />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {OPERATORS.map((op) => (
            <button
              key={op}
              onClick={() => setFilterOp(op)}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                filterOp === op
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
              data-testid={`filter-${op.toLowerCase()}`}
            >
              {op}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-card border border-card-border rounded-lg overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16 gap-2">
            <Loader2 size={18} className="animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat katalog...</p>
          </div>
        ) : !filtered.length ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2">
            <p className="text-sm text-muted-foreground">
              {search || filterOp !== "Semua" ? "Tidak ada paket yang cocok" : "Belum ada paket — tambahkan di atas"}
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">Kode</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">Nama Paket</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium hidden sm:table-cell">Operator</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">Harga</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium hidden md:table-cell">Voucher ID</th>
                <th className="px-4 py-3 w-20"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, idx) => (
                <tr
                  key={item.kode}
                  className={cn("border-b border-card-border last:border-0 hover:bg-accent/30 transition-colors", idx % 2 === 0 ? "" : "bg-muted/20")}
                  data-testid={`row-catalog-${item.kode}`}
                >
                  <td className="px-4 py-3">
                    <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono text-primary">{item.kode}</code>
                  </td>
                  <td className="px-4 py-3 text-foreground max-w-48 truncate">{item.nama}</td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium", operatorColors[item.operator] || operatorColors.Umum)}>
                      {item.operator}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-foreground">
                    {editItem?.kode === item.kode ? (
                      <div className="flex items-center gap-1">
                        <Input
                          value={editHarga}
                          onChange={(e) => setEditHarga(e.target.value)}
                          className="h-7 w-28 text-xs font-mono"
                          autoFocus
                          data-testid={`input-edit-harga-${item.kode}`}
                        />
                        <button
                          onClick={() => handleEdit(item.kode)}
                          disabled={updateMutation.isPending}
                          className="text-primary hover:text-primary/80"
                          data-testid={`button-save-${item.kode}`}
                        >
                          <Check size={14} />
                        </button>
                        <button onClick={() => setEditItem(null)} className="text-muted-foreground hover:text-foreground">
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      rp(item.harga)
                    )}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <code className="text-xs text-muted-foreground font-mono">{item.voucherId}</code>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <button
                        onClick={() => { setEditItem({ kode: item.kode, harga: item.harga }); setEditHarga(String(item.harga)); }}
                        className="p-1 text-muted-foreground hover:text-foreground transition-colors"
                        data-testid={`button-edit-${item.kode}`}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        onClick={() => handleDelete(item.kode)}
                        disabled={deleteMutation.isPending}
                        className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                        data-testid={`button-delete-${item.kode}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Add Dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Paket Baru</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleAdd)} className="space-y-4">
              <FormField control={form.control} name="kode" rules={{ required: "Wajib diisi" }} render={({ field }) => (
                <FormItem>
                  <FormLabel>Kode</FormLabel>
                  <FormControl><Input placeholder="xl_14gb" {...field} data-testid="input-kode" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="voucherId" rules={{ required: "Wajib diisi" }} render={({ field }) => (
                <FormItem>
                  <FormLabel>Voucher ID</FormLabel>
                  <FormControl><Input placeholder="8021" {...field} data-testid="input-voucher-id" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="nama" rules={{ required: "Wajib diisi" }} render={({ field }) => (
                <FormItem>
                  <FormLabel>Nama Paket</FormLabel>
                  <FormControl><Input placeholder="XL Flex M+ 14GB 28hr" {...field} data-testid="input-nama" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="harga" rules={{ required: "Wajib diisi" }} render={({ field }) => (
                <FormItem>
                  <FormLabel>Harga Jual (Rp)</FormLabel>
                  <FormControl><Input placeholder="75000" type="number" {...field} data-testid="input-harga" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>Batal</Button>
                <Button type="submit" disabled={addMutation.isPending} data-testid="button-submit-add">
                  {addMutation.isPending ? <Loader2 size={14} className="animate-spin mr-1.5" /> : null}
                  Tambahkan
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={showImport} onOpenChange={setShowImport}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import Paket dari JSON isipulsa</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">Paste JSON dari PCAPdroid / isipulsa app. Format yang didukung: array voucher atau objek dengan field results/vouchers/data.</p>
            <textarea
              className="w-full h-48 text-xs font-mono bg-muted border border-border rounded-md p-3 resize-none focus:outline-none focus:ring-1 focus:ring-ring"
              placeholder='[{"id": "8021", "name": "XL 14GB", "price": 75000}, ...]'
              value={importJson}
              onChange={(e) => setImportJson(e.target.value)}
              data-testid="textarea-import-json"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowImport(false)}>Batal</Button>
            <Button onClick={handleImport} disabled={importMutation.isPending || !importJson.trim()} data-testid="button-submit-import">
              {importMutation.isPending ? <Loader2 size={14} className="animate-spin mr-1.5" /> : null}
              Import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
