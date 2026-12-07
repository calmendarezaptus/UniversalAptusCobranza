import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const toModule = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } }).outputText).toString('base64')
const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const api = read('../src/lib/api.ts').replace(/import\.meta\.env\.DEV/g, 'true').replace(/import\.meta\.env\.\w+/g, 'undefined')
const lib = await import(toModule(read('../src/lib/cobranza.ts').replace("from './api'", `from '${toModule(api)}'`)))

test('estado de cuenta: cliente obligatorio, fechas en orden, query mínima', () => {
  const f = { cliente_id: '446794000018976759', estado: 'pendientes', desde: '', hasta: '' }
  assert.equal(lib.validateEstadoCuenta({ ...f, cliente_id: '' }), 'Elige el cliente.')
  assert.equal(lib.validateEstadoCuenta({ ...f, desde: '2026-02-01', hasta: '2026-01-01' }), 'La fecha inicial es posterior a la final.')
  assert.equal(lib.validateEstadoCuenta(f), null)
  assert.equal(lib.queryEstadoCuenta(f), 'cliente_id=446794000018976759')
  assert.equal(lib.queryEstadoCuenta({ ...f, estado: 'todas', hasta: '2026-11-14' }), 'cliente_id=446794000018976759&estado=todas&hasta=2026-11-14')
})

test('LEDES: prebill numérica e ids acotados', () => {
  const o = { client_id: '', client_matter_id: '', law_firm_id: '' }
  assert.equal(lib.validateLedes('', o), 'Escribe el número de Prebill.')
  assert.equal(lib.validateLedes('3', o), null)
  assert.match(lib.validateLedes('3', { ...o, client_matter_id: 'a'.repeat(41) }), /Asunto del cliente/)
  assert.match(lib.validateLedes('3', { ...o, law_firm_id: '<x>' }), /ID del despacho/)
  assert.equal(lib.queryLedes({ ...o, client_matter_id: ' P-5 ' }), '?client_matter_id=P-5')
  assert.equal(lib.queryLedes(o), '')
})

test('clientes: solo activos, con su moneda', () => {
  assert.deepEqual(lib.clienteOptions([{ id: '1', zoho_id: '1', nombre: 'A', status: 'active', moneda: 'MXN' }, { id: '2', nombre: 'B', status: 'inactive' }]),
    [{ ID: '1', display: 'A', secondary: 'MXN' }])
})

test('CSV del estado de cuenta y nombre de archivo seguro', () => {
  const ec = { cliente: { nombre: '00001 Avolar' }, fecha_corte: '2026-11-14', facturas: [{ numero: 'INV-1', fecha: '2024-05-08', vence: '2024-05-08', status: 'overdue', moneda: 'MXN', total: 174, pagos: 0, saldo: 174, dias_vencidos: 920, referencia: '=cmd' }] }
  const csv = lib.estadoCuentaCsv(ec)
  assert.ok(csv.startsWith('﻿Cliente,Factura'))
  assert.ok(csv.includes('Vencida'))
  assert.ok(csv.includes("'=cmd"))
  assert.equal(lib.archivo('A/B: "C" <D>'), 'A-B- -C- -D-')
})

test('lecturas: error con el mensaje de la API; forma inesperada falla; ruta correcta', async () => {
  const original = globalThis.fetch
  try {
    let url
    globalThis.fetch = async u => { url = u; return new Response(JSON.stringify({ tipo: 'estado_cuenta', facturas: [], totales_por_moneda: [], cliente: { zoho_id: '9', nombre: 'X' } }), { status: 200 }) }
    await lib.getEstadoCuenta('636939444', { cliente_id: '9', estado: 'pendientes', desde: '', hasta: '' })
    assert.equal(url, '/api/636939444/estado-cuenta?cliente_id=9')
    globalThis.fetch = async u => { url = u; return new Response(JSON.stringify({ formato: 'LEDES1998B', filas: [], texto: '' }), { status: 200 }) }
    await lib.getLedes('1', ' 3 ', { client_id: '', client_matter_id: '', law_firm_id: '' })
    assert.equal(url, '/api/1/ledes/3')
    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'La Prebill no existe.' }), { status: 404 })
    await assert.rejects(lib.getLedes('1', '99', { client_id: '', client_matter_id: '', law_firm_id: '' }), /no existe/)
    globalThis.fetch = async () => new Response(JSON.stringify({ facturas: 'x' }), { status: 200 })
    await assert.rejects(lib.getFacturasCfdi('1'), /inesperada/)
    globalThis.fetch = async () => { throw new TypeError('x') }
    await assert.rejects(lib.getClientes('1'), /conexión/)
  } finally { globalThis.fetch = original }
})

test('facturas por moneda: orden de los totales, sin perder monedas que no vengan en ellos', () => {
  const f = (numero, moneda, saldo) => ({ numero, moneda, fecha: '', vence: '', status: 'sent', total: saldo, pagos: 0, saldo, dias_vencidos: 0 })
  const ag = { por_vencer: 0, d1_30: 0, d31_60: 0, d61_90: 0, mas_90: 0 }
  const ec = {
    facturas: [f('A', 'USD', 1), f('B', 'MXN', 2), f('C', 'USD', 3), f('D', 'EUR', 0.1), f('E', 'EUR', 0.2)],
    totales_por_moneda: [{ moneda: 'MXN', facturas: 1, total: 2, pagos: 0, saldo: 2, antiguedad: ag }, { moneda: 'USD', facturas: 2, total: 4, pagos: 0, saldo: 4, antiguedad: ag }],
  }
  const g = lib.facturasPorMoneda(ec)
  assert.deepEqual(g.map(x => [x.total.moneda, x.facturas.map(y => y.numero).join('')]), [['MXN', 'B'], ['USD', 'AC'], ['EUR', 'DE']])
  assert.equal(g[2].total.saldo, 0.3)
  assert.deepEqual(lib.facturasPorMoneda({ facturas: [], totales_por_moneda: ec.totales_por_moneda }), [])
  assert.equal(lib.dinero(-12.5), '$-12.50')
})

test('CSV de facturas y CFDI: estado, CFDI y qué revisar', () => {
  const rows = [
    { prebill_id: 14, cliente_nombre: 'Cliente de Prueba', factura: { numero: 'INV-000874', status: 'paid', total: 11600, moneda: 'MXN', fecha: '2026-12-01' }, cfdi: { serie: 'A', folio: '4', estado: 'vigente', uuid: 'U-1', total: 11600 } },
    { prebill_id: 15, cliente_nombre: 'Cliente de Prueba', factura: { numero: 'INV-000875', status: 'sent', total: 500, moneda: 'MXN' }, cfdi: null, aplica: false, motivo: 'Se timbra al pagar', problemas: [{ tipo: 'x', severidad: 'aviso', descripcion: 'Sin RFC', detalle: 'Books' }] },
  ]
  const lineas = lib.facturasCfdiCsv(rows).replace('﻿', '').split('\r\n')
  assert.equal(lineas[0], 'Prebill,Cliente,Factura,Estado,Fecha,Total,Moneda,CFDI,Estado CFDI,UUID,Total CFDI,Qué revisar')
  assert.equal(lineas[1], '14,Cliente de Prueba,INV-000874,Pagada,2026-12-01,11600,MXN,A-4,vigente,U-1,11600,')
  assert.equal(lineas[2], '15,Cliente de Prueba,INV-000875,Enviada,,500,MXN,Aún no aplica,,,,Se timbra al pagar · Sin RFC (Books)')
})

test('CSV del LEDES: todos los campos y negativos sin apóstrofo', () => {
  const csv = lib.ledesCsv({ filas: [{ INVOICE_NUMBER: 'INV-1', LINE_ITEM_ADJUSTMENT_AMOUNT: '-12.50', LINE_ITEM_DESCRIPTION: '=SUMA(A1)' }, { INVOICE_NUMBER: 'INV-1', LINE_ITEM_TOTAL: '100' }] })
  const lineas = csv.replace('﻿', '').split('\r\n')
  assert.equal(lineas[0], 'INVOICE_NUMBER,LINE_ITEM_ADJUSTMENT_AMOUNT,LINE_ITEM_DESCRIPTION,LINE_ITEM_TOTAL')
  assert.equal(lineas[1], "INV-1,-12.50,'=SUMA(A1),")
  assert.equal(lineas[2], 'INV-1,,,100')
})
