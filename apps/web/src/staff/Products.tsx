import { useState, type ReactNode } from 'react';
import { api, money, type Ev, type Product, type StaffView, type VType } from '../api';
import { useAction } from '../hooks';
import { useT } from '../i18n';
import { Button, Card, cx, ErrorNote, Tag, TYPE_NAME } from '../ui';

const field = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 outline-none focus:border-brand focus:ring-1 focus:ring-brand';
const TYPES: VType[] = ['2W', '3W', '4W'];
const TERMS = [12, 24, 36];
const EMPTY: Omit<Product, 'id'> = { name: '', types: ['3W'], terms: [12, 24, 36], min_down_pct: 20, fee_pct: 18, min_earn_month: 200, min_months_driving: 6, share_pct: 30, needs_approval: false, active: true };

function Pick<T extends string | number>({ all, chosen, onChange }: { all: T[]; chosen: T[]; onChange: (next: T[]) => void }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {all.map((x) => {
        const on = chosen.includes(x);
        return (
          <button key={x} type="button" aria-pressed={on} onClick={() => onChange(on ? chosen.filter((c) => c !== x) : [...chosen, x])}
            className={cx('min-h-10 rounded-lg border px-3 text-sm font-semibold', on ? 'border-brand bg-brand text-white' : 'border-line bg-white text-mut')}>{x}</button>
        );
      })}
    </div>
  );
}

function ProductForm({ start, onDone, onClose }: { start: Omit<Product, 'id'> & { id?: string }; onDone: (v: StaffView) => void; onClose: () => void }) {
  const t = useT();
  const act = useAction();
  const [p, setP] = useState(start);
  const set = (patch: Partial<Product>) => setP({ ...p, ...patch });
  const number = (key: 'min_down_pct' | 'fee_pct' | 'min_earn_month' | 'min_months_driving' | 'share_pct', label: ReactNode, min: number, max: number, step = 1) => (
    <label>{label}<input className={field} type="number" required min={min} max={max} step={step} value={Number.isNaN(p[key]) ? '' : p[key]} onChange={(e) => set({ [key]: e.target.valueAsNumber })} /></label>
  );
  return (
    <form
      className="mt-3 space-y-3 rounded-xl bg-paper p-3 text-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        const { id, ...data } = p;
        const next = await act.run(() => (id ? api.editProduct(id, data) : api.addProduct(data)));
        if (next) { onDone(next); onClose(); }
      }}
    >
      <label className="block">{t('Product name')}<input className={field} required maxLength={60} value={p.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <div>{t('Vehicle types')}<Pick all={TYPES} chosen={p.types} onChange={(types) => set({ types })} /></div>
      <div>{t('Months the driver can choose')}<Pick all={[...new Set([...TERMS, ...start.terms])].sort((a, b) => a - b)} chosen={p.terms} onChange={(terms) => set({ terms })} /></div>
      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {number('min_down_pct', t('Smallest down payment (%)'), 0, 90)}
        {number('fee_pct', t('Yearly interest (%), at most 18'), 0, 18, 0.1)}
        {number('share_pct', t('Share of earnings (%), at most 30'), 5, 30)}
        {number('min_earn_month', t('Smallest monthly earnings ($)'), 0, 10000)}
        {number('min_months_driving', t('Smallest number of months driving'), 0, 120)}
      </div>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-brand" checked={p.needs_approval} onChange={(e) => set({ needs_approval: e.target.checked })} />{t('A finance partner has to approve each request')}</label>
      <ErrorNote error={act.error && t(act.error)} />
      <div className="flex gap-2">
        <Button className="w-auto" disabled={act.busy || !p.types.length || !p.terms.length}>{t('Save')}</Button>
        <Button type="button" variant="white" className="w-auto" onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </form>
  );
}

/** The repayment products. A change shows in every driver's plan at once; running trade-ins keep their terms. */
export function Products({ products, onDone }: { products: Product[]; onDone: (v: StaffView) => void }) {
  const t = useT();
  const act = useAction();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <b>{t('Repayment products')}</b>
        <Button variant="ghost" className="w-auto" onClick={() => setOpen(open === 'new' ? null : 'new')}>{t('Add a product')}</Button>
      </div>
      <p className="text-sm text-mut">{t('Changes show in drivers’ plans straight away. Trade-ins already sent keep their terms.')}</p>
      <ErrorNote error={act.error && t(act.error)} />
      {open === 'new' && <ProductForm start={EMPTY} onDone={onDone} onClose={() => setOpen(null)} />}
      {products.map((p) => (
        <div key={p.id} className="mt-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1 basis-60">
              <b>{p.name}</b> <Tag tone={p.active ? 'green' : 'grey'}>{t(p.active ? 'On' : 'Off')}</Tag>
              <div className="text-sm text-mut">
                {p.types.map((x) => t(TYPE_NAME[x])).join(', ')} · {t('{n} months', { n: p.terms.join(' / ') })} · {t('{n}% interest a month', { n: p.fee_pct / 12 })} · {t('{n}% down', { n: p.min_down_pct })} · {t('up to {n}% of earnings', { n: p.share_pct })}
              </div>
              <div className="text-sm text-mut">{t('Needs {earn} a month and {n} months driving', { earn: money(p.min_earn_month), n: p.min_months_driving })}{p.needs_approval && ` · ${t('needs finance partner approval')}`}</div>
            </div>
            <Button variant="ghost" className="w-auto" onClick={() => setOpen(open === p.id ? null : p.id)}>{t('Change')}</Button>
            <Button variant="ghost" className="w-auto" disabled={act.busy} onClick={async () => { const next = await act.run(() => api.editProduct(p.id, { active: !p.active })); if (next) onDone(next); }}>
              {t(p.active ? 'Switch off' : 'Switch on')}
            </Button>
          </div>
          {open === p.id && <ProductForm start={p} onDone={onDone} onClose={() => setOpen(null)} />}
        </div>
      ))}
    </Card>
  );
}

function EvRow({ e, onDone }: { e: Ev; onDone: (v: StaffView) => void }) {
  const t = useT();
  const act = useAction();
  const [edit, setEdit] = useState<{ stock: string; price: string } | null>(null);
  const small = 'w-24 rounded-lg border border-line bg-white px-2 py-1.5';
  return (
    <form
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-2 text-sm"
      onSubmit={async (x) => {
        x.preventDefault();
        if (!edit) return;
        const next = await act.run(() => api.editEv(e.id, { stock: Number(edit.stock), price: Number(edit.price) }));
        if (next) { onDone(next); setEdit(null); }
      }}
    >
      <span className="min-w-0 flex-1 basis-48"><b>{e.model}</b> <span className="text-mut">{e.type} · {t('about {n} km', { n: e.range_km })}</span></span>
      {edit ? (
        <>
          <label>{t('Price')} <input className={small} type="number" required min={500} max={100000} value={edit.price} onChange={(x) => setEdit({ ...edit, price: x.target.value })} /></label>
          <label>{t('Stock')} <input className={small} type="number" required min={0} max={1000} value={edit.stock} onChange={(x) => setEdit({ ...edit, stock: x.target.value })} /></label>
          <Button className="w-auto" disabled={act.busy}>{t('Save')}</Button>
          <Button type="button" variant="white" className="w-auto" onClick={() => setEdit(null)}>{t('Cancel')}</Button>
        </>
      ) : (
        <>
          <span>{money(e.price)}</span>
          {e.stock > 0 ? <Tag>{t('{n} in stock', { n: e.stock })}{e.held > 0 && ` · ${t('{n} held', { n: e.held })}`}</Tag> : <Tag tone="red">{t('Out of stock')}</Tag>}
          <Button type="button" variant="ghost" className="w-auto" onClick={() => setEdit({ stock: String(e.stock), price: String(e.price) })}>{t('Change')}</Button>
        </>
      )}
      <ErrorNote error={act.error && t(act.error)} />
    </form>
  );
}

/** The EVs drivers can choose. Those out of stock are hidden from drivers. */
export function Stock({ evs, onDone }: { evs: Ev[]; onDone: (v: StaffView) => void }) {
  const t = useT();
  return (
    <Card>
      <b className="mb-2 block">{t('EVs in stock')}</b>
      {evs.map((e) => <EvRow key={e.id} e={e} onDone={onDone} />)}
    </Card>
  );
}
