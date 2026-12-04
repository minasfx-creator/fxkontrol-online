/**
 * Equipment — the operator's real pyrotechnic products with caliber,
 * launch velocity and burn time. Products appear in the editor library
 * ("Meus equipamentos") and drive the 3D simulation.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, Library, Package, CloudOff, Cloud, Loader2, AlertTriangle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import Seo from '@/components/Seo';
import type { PartType } from '@/data/effectLibrary';
import { getMergedEffectsCatalog } from '@/data/effectsLibraries/registry';
import { useEquipmentStore } from '@/store/useEquipmentStore';
import {
  AERIAL_TYPES, EQUIPMENT_LIMITS, blankEquipment, breakHeightFromVelocity, equipmentFromEffect,
  liftTimeFromVelocity, validateEquipment, type EquipmentIssue, type PyroEquipment,
} from '@/lib/pyroEquipment';

const PART_TYPES: { value: PartType; label: string }[] = [
  { value: 'shell', label: 'Bomba / morteiro' },
  { value: 'cake', label: 'Torta (cake)' },
  { value: 'candle', label: 'Vela romana' },
  { value: 'comet', label: 'Cometa' },
  { value: 'mine', label: 'Mina' },
  { value: 'rocket', label: 'Foguete' },
  { value: 'single_shot', label: 'Tiro único' },
  { value: 'gerb', label: 'Chafariz (gerb)' },
  { value: 'waterfall', label: 'Cascata' },
  { value: 'flame', label: 'Chama' },
  { value: 'fan', label: 'Leque' },
  { value: 'sfx', label: 'Efeito especial' },
];
const typeLabel = (t: PartType) => PART_TYPES.find((p) => p.value === t)?.label ?? t;
const fmt = (n: number, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('pt-BR');

function SyncChip() {
  const status = useEquipmentStore((s) => s.status);
  const lastError = useEquipmentStore((s) => s.lastError);
  if (status === 'syncing') return <span className="ds-status-sync inline-flex items-center gap-1 text-ds-caption px-2 py-1 rounded-md"><Loader2 className="w-3 h-3 animate-spin" /> Salvando…</span>;
  if (status === 'error') return <span className="ds-status-fail inline-flex items-center gap-1 text-ds-caption px-2 py-1 rounded-md" title={lastError ?? ''}><AlertTriangle className="w-3 h-3" /> Erro ao salvar online</span>;
  if (status === 'offline') return <span className="ds-status-warn inline-flex items-center gap-1 text-ds-caption px-2 py-1 rounded-md"><CloudOff className="w-3 h-3" /> Só neste aparelho</span>;
  return <span className="ds-status-ok inline-flex items-center gap-1 text-ds-caption px-2 py-1 rounded-md"><Cloud className="w-3 h-3" /> Salvo na sua conta</span>;
}

function NumberField({ id, label, unit, value, onChange, error, min, max, step }: {
  id: string; label: string; unit: string; value: number; onChange: (n: number) => void;
  error?: string; min: number; max: number; step?: number;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-ds-label">{label} <span className="text-muted-foreground">({unit})</span></Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step ?? 'any'}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
        aria-invalid={!!error}
        className="h-11 ds-mono"
      />
      {error && <p className="text-ds-caption text-destructive">{error}</p>}
    </div>
  );
}

function EquipmentForm({ value, onChange, issues }: { value: PyroEquipment; onChange: (v: PyroEquipment) => void; issues: EquipmentIssue[] }) {
  const err = (f: EquipmentIssue['field']) => issues.find((i) => i.field === f)?.message;
  const set = <K extends keyof PyroEquipment>(k: K, v: PyroEquipment[K]) => onChange({ ...value, [k]: v });
  const aerial = AERIAL_TYPES.has(value.partType);
  const h = breakHeightFromVelocity(value.muzzleVelocity);
  const t = liftTimeFromVelocity(value.muzzleVelocity);
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="eq-name" className="text-ds-label">Nome do produto</Label>
          <Input id="eq-name" value={value.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: Bomba Peônia Vermelha 3”" className="h-11" aria-invalid={!!err('name')} />
          {err('name') && <p className="text-ds-caption text-destructive">{err('name')}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="eq-supplier" className="text-ds-label">Fornecedor</Label>
          <Input id="eq-supplier" value={value.supplier} onChange={(e) => set('supplier', e.target.value)} className="h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="eq-part" className="text-ds-label">Código do produto</Label>
          <Input id="eq-part" value={value.partNumber} onChange={(e) => set('partNumber', e.target.value)} className="h-11 ds-mono" />
        </div>
        <div className="space-y-1">
          <Label className="text-ds-label">Tipo</Label>
          <Select value={value.partType} onValueChange={(v) => set('partType', v as PartType)}>
            <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PART_TYPES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="eq-color" className="text-ds-label">Cor principal</Label>
          <div className="flex gap-2">
            <input id="eq-color" type="color" value={value.color} onChange={(e) => set('color', e.target.value)} className="h-11 w-14 rounded-md border border-border bg-transparent" />
            <Input value={value.color} onChange={(e) => set('color', e.target.value)} className="h-11 ds-mono" aria-label="Código da cor" />
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField id="eq-cal" label="Calibre" unit="mm" value={value.caliberMm} onChange={(n) => set('caliberMm', n)} error={err('caliberMm')} {...EQUIPMENT_LIMITS.caliberMm} step={1} />
        <NumberField id="eq-vel" label="Velocidade de saída" unit="m/s" value={value.muzzleVelocity} onChange={(n) => set('muzzleVelocity', n)} error={err('muzzleVelocity')} {...EQUIPMENT_LIMITS.muzzleVelocity} step={1} />
        <NumberField id="eq-burn" label="Tempo de queima" unit="s" value={value.burnTime} onChange={(n) => set('burnTime', n)} error={err('burnTime')} {...EQUIPMENT_LIMITS.burnTime} step={0.1} />
      </div>

      <div className="rounded-lg border border-border/40 bg-muted/30 px-3 py-2 text-ds-label ds-mono">
        {aerial && Number.isFinite(h) && h > 0
          ? <>Na simulação: sobe em {fmt(t, 2)} s e abre a {fmt(h, 0)} m · queima {fmt(value.burnTime)} s</>
          : <>Na simulação: queima {Number.isFinite(value.burnTime) ? fmt(value.burnTime) : '—'} s no chão</>}
      </div>

      <div className="space-y-1">
        <Label htmlFor="eq-notes" className="text-ds-label">Observações</Label>
        <Textarea id="eq-notes" value={value.notes} onChange={(e) => set('notes', e.target.value)} rows={2} />
      </div>
    </div>
  );
}

function CatalogPicker({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (eq: PyroEquipment) => void }) {
  const [q, setQ] = useState('');
  const entries = useMemo(() => (open ? getMergedEffectsCatalog().entries.filter((e) => e.effect.type === 'firework') : []), [open]);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? entries.filter((e) => `${e.effect.name} ${e.manufacturer} ${e.effect.pattern ?? ''}`.toLowerCase().includes(s)) : entries;
    return list.slice(0, 60);
  }, [entries, q]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Começar do catálogo</DialogTitle>
          <DialogDescription>Escolha um efeito parecido. Depois ajuste calibre, velocidade e queima do seu produto.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, fabricante ou padrão" className="h-11 pl-9" />
        </div>
        <ScrollArea className="h-[50vh]">
          <ul className="space-y-1 pr-2">
            {results.map(({ effect, manufacturer }) => (
              <li key={effect.id}>
                <button
                  type="button"
                  onClick={() => onPick(equipmentFromEffect(effect))}
                  className="w-full flex items-center gap-3 rounded-md px-3 py-2.5 text-left ds-interactive hover:bg-muted/50"
                >
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: effect.color }} aria-hidden />
                  <span className="flex-1 min-w-0">
                    <span className="block text-ds-label truncate">{effect.name}</span>
                    <span className="block text-ds-caption text-muted-foreground">{manufacturer} · {typeLabel((effect.partType ?? 'shell') as PartType)}{effect.caliber ? ` · ${Math.round(effect.caliber * 25.4)} mm` : ''}</span>
                  </span>
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="text-ds-label text-muted-foreground px-3 py-6 text-center">Nenhum efeito encontrado.</li>}
          </ul>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

export default function Equipment() {
  const items = useEquipmentStore((s) => s.items);
  const upsert = useEquipmentStore((s) => s.upsert);
  const remove = useEquipmentStore((s) => s.remove);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<PyroEquipment | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [issues, setIssues] = useState<EquipmentIssue[]>([]);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [toDelete, setToDelete] = useState<PyroEquipment | null>(null);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? items.filter((e) => `${e.name} ${e.supplier} ${e.partNumber}`.toLowerCase().includes(s)) : items;
  }, [items, q]);

  const openNew = (eq: PyroEquipment) => { setIssues([]); setIsNew(true); setEditing(eq); };
  const openEdit = (eq: PyroEquipment) => { setIssues([]); setIsNew(false); setEditing({ ...eq }); };

  const submit = async () => {
    if (!editing) return;
    const found = validateEquipment(editing);
    setIssues(found);
    if (found.length) return;
    const eq = { ...editing, name: editing.name.trim() };
    setEditing(null);
    await upsert(eq);
    toast.success(isNew ? 'Produto cadastrado' : 'Produto atualizado');
  };

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <Seo title="Equipamentos · FXKontrol" description="Cadastre seus fogos reais com calibre, velocidade e tempo de queima para programar o show." path="/equipamentos" noindex />
      <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10 space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <Link to="/editor" className="inline-flex items-center gap-1 text-ds-caption text-muted-foreground hover:text-foreground"><ArrowLeft className="w-3 h-3" /> Editor 3D</Link>
            <h1 className="text-ds-h2 font-display">Meus equipamentos</h1>
            <p className="text-ds-label text-muted-foreground max-w-xl">Seus fogos reais com calibre, velocidade de saída e tempo de queima. Eles aparecem no topo da biblioteca do editor e a simulação usa esses números.</p>
          </div>
          <SyncChip />
        </header>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, fornecedor ou código" className="h-11 pl-9" aria-label="Buscar equipamentos" />
          </div>
          <Button variant="outline" className="h-11" onClick={() => setCatalogOpen(true)}><Library className="w-4 h-4 mr-2" /> Do catálogo</Button>
          <Button className="h-11" onClick={() => openNew(blankEquipment())}><Plus className="w-4 h-4 mr-2" /> Novo produto</Button>
        </div>

        {items.length === 0 ? (
          <section className="rounded-xl border border-dashed border-border p-10 text-center space-y-3">
            <Package className="w-8 h-8 mx-auto text-muted-foreground" />
            <p className="text-ds-body">Nenhum equipamento cadastrado ainda.</p>
            <p className="text-ds-label text-muted-foreground">Cadastre do zero ou comece de um efeito do catálogo e ajuste os valores do seu produto.</p>
          </section>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {filtered.map((eq) => {
              const aerial = AERIAL_TYPES.has(eq.partType);
              return (
                <li key={eq.id} className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <span className="mt-1 w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: eq.color }} aria-hidden />
                    <div className="flex-1 min-w-0">
                      <p className="text-ds-body font-semibold truncate">{eq.name}</p>
                      <p className="text-ds-caption text-muted-foreground truncate">{typeLabel(eq.partType)}{eq.supplier ? ` · ${eq.supplier}` : ''}{eq.partNumber ? ` · ${eq.partNumber}` : ''}</p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => openEdit(eq)} aria-label={`Editar ${eq.name}`}><Pencil className="w-4 h-4" /></Button>
                    <Button variant="ghost" size="icon" className="h-10 w-10 text-destructive" onClick={() => setToDelete(eq)} aria-label={`Excluir ${eq.name}`}><Trash2 className="w-4 h-4" /></Button>
                  </div>
                  <dl className="grid grid-cols-3 gap-2 ds-mono">
                    <div className="rounded-md bg-muted/40 px-2 py-1.5"><dt className="text-ds-caption text-muted-foreground">Calibre</dt><dd className="text-ds-label">{fmt(eq.caliberMm, 0)} mm</dd></div>
                    <div className="rounded-md bg-muted/40 px-2 py-1.5"><dt className="text-ds-caption text-muted-foreground">Velocidade</dt><dd className="text-ds-label">{aerial ? `${fmt(eq.muzzleVelocity, 0)} m/s` : '—'}</dd></div>
                    <div className="rounded-md bg-muted/40 px-2 py-1.5"><dt className="text-ds-caption text-muted-foreground">Queima</dt><dd className="text-ds-label">{fmt(eq.burnTime)} s</dd></div>
                  </dl>
                  {aerial && (
                    <p className="text-ds-caption text-muted-foreground ds-mono">Sobe em {fmt(liftTimeFromVelocity(eq.muzzleVelocity), 2)} s · abre a {fmt(breakHeightFromVelocity(eq.muzzleVelocity), 0)} m</p>
                  )}
                </li>
              );
            })}
            {filtered.length === 0 && <li className="text-ds-label text-muted-foreground sm:col-span-2 text-center py-6">Nada encontrado para “{q}”.</li>}
          </ul>
        )}
      </div>

      <CatalogPicker open={catalogOpen} onOpenChange={setCatalogOpen} onPick={(eq) => { setCatalogOpen(false); openNew(eq); }} />

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <DialogContent className="max-w-2xl max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isNew ? 'Novo produto' : 'Editar produto'}</DialogTitle>
            <DialogDescription>Use os valores da ficha técnica do fornecedor.</DialogDescription>
          </DialogHeader>
          {editing && <EquipmentForm value={editing} onChange={setEditing} issues={issues} />}
          <DialogFooter className="gap-2">
            <Button variant="outline" className="h-11" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button className="h-11" onClick={submit}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => { if (!o) setToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{toDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Disparos já colocados no show com este produto deixam de aparecer na simulação.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Cancelar</AlertDialogCancel>
            <AlertDialogAction className="h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async () => { if (toDelete) { await remove(toDelete.id); toast.success('Produto excluído'); } setToDelete(null); }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
