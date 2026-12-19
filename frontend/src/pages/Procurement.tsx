import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { api, type Page } from '../api'
import { useAuth } from '../auth'

interface SupplierOrder {
  id: string
  order_number: string
  supplier_name: string
  deal_number?: string
  procurement_model: string
  status: string
  currency: string
  total_amount: string
  supplier_pi_reference?: string
  shipping_port?: string
  destination_port?: string
}

interface SupplierOption { id: string; name_ar: string }
interface DealOption { id: string; deal_number: string }

export default function ProcurementPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const qc = useQueryClient()
  const [searchParams] = useSearchParams()
  const [selectedOrder, setSelectedOrder] = useState<SupplierOrder | null>(null)
  const [showForm, setShowForm] = useState(searchParams.get('new') === '1')
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    supplier: '',
    deal: searchParams.get('deal') || '',
    procurement_model: 'DEAL_BACK_TO_BACK',
    currency: 'USD',
    total_amount: '',
    supplier_pi_reference: '',
    estimated_dispatch_date: '',
    shipping_port: '',
    destination_port: '',
    notes: '',
  })
  const [supplierForm, setSupplierForm] = useState({ code: '', name_ar: '', name_en: '' })

  const { data: suppliers } = useQuery({
    queryKey: ['supplier-options'],
    queryFn: () => api<Page<SupplierOption>>('/suppliers/?page_size=100'),
    enabled: showForm,
  })
  const { data: deals } = useQuery({
    queryKey: ['deal-options'],
    queryFn: () => api<Page<DealOption>>('/deals/?page_size=100'),
    enabled: showForm,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      api('/supplier-orders/', {
        method: 'POST',
        json: {
          supplier: form.supplier,
          deal: form.deal || null,
          procurement_model: form.procurement_model,
          currency: form.currency || 'USD',
          total_amount: form.total_amount || '0',
          supplier_pi_reference: form.supplier_pi_reference,
          estimated_dispatch_date: form.estimated_dispatch_date || null,
          shipping_port: form.shipping_port,
          destination_port: form.destination_port,
          notes: form.notes,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['supplier-orders'] })
      setShowForm(false)
      setFormError('')
    },
    onError: (e: any) => setFormError(e.message || t('common.error')),
  })

  const createSupplierMutation = useMutation({
    mutationFn: () => api<SupplierOption>('/suppliers/', { method: 'POST', json: supplierForm }),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ['supplier-options'] })
      setForm((f) => ({ ...f, supplier: s.id }))
      setSupplierForm({ code: '', name_ar: '', name_en: '' })
      setFormError('')
    },
    onError: (e: any) => setFormError(e.message || t('common.error')),
  })

  useEffect(() => {
    if (searchParams.get('new') === '1') setShowForm(true)
  }, [searchParams])

  function submitCreate(e: FormEvent) {
    e.preventDefault()
    if (!form.supplier) { setFormError('اختر المورد أو أنشئ موردًا جديدًا أولًا'); return }
    createMutation.mutate()
  }

  const { data, isLoading } = useQuery({
    queryKey: ['supplier-orders'],
    queryFn: () => api<Page<SupplierOrder>>('/supplier-orders/'),
  })

  return (
    <>
      <div className="page-header">
        <div className="page-header-title">
          <span className="page-header-icon">🏭</span>
          <div>
            <h1>{t('procurement.title')}</h1>
            <p>إدارة طلبات الشراء من الموردين والمصانع المعتمدة ومتابعة التوريد</p>
          </div>
        </div>
        {can('procurement.order.create') && (
          <div className="page-header-actions">
            <button className="btn" onClick={() => setShowForm((v) => !v)}>+ طلب شراء جديد</button>
          </div>
        )}
      </div>

      {showForm && can('procurement.order.create') && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h3 style={{ marginTop: 0 }}>إنشاء طلب شراء من مورد</h3>
          {formError && <div className="error" role="alert">{formError}</div>}
          <form onSubmit={submitCreate}>
            <div className="form-grid">
              <div className="field"><label>المورد *</label>
                <select value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} required>
                  <option value="">اختر المورد…</option>
                  {suppliers?.results.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
                </select></div>
              <div className="field"><label>صفقة مرتبطة</label>
                <select value={form.deal} onChange={(e) => setForm({ ...form, deal: e.target.value })}>
                  <option value="">— بدون —</option>
                  {deals?.results.map((d) => <option key={d.id} value={d.id}>{d.deal_number}</option>)}
                </select></div>
              <div className="field"><label>نموذج الشراء</label>
                <select value={form.procurement_model} onChange={(e) => setForm({ ...form, procurement_model: e.target.value })}>
                  <option value="DEAL_BACK_TO_BACK">توريد مخصص لصفقة عميل</option>
                  <option value="DIRECT_STOCK">شراء مخزون مملوك</option>
                  <option value="AGENCY_COORDINATION">تنسيق وكالة</option>
                </select></div>
              <div className="field"><label>الإجمالي</label>
                <input type="number" min="0" step="0.01" value={form.total_amount} onChange={(e) => setForm({ ...form, total_amount: e.target.value })} /></div>
              <div className="field"><label>العملة</label>
                <input maxLength={3} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} /></div>
              <div className="field"><label>رقم PI من المصنع</label>
                <input value={form.supplier_pi_reference} onChange={(e) => setForm({ ...form, supplier_pi_reference: e.target.value })} /></div>
              <div className="field"><label>تاريخ الشحن المتوقع</label>
                <input type="date" value={form.estimated_dispatch_date} onChange={(e) => setForm({ ...form, estimated_dispatch_date: e.target.value })} /></div>
              <div className="field"><label>ميناء الشحن</label>
                <input value={form.shipping_port} onChange={(e) => setForm({ ...form, shipping_port: e.target.value })} /></div>
              <div className="field"><label>ميناء الوصول</label>
                <input value={form.destination_port} onChange={(e) => setForm({ ...form, destination_port: e.target.value })} /></div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button className="btn" type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? t('common.loading') : t('common.save')}</button>
              <button className="btn secondary" type="button" onClick={() => setShowForm(false)}>{t('common.cancel')}</button>
            </div>
          </form>
          {can('procurement.supplier.create') && (
            <div style={{ borderTop: '1px solid var(--border)', marginTop: '1rem', paddingTop: '1rem' }}>
              <h4 style={{ marginTop: 0 }}>مورد غير موجود؟ أنشئه هنا</h4>
              <div className="form-grid">
                <div className="field"><label>رمز المورد *</label>
                  <input value={supplierForm.code} onChange={(e) => setSupplierForm({ ...supplierForm, code: e.target.value })} /></div>
                <div className="field"><label>الاسم بالعربية *</label>
                  <input value={supplierForm.name_ar} onChange={(e) => setSupplierForm({ ...supplierForm, name_ar: e.target.value })} /></div>
                <div className="field"><label>الاسم بالإنجليزية *</label>
                  <input value={supplierForm.name_en} onChange={(e) => setSupplierForm({ ...supplierForm, name_en: e.target.value })} /></div>
              </div>
              <button className="btn secondary" type="button" disabled={createSupplierMutation.isPending}
                onClick={() => {
                  if (!supplierForm.code || !supplierForm.name_ar || !supplierForm.name_en) { setFormError('أكمل رمز المورد واسميه'); return }
                  createSupplierMutation.mutate()
                }}>إنشاء المورد</button>
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        t('common.loading')
      ) : (
        <div className={`split-layout ${selectedOrder ? 'active' : ''}`}>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>{t('procurement.orderNumber')}</th>
                  <th>{t('procurement.supplier')}</th>
                  <th>{t('procurement.model')}</th>
                  <th>{t('procurement.piRef')}</th>
                  <th>{t('procurement.total')}</th>
                  <th>{t('procurement.status')}</th>
                </tr>
              </thead>
              <tbody>
                {data?.results.map((po) => (
                  <tr
                    key={po.id}
                    onClick={() => setSelectedOrder(po)}
                    style={{ cursor: 'pointer', background: selectedOrder?.id === po.id ? 'var(--bg-muted, #f0f4f8)' : undefined }}
                  >
                    <td><strong>{po.order_number}</strong></td>
                    <td>{po.supplier_name}</td>
                    <td><span className="badge">{t(`procurement.models.${po.procurement_model}`)}</span></td>
                    <td><code>{po.supplier_pi_reference || '-'}</code></td>
                    <td><strong>{po.total_amount} {po.currency}</strong></td>
                    <td>
                      <span className={`badge ${po.status === 'RECEIVED' || po.status === 'CONFIRMED_BY_SUPPLIER' ? 'ok' : 'off'}`}>
                        {t(`procurement.statuses.${po.status}`)}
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

          {selectedOrder && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3>{selectedOrder.order_number} — {selectedOrder.supplier_name}</h3>
                <button className="btn" onClick={() => setSelectedOrder(null)}>{t('common.cancel')}</button>
              </div>

              <div style={{ fontSize: '0.9rem', marginBlock: '0.8rem', lineHeight: '1.7' }}>
                <div><strong>{t('procurement.piRef')}:</strong> <code>{selectedOrder.supplier_pi_reference || t('procurement.noPiYet')}</code></div>
                {selectedOrder.deal_number && <div><strong>{t('procurement.linkedDeal')}:</strong> {selectedOrder.deal_number}</div>}
                <div><strong>{t('procurement.shippingPort')}:</strong> {selectedOrder.shipping_port || '-'}</div>
                <div><strong>{t('procurement.destinationPort')}:</strong> {selectedOrder.destination_port || '-'}</div>
                <div><strong>{t('procurement.status')}:</strong> {t(`procurement.statuses.${selectedOrder.status}`)}</div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}
