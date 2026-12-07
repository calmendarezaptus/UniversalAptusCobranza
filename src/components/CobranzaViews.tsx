import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Building2, CheckCircle2, Download, FileCode2, Loader2, RefreshCw, Search } from 'lucide-react'
import { BotonCsv, BotonPdf, descargarTexto, EncabezadoImpresion } from '@/components/Exportar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SearchSelect } from '@/components/SearchSelect'
import { cn } from '@/lib/utils'
import { inputCls } from '@/lib/ui'
import {
  ANTIGUEDAD, archivo, clienteOptions, dinero, estadoCuentaCsv, facturasCfdiCsv, facturasPorMoneda, formatFecha, getClientes, getEstadoCuenta, getFacturasCfdi, getLedes,
  ledesCsv, porRevisar, PROVEEDOR_LABEL, STATUS_LABEL, validateEstadoCuenta, validateLedes, type EstadoCuenta, type FacturasCfdi, type FiltrosEc, type Ledes, type OpcionesLedes, type Option,
} from '@/lib/cobranza'

const th = 'px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 text-left whitespace-nowrap'
const num = 'px-2 text-right tabular-nums whitespace-nowrap'
const td = 'px-2 py-1'
const barra = 'border border-slate-200 rounded-xl bg-white px-3 py-2'
// Tabla densa con encabezado fijo dentro de un recuadro que ocupa casi toda la ventana.
const marco = 'border border-slate-200 rounded-xl bg-white overflow-auto max-h-[calc(100vh-120px)]'
const thead = 'sticky top-0 z-10 bg-white shadow-[0_1px_0_#e2e8f0]'
const fila = 'border-b border-slate-100 hover:bg-theme-light/60 text-slate-700'
const miniLabel = 'text-[10px] font-semibold uppercase tracking-wide text-slate-500'
const Mon = ({ m }: { m?: string }) => m ? <span className="ml-1 text-[10px] font-semibold opacity-60">{m}</span> : null
const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)
const aborted = (e: unknown) => (e as Error)?.name === 'AbortError'

function Aviso({ children, tone = 'error' }: { children: React.ReactNode; tone?: 'error' | 'warn' }) {
  return <p role="alert" className={cn('text-xs rounded-lg border p-2 flex items-start gap-1.5', tone === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800')}>
    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{children}</p>
}
const statusCls = (s: string) => s === 'overdue' ? 'bg-red-50 text-red-700 border-red-200' : s === 'paid' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200'
const Status = ({ s }: { s: string }) => <span className={cn('text-[10px] font-semibold rounded px-1.5 py-px border whitespace-nowrap', statusCls(s))}>{STATUS_LABEL[s] ?? s}</span>

// ── Estado de cuenta ──
export function EstadoCuentaTab({ org }: { org: string }) {
  const [clientes, setClientes] = useState<{ rows: Option[]; loading: boolean; error: string }>({ rows: [], loading: false, error: '' })
  const loadClientes = async () => {
    setClientes(s => ({ ...s, loading: true, error: '' }))
    try { setClientes({ rows: clienteOptions(await getClientes(org)), loading: false, error: '' }) }
    catch (e) { setClientes({ rows: [], loading: false, error: errMsg(e, 'No se pudieron cargar los clientes.') }) }
  }
  useEffect(() => { void loadClientes() }, [org]) // eslint-disable-line react-hooks/exhaustive-deps

  const [f, setF] = useState<FiltrosEc>({ cliente_id: '', estado: 'pendientes', desde: '', hasta: '' })
  const error = f.cliente_id ? validateEstadoCuenta(f) : null
  const [ec, setEc] = useState<EstadoCuenta | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const ctrl = useRef<AbortController | null>(null)
  useEffect(() => {
    if (!f.cliente_id || validateEstadoCuenta(f)) return
    ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c
    setLoading(true); setLoadError('')
    getEstadoCuenta(org, f, c.signal)
      .then(r => { if (!c.signal.aborted) { setEc(r); setLoading(false) } })
      .catch(e => { if (!aborted(e) && !c.signal.aborted) { setLoading(false); setLoadError(errMsg(e, 'No se pudo cargar el estado de cuenta.')) } })
    return () => c.abort()
  }, [org, f])

  const mostrado = ec && ec.cliente.zoho_id === f.cliente_id ? ec : null
  const grupos = useMemo(() => (mostrado ? facturasPorMoneda(mostrado) : []), [mostrado])
  return (
    <div className="space-y-2">
      <div className={cn(barra, 'flex flex-wrap items-end gap-2 print:hidden')}>
        <div className="w-full sm:w-96">
          <SearchSelect label="Cliente" icon={<Building2 className="w-3.5 h-3.5 text-slate-400" />} options={clientes.rows} value={f.cliente_id}
            onChange={id => setF(x => ({ ...x, cliente_id: id }))} loading={clientes.loading} placeholder="Elegir cliente" searchPlaceholder="Buscar cliente..."
            emptyText="No se encontraron clientes." onRefresh={() => void loadClientes()} allowClear={false} />
        </div>
        <div className="flex flex-col gap-0.5"><span className={miniLabel}>Facturas</span>
          <div className="flex gap-1 bg-slate-50 p-0.5 rounded-lg border border-slate-200 w-max" role="radiogroup" aria-label="Facturas">
            {(['pendientes', 'todas'] as const).map(v => (
              <button key={v} type="button" role="radio" aria-checked={f.estado === v} onClick={() => setF(x => ({ ...x, estado: v }))}
                className={cn('px-2.5 h-7 text-xs font-semibold rounded-md border', f.estado === v ? 'bg-white text-theme-text shadow-sm border-slate-200' : 'text-slate-500 border-transparent hover:bg-theme-light')}>
                {v === 'pendientes' ? 'Con saldo' : 'Todas'}</button>
            ))}
          </div>
        </div>
        <label className="flex flex-col gap-0.5"><span className={miniLabel}>Desde (fecha factura)</span>
          <Input type="date" className={cn(inputCls, 'h-8 w-36')} value={f.desde} onChange={e => setF(x => ({ ...x, desde: e.target.value }))} /></label>
        <label className="flex flex-col gap-0.5"><span className={miniLabel}>Fecha de corte</span>
          <Input type="date" className={cn(inputCls, 'h-8 w-36')} value={f.hasta} onChange={e => setF(x => ({ ...x, hasta: e.target.value }))} /></label>
        {mostrado && (
          <div className="flex gap-2 ml-auto">
            <BotonCsv nombre={`Estado de cuenta ${archivo(mostrado.cliente.nombre)} ${mostrado.fecha_corte}`} csv={() => estadoCuentaCsv(mostrado)} disabled={!mostrado.facturas.length} />
            <BotonPdf titulo={`Estado de cuenta ${archivo(mostrado.cliente.nombre)} ${mostrado.fecha_corte}`} />
          </div>
        )}
      </div>
      {clientes.error && <Aviso>{clientes.error}</Aviso>}
      {error && <Aviso>{error}</Aviso>}
      {loadError && <Aviso>{loadError}</Aviso>}
      {!f.cliente_id && <p className="text-sm text-slate-500">Elige un cliente para ver su estado de cuenta.</p>}
      {loading && <p role="status" className="text-sm text-slate-600 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-theme-text" />Consultando Books…</p>}
      {mostrado && (
        <div className={cn('space-y-2 transition-opacity', loading && 'opacity-50')}>
          <EncabezadoImpresion titulo="Estado de cuenta" lineas={[
            `${mostrado.estado === 'todas' ? 'Todas las facturas' : 'Facturas con saldo'}${f.desde ? ` desde el ${formatFecha(f.desde)}` : ''} · fecha de corte ${formatFecha(mostrado.fecha_corte)}`,
          ]} />
          {/* Cliente en una franja */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border border-slate-200 rounded-lg bg-white px-3 py-1.5 text-[11px] text-slate-500">
            <span className="min-w-0">
              <b className="text-sm text-slate-900">{mostrado.cliente.razon_social || mostrado.cliente.nombre}</b>
              {[mostrado.cliente.rfc, ...(mostrado.cliente.domicilio ?? [])].filter(Boolean).map(x => <span key={x}> · {x}</span>)}
            </span>
            <span className="flex flex-wrap gap-x-4">
              <span>Cobranza: <b className="text-slate-700">{mostrado.responsable_cobranza || 'sin asignar'}</b></span>
              <span>Corte {formatFecha(mostrado.fecha_corte)}</span>
              {mostrado.cliente.saldo_por_cobrar != null && <span>Saldo por cobrar (Books) <b className="text-sm text-slate-900 tabular-nums">{dinero(mostrado.cliente.saldo_por_cobrar)}</b><Mon m={mostrado.cliente.moneda} /></span>}
              {!!mostrado.cliente.creditos_sin_aplicar && <span>Créditos sin aplicar <b className="text-emerald-700 tabular-nums">{dinero(mostrado.cliente.creditos_sin_aplicar)}</b><Mon m={mostrado.cliente.moneda} /></span>}
            </span>
          </div>

          {/* Antigüedad de saldos: una fila por moneda */}
          {!!mostrado.totales_por_moneda.length && (
            <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
              <table className="w-full min-w-[900px] text-xs">
                <thead><tr className="border-b border-slate-200">
                  <th className={th}>Moneda</th><th className={cn(th, 'text-right')}>Facturas</th><th className={cn(th, 'text-right')}>Total</th><th className={cn(th, 'text-right')}>Pagado</th>
                  {ANTIGUEDAD.map(x => <th key={x.key} className={cn(th, 'text-right')}>{x.label}</th>)}<th className={cn(th, 'text-right')}>Saldo</th>
                </tr></thead>
                <tbody>
                  {mostrado.totales_por_moneda.map(t => (
                    <tr key={t.moneda} className={fila}>
                      <td className={cn(td, 'font-semibold')}>{t.moneda}</td><td className={cn(num, 'py-1')}>{t.facturas}</td>
                      <td className={cn(num, 'py-1')}>{dinero(t.total)}</td><td className={cn(num, 'py-1')}>{dinero(t.pagos)}</td>
                      {ANTIGUEDAD.map((x, i) => {
                        const v = t.antiguedad[x.key]
                        return <td key={x.key} className={cn(num, 'py-1', !v ? 'text-slate-300' : i === 0 ? 'text-emerald-700' : i < 3 ? 'text-amber-700 font-semibold' : 'text-red-700 font-semibold')}>{v ? dinero(v) : '—'}</td>
                      })}
                      <td className={cn(num, 'py-1 font-bold text-slate-900')}>{dinero(t.saldo)}<Mon m={t.moneda} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!mostrado.facturas.length ? <p className="text-sm text-emerald-700 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" />Sin facturas {f.estado === 'pendientes' ? 'con saldo' : 'en el rango'}.</p> : (
            <div className={marco}>
              <table className="w-full min-w-[960px] text-xs">
                <thead className={thead}><tr>
                  <th className={th}>Factura</th><th className={th}>Prebill</th><th className={th}>Fecha</th><th className={th}>Vence</th><th className={cn(th, 'text-right')}>Días vencida</th>
                  <th className={cn(th, 'text-right')}>Total</th><th className={cn(th, 'text-right')}>Pagos</th><th className={cn(th, 'text-right')}>Saldo</th><th className={th}>Folio CFDI</th><th className={th}>Estado</th>
                </tr></thead>
                <tbody>
                  {grupos.map(g => [
                    <tr key={'m:' + g.total.moneda} className="bg-theme-from text-white font-bold text-[13px]">
                      <td colSpan={5} className="px-2 py-1">{g.total.moneda} <span className="text-[10px] font-normal opacity-70">{g.facturas.length} factura(s)</span></td>
                      <td className={num}>{dinero(g.total.total)}</td><td className={num}>{dinero(g.total.pagos)}</td><td className={num}>{dinero(g.total.saldo)}<Mon m={g.total.moneda} /></td><td colSpan={2} />
                    </tr>,
                    ...g.facturas.map(x => (
                      <tr key={x.zoho_invoice_id ?? x.numero} className={fila}>
                        <td className={cn(td, 'font-semibold text-slate-900 whitespace-nowrap')}>{x.numero}</td>
                        <td className={cn(td, 'whitespace-nowrap text-theme-text')}>{x.prebill_id ? `#${x.prebill_id}` : <span className="text-slate-300">—</span>}</td>
                        <td className={cn(td, 'tabular-nums whitespace-nowrap')}>{formatFecha(x.fecha)}</td>
                        <td className={cn(td, 'tabular-nums whitespace-nowrap')}>{formatFecha(x.vence)}</td>
                        <td className={cn(num, 'py-1', x.dias_vencidos > 90 ? 'text-red-700 font-semibold' : x.dias_vencidos > 0 ? 'text-amber-700' : 'text-slate-300')}>{x.dias_vencidos > 0 ? x.dias_vencidos : '—'}</td>
                        <td className={cn(num, 'py-1')}>{dinero(x.total)}</td>
                        <td className={cn(num, 'py-1')}>{dinero(x.pagos)}</td>
                        <td className={cn(num, 'py-1 font-semibold text-slate-900')}>{dinero(x.saldo)}<Mon m={x.moneda} /></td>
                        <td className={cn(td, 'whitespace-nowrap')} title={x.uuid_cfdi}>{x.folio_cfdi || <span className="text-slate-300">—</span>}</td>
                        <td className={td}><Status s={x.status} /></td>
                      </tr>
                    )),
                  ])}
                </tbody>
              </table>
            </div>
          )}
          {mostrado.avisos?.map(a => <p key={a} className="text-[11px] text-amber-800">• {a}</p>)}
        </div>
      )}
    </div>
  )
}

// ── Prebills facturadas y su CFDI ──
export function FacturasCfdiTab({ org, onLedes }: { org: string; onLedes: (prebillId: number) => void }) {
  const [data, setData] = useState<FacturasCfdi | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [texto, setTexto] = useState('')
  const load = async (forzar = false) => {
    setLoading(true); setError('')
    try { setData(await getFacturasCfdi(org, forzar)) } catch (e) { setError(errMsg(e, 'No se pudieron cargar las facturas.')) } finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [org]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => {
    const words = texto.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return (data?.facturas ?? []).filter(x => words.every(w => `${x.cliente_nombre} ${x.factura.numero} ${x.prebill_id} ${x.cfdi?.uuid ?? ''}`.toLowerCase().includes(w)))
  }, [data, texto])
  const conProblema = (data?.facturas ?? []).filter(x => x.problemas?.length).length
  return (
    <div className="space-y-2">
      <EncabezadoImpresion titulo="Facturas y CFDI" lineas={[
        data && `CFDI desde ${PROVEEDOR_LABEL[data.proveedor] ?? data.proveedor}${data.solo_pagadas ? ' · solo cuentan las facturas pagadas' : ''} · ${rows.length} de ${data.facturas.length} factura(s)`,
        texto.trim() && `Búsqueda: "${texto.trim()}"`,
      ]} />
      <div className={cn(barra, 'flex flex-wrap items-center justify-between gap-2 print:hidden')}>
        <p className="text-[11px] text-slate-500">
          {data ? <>CFDI desde <span className="font-semibold text-slate-700">{PROVEEDOR_LABEL[data.proveedor] ?? data.proveedor}</span>{data.solo_pagadas ? ' · solo cuentan las facturas pagadas' : ''}
            {' · '}{rows.length} de {data.facturas.length} factura(s){conProblema ? ` · ${conProblema} con algo que revisar` : ''}</> : ' '}
        </p>
        <div className="flex gap-2 items-center">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input className={cn(inputCls, 'h-8 pl-8')} placeholder="Buscar cliente, factura o UUID" value={texto} onChange={e => setTexto(e.target.value)} aria-label="Buscar factura" />
          </div>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 border-slate-200" disabled={loading} onClick={() => void load(true)}><RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />Volver a leer CFDI</Button>
          <BotonCsv nombre={`Facturas y CFDI ${new Date().toISOString().slice(0, 10)}`} csv={() => facturasCfdiCsv(rows)} disabled={!rows.length} />
          <BotonPdf titulo={`Facturas y CFDI ${new Date().toISOString().slice(0, 10)}`} disabled={!rows.length} />
        </div>
      </div>
      {error && <Aviso>{error}</Aviso>}
      {loading && !data && <p role="status" className="text-sm text-slate-600 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-theme-text" />Cargando…</p>}
      {data && (!rows.length ? <p className="text-sm text-slate-500">{data.facturas.length ? 'Ninguna factura coincide.' : 'Todavía no hay Prebills facturadas.'}</p> : (
        <div className={marco}>
          <table className="w-full min-w-[1000px] table-fixed text-xs">
            <colgroup><col className="w-[70px]" /><col /><col className="w-[120px]" /><col className="w-[96px]" /><col className="w-[84px]" /><col className="w-[140px]" /><col className="w-[170px]" /><col className="w-[25%]" /><col className="w-[76px] print:w-0" /></colgroup>
            <thead className={thead}><tr>
              <th className={th}>Prebill</th><th className={th}>Cliente</th><th className={th}>Factura</th><th className={th}>Estado</th><th className={th}>Fecha</th>
              <th className={cn(th, 'text-right')}>Total</th><th className={th}>CFDI</th><th className={th}>Qué revisar</th><th className={cn(th, 'print:hidden')}></th>
            </tr></thead>
            <tbody>
              {rows.map(x => {
                const revisar = porRevisar(x)
                const grave = x.problemas?.some(p => p.severidad === 'error')
                return (
                  <tr key={x.prebill_id} className={fila}>
                    <td className={cn(td, 'font-semibold text-theme-text')}>#{x.prebill_id}</td>
                    <td className={cn(td, 'truncate')} title={x.cliente_nombre}>{x.cliente_nombre}</td>
                    <td className={cn(td, 'font-semibold text-slate-900 truncate')}>{x.factura.numero}</td>
                    <td className={td}><Status s={x.factura.status} /></td>
                    <td className={cn(td, 'tabular-nums whitespace-nowrap')}>{x.factura.fecha ? formatFecha(x.factura.fecha) : ''}</td>
                    <td className={cn(num, 'py-1')}>{dinero(x.factura.total)}<Mon m={x.factura.moneda} /></td>
                    <td className={cn(td, 'truncate')} title={x.cfdi?.uuid ?? (x.aplica === false ? x.motivo ?? '' : '')}>
                      {x.cfdi ? <><span className="font-semibold">{[x.cfdi.serie, x.cfdi.folio].filter(Boolean).join('-') || 'Registrado'}</span> <span className="text-[10px] text-slate-500">{x.cfdi.estado}</span></>
                        : x.aplica === false ? <span className="text-slate-500">Aún no aplica</span> : <span className="text-amber-700 font-semibold">Sin CFDI</span>}
                    </td>
                    <td className={cn(td, 'truncate text-[11px]', grave ? 'text-red-700' : revisar.length ? 'text-amber-800' : 'text-slate-300')} title={revisar.join('\n')}>{revisar.join(' · ') || '—'}</td>
                    <td className="px-2 py-0.5 print:hidden"><Button variant="outline" size="sm" className="h-6 px-2 text-[11px] gap-1 border-slate-200" onClick={() => onLedes(x.prebill_id)}><FileCode2 className="w-3 h-3" />LEDES</Button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}
      <p className="text-[11px] text-slate-500 print:hidden">El CFDI se registra en Aptus o en Zoho Creator según la configuración del despacho; aquí solo se consulta. Pasa el cursor sobre el CFDI para ver el UUID.</p>
    </div>
  )
}

// ── LEDES 1998B ──
const COLS: [string, string][] = [['LINE_ITEM_NUMBER', '#'], ['EXP/FEE/INV_ADJ_TYPE', 'Tipo'], ['LINE_ITEM_DATE', 'Fecha'], ['TIMEKEEPER_NAME', 'Abogado'], ['LINE_ITEM_TASK_CODE', 'Tarea'],
  ['LINE_ITEM_EXPENSE_CODE', 'Gasto'], ['LINE_ITEM_DESCRIPTION', 'Descripción'], ['LINE_ITEM_NUMBER_OF_UNITS', 'Unidades'], ['LINE_ITEM_UNIT_COST', 'Costo'], ['LINE_ITEM_ADJUSTMENT_AMOUNT', 'Ajuste'], ['LINE_ITEM_TOTAL', 'Total']]
const RIGHT = new Set(['LINE_ITEM_NUMBER_OF_UNITS', 'LINE_ITEM_UNIT_COST', 'LINE_ITEM_ADJUSTMENT_AMOUNT', 'LINE_ITEM_TOTAL'])
const ledesFecha = (s: string) => /^\d{8}$/.test(s) ? `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}` : s

export function LedesTab({ org, prebillInicial }: { org: string; prebillInicial: string }) {
  const [prebill, setPrebill] = useState(prebillInicial)
  const [o, setO] = useState<OpcionesLedes>({ client_id: '', client_matter_id: '', law_firm_id: '' })
  const [ledes, setLedes] = useState<Ledes | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const invalid = validateLedes(prebill, o)
  const generar = async (p = prebill) => {
    if (validateLedes(p, o)) return
    setLoading(true); setError('')
    try { setLedes(await getLedes(org, p, o)) } catch (e) { setLedes(null); setError(errMsg(e, 'No se pudo armar el LEDES.')) } finally { setLoading(false) }
  }
  useEffect(() => { setPrebill(prebillInicial); if (prebillInicial) void generar(prebillInicial) }, [prebillInicial]) // eslint-disable-line react-hooks/exhaustive-deps
  const factura = ledes?.filas[0]?.INVOICE_NUMBER
  return (
    <div className="space-y-2">
      <form className={cn(barra, 'flex flex-wrap items-end gap-2 print:hidden')} onSubmit={e => { e.preventDefault(); void generar() }}>
        <label className="flex flex-col gap-0.5"><span className={miniLabel}>Prebill</span>
          <Input inputMode="numeric" className={cn(inputCls, 'h-8 w-24')} placeholder="Ej. 3" value={prebill} onChange={e => setPrebill(e.target.value.replace(/\D/g, ''))} /></label>
        <label className="flex flex-col gap-0.5"><span className={miniLabel}>ID del cliente (opcional)</span>
          <Input className={cn(inputCls, 'h-8 w-52')} placeholder="Por omisión: ID de Books" value={o.client_id} onChange={e => setO(x => ({ ...x, client_id: e.target.value }))} /></label>
        <label className="flex flex-col gap-0.5"><span className={miniLabel}>Asunto del cliente (opcional)</span>
          <Input className={cn(inputCls, 'h-8 w-52')} placeholder="CLIENT_MATTER_ID" value={o.client_matter_id} onChange={e => setO(x => ({ ...x, client_matter_id: e.target.value }))} /></label>
        <label className="flex flex-col gap-0.5"><span className={miniLabel}>ID del despacho (opcional)</span>
          <Input className={cn(inputCls, 'h-8 w-52')} placeholder="Por omisión: RFC o nombre" value={o.law_firm_id} onChange={e => setO(x => ({ ...x, law_firm_id: e.target.value }))} /></label>
        <Button type="submit" className="h-8" disabled={!!invalid || loading}>{loading ? 'Armando…' : 'Generar'}</Button>
        {ledes && (
          <div className="flex gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 border-slate-200" onClick={() => descargarTexto(`LEDES ${archivo(factura || 'Prebill ' + ledes.prebill_id)}.txt`, ledes.texto, 'text/plain;charset=utf-8')}><Download className="w-3.5 h-3.5" />LEDES .txt</Button>
            <BotonCsv nombre={`LEDES ${archivo(factura || 'Prebill ' + ledes.prebill_id)}`} csv={() => ledesCsv(ledes)} />
            <BotonPdf titulo={`LEDES ${archivo(factura || 'Prebill ' + ledes.prebill_id)}`} />
          </div>
        )}
      </form>
      {prebill && invalid && <Aviso>{invalid}</Aviso>}
      {error && <Aviso>{error}</Aviso>}
      {ledes && (
        <div className={cn('space-y-2 transition-opacity', loading && 'opacity-50')}>
          <EncabezadoImpresion titulo="LEDES 1998B" lineas={[[o.client_id && `CLIENT_ID ${o.client_id}`, o.client_matter_id && `CLIENT_MATTER_ID ${o.client_matter_id}`, o.law_firm_id && `LAW_FIRM_ID ${o.law_firm_id}`].filter(Boolean).join(' · ')]} />
          <div className="flex flex-wrap items-baseline gap-x-4 border border-slate-200 rounded-lg bg-white px-3 py-1.5 text-[11px] text-slate-500">
            <b className="text-sm text-slate-900">Prebill #{ledes.prebill_id}{factura ? ` · ${factura}` : ''}</b>
            <span>{ledes.lineas} línea(s)</span>
            <span>INVOICE_TOTAL <b className="text-slate-900 tabular-nums">{dinero(ledes.invoice_total)}</b> (sin impuestos)</span>
          </div>
          {ledes.avisos?.map(a => <Aviso key={a} tone="warn">{a}</Aviso>)}
          <div className={marco}>
            <table className="w-full min-w-[1000px] text-xs">
              <thead className={thead}><tr>{COLS.map(([k, l]) => <th key={k} className={cn(th, RIGHT.has(k) && 'text-right')}>{l}</th>)}</tr></thead>
              <tbody>
                {ledes.filas.map((r, i) => (
                  <tr key={i} className={fila}>
                    {COLS.map(([k]) => <td key={k} className={cn(td, RIGHT.has(k) && num, k === 'LINE_ITEM_DESCRIPTION' ? 'max-w-[360px] truncate' : 'whitespace-nowrap')} title={k === 'LINE_ITEM_DESCRIPTION' ? r[k] : undefined}>
                      {k === 'LINE_ITEM_DATE' ? ledesFecha(r[k] ?? '') : (r[k] || <span className="text-slate-300">—</span>)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="text-[11px] text-slate-500">LEDES 1998B: una línea por tiempo, honorario fijo y gasto; el descuento de la Prebill se reparte en el ajuste de cada línea de honorarios.</p>
    </div>
  )
}
