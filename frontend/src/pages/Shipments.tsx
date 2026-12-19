import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { api, type Page } from '../api'
import { useAuth } from '../auth'

interface ShipmentEvent {
  id: string
  location_name: string
  event_description: string
  created_at: string
}

interface Shipment {
  id: string
  shipment_number: string
  carrier_name: string
  tracking_number: string
  shipping_method: string
  status: string
  origin_port: string
  destination_port: string
  estimated_arrival?: string
  events: ShipmentEvent[]
}

interface OrderOption { id: string; order_number: string }

export default function ShipmentsPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const qc = useQueryClient()
  const [searchParams] = useSearchParams()
  const [selectedShipment, setSelectedShipment] = useState<Shipment | null>(null)
  const [showForm, setShowForm] = useState(searchParams.get('new') === '1')
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    carrier_name: '',
    tracking_number: '',
    shipping_method: 'SEA_FREIGHT',
    origin_port: '',
    destination_port: '',
    estimated_arrival: '',
    sales_order: searchParams.get('salesOrder') || '',
    supplier_order: searchParams.get('supplierOrder') || '',
    notes: '',
  })

  const { data: salesOrders } = useQuery({
    queryKey: ['sales-order-options'],
    queryFn: () => api<Page<OrderOption>>('/sales-orders/?page_size=100'),
    enabled: showForm,
  })
  const { data: supplierOrders } = useQuery({
    queryKey: ['supplier-order-options'],
    queryFn: () => api<Page<OrderOption>>('/supplier-orders/?page_size=100'),
    enabled: showForm,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      api('/shipments/', {
        method: 'POST',
        json: {
          carrier_name: form.carrier_name,
          tracking_number: form.tracking_number,
          shipping_method: form.shipping_method,
          origin_port: form.origin_port || undefined,
          destination_port: form.destination_port || undefined,
          estimated_arrival: form.estimated_arrival || null,
          sales_order: form.sales_order || null,
          supplier_order: form.supplier_order || null,
          notes: form.notes,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['shipments'] })
      setShowForm(false)
      setFormError('')
    },
    onError: (e: any) => setFormError(e.message || t('common.error')),
  })

  useEffect(() => {
    if (searchParams.get('new') === '1') setShowForm(true)
  }, [searchParams])

  function submitCreate(e: FormEvent) {
    e.preventDefault()
    if (!form.carrier_name.trim()) { setFormError('أدخل اسم شركة الشحن'); return }
    createMutation.mutate()
  }

  const { data, isLoading } = useQuery({
    queryKey: ['shipments'],
    queryFn: () => api<Page<Shipment>>('/shipments/'),
  })

  return (
    <>
      <div className="page-header">
        <div className="page-header-title">
          <span className="page-header-icon">🚢</span>
          <div>
            <h1>{t('shipments.title')}</h1>
            <p>متابعة الشحنات الدولية والتخليص الجمركي ومسار الشحن حتى الوصول</p>
          </div>
        </div>
        {can('shipments.shipment.create') && (
          <div className="page-header-actions">
            <button className="btn" onClick={() => setShowForm((v) => !v)}>+ شحنة جديدة</button>
          </div>
        )}
      </div>

      {showForm && can('shipments.shipment.create') && (
        <form className="card" onSubmit={submitCreate} style={{ marginBottom: '1rem' }}>
          <h3 style={{ marginTop: 0 }}>إنشاء شحنة</h3>
          {formError && <div className="error" role="alert">{formError}</div>}
          <div className="form-grid">
            <div className="field"><label>شركة الشحن *</label>
              <input value={form.carrier_name} onChange={(e) => setForm({ ...form, carrier_name: e.target.value })} required /></div>
            <div className="field"><label>رقم التتبع</label>
              <input value={form.tracking_number} onChange={(e) => setForm({ ...form, tracking_number: e.target.value })} /></div>
            <div className="field"><label>طريقة الشحن</label>
              <select value={form.shipping_method} onChange={(e) => setForm({ ...form, shipping_method: e.target.value })}>
                <option value="SEA_FREIGHT">شحن بحري</option>
                <option value="AIR_FREIGHT">شحن جوي</option>
                <option value="LAND_TRANSIT">نقل بري</option>
              </select></div>
            <div className="field"><label>ميناء الانطلاق</label>
              <input value={form.origin_port} onChange={(e) => setForm({ ...form, origin_port: e.target.value })} placeholder="Shenzhen Port, China" /></div>
            <div className="field"><label>ميناء الوصول</label>
              <input value={form.destination_port} onChange={(e) => setForm({ ...form, destination_port: e.target.value })} placeholder="Aden Port, Yemen" /></div>
            <div className="field"><label>الوصول المتوقع</label>
              <input type="date" value={form.estimated_arrival} onChange={(e) => setForm({ ...form, estimated_arrival: e.target.value })} /></div>
            <div className="field"><label>أمر بيع مرتبط</label>
              <select value={form.sales_order} onChange={(e) => setForm({ ...form, sales_order: e.target.value })}>
                <option value="">— بدون —</option>
                {salesOrders?.results.map((o) => <option key={o.id} value={o.id}>{o.order_number}</option>)}
              </select></div>
            <div className="field"><label>طلب مورد مرتبط</label>
              <select value={form.supplier_order} onChange={(e) => setForm({ ...form, supplier_order: e.target.value })}>
                <option value="">— بدون —</option>
                {supplierOrders?.results.map((o) => <option key={o.id} value={o.id}>{o.order_number}</option>)}
              </select></div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn" type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? t('common.loading') : t('common.save')}</button>
            <button className="btn secondary" type="button" onClick={() => setShowForm(false)}>{t('common.cancel')}</button>
          </div>
        </form>
      )}

      {isLoading ? (
        t('common.loading')
      ) : (
        <div className={`split-layout ${selectedShipment ? 'active' : ''}`}>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>{t('shipments.number')}</th>
                  <th>{t('shipments.carrier')}</th>
                  <th>{t('shipments.tracking')}</th>
                  <th>{t('shipments.origin')}</th>
                  <th>{t('shipments.destination')}</th>
                  <th>{t('shipments.status')}</th>
                </tr>
              </thead>
              <tbody>
                {data?.results.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => setSelectedShipment(s)}
                    style={{ cursor: 'pointer', background: selectedShipment?.id === s.id ? 'var(--bg-muted, #f0f4f8)' : undefined }}
                  >
                    <td><strong>{s.shipment_number}</strong></td>
                    <td>{s.carrier_name}</td>
                    <td><code>{s.tracking_number || '—'}</code></td>
                    <td>{s.origin_port}</td>
                    <td>{s.destination_port}</td>
                    <td>
                      <span className={`badge ${s.status === 'RECEIVED_LOCALLY' || s.status === 'DELIVERED_TO_CUSTOMER' ? 'ok' : 'warn'}`}>
                        {t(`shipments.statuses.${s.status}`)}
                      </span>
                    </td>
                  </tr>
                ))}
                {data?.results.length === 0 && (
                  <tr><td colSpan={6}>{t('common.empty')}</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {selectedShipment && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3>{selectedShipment.shipment_number} — {selectedShipment.carrier_name}</h3>
                <button className="btn" onClick={() => setSelectedShipment(null)}>{t('common.cancel')}</button>
              </div>

              <div style={{ fontSize: '0.9rem', marginBlock: '0.8rem', lineHeight: '1.7' }}>
                <div><strong>{t('shipments.tracking')}:</strong> <code>{selectedShipment.tracking_number || '—'}</code></div>
                <div><strong>{t('shipments.origin')}:</strong> {selectedShipment.origin_port}</div>
                <div><strong>{t('shipments.destination')}:</strong> {selectedShipment.destination_port}</div>
                <div><strong>{t('shipments.status')}:</strong> {t(`shipments.statuses.${selectedShipment.status}`)}</div>
              </div>

              <h4>{t('shipments.eventsTimeline')}</h4>
              <ul style={{ paddingInlineStart: '1.2rem', lineHeight: '1.6' }}>
                {selectedShipment.events?.map((ev) => (
                  <li key={ev.id}>
                    <strong>{ev.location_name}</strong>: {ev.event_description}
                  </li>
                ))}
                {(!selectedShipment.events || selectedShipment.events.length === 0) && (
                  <li>{t('common.empty')}</li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </>
  )
}
