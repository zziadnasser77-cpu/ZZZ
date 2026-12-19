import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'

interface BankAccount {
  id: string
  account_type: string
  name_ar: string
  name_en: string
  bank_name?: string
  account_number?: string
  currency: string
  currency_code?: string
  opening_balance: string | number
  current_balance: string | number
  is_active: boolean
}

interface InvoiceLine {
  id?: string
  description: string
  quantity: number
  unit_price: string | number
  subtotal?: string | number
}

interface CustomerInvoice {
  id: string
  invoice_number: string
  customer: string
  customer_name?: string
  invoice_date: string
  currency: string
  currency_code?: string
  total_amount: string | number
  paid_amount: string | number
  remaining_amount: string | number
  status: string
  gl_entry_number?: string
  lines?: InvoiceLine[]
}

interface SupplierBill {
  id: string
  bill_number: string
  supplier: string
  supplier_name?: string
  bill_date: string
  currency: string
  currency_code?: string
  total_amount: string | number
  paid_amount: string | number
  remaining_amount: string | number
  status: string
  gl_entry_number?: string
  lines?: InvoiceLine[]
}

interface PaymentAllocation {
  id: string
  invoice_number?: string
  bill_number?: string
  allocated_amount: string | number
  allocated_at: string
}

interface Payment {
  id: string
  payment_number: string
  payment_type: string
  customer?: string
  customer_name?: string
  supplier?: string
  supplier_name?: string
  bank_account: string
  bank_account_name?: string
  payment_date: string
  amount: string | number
  currency: string
  currency_code?: string
  unallocated_amount: string | number
  allocated_amount: string | number
  status: string
  gl_entry_number?: string
  allocations?: PaymentAllocation[]
}

interface Option { id: string; label: string }

export default function PaymentsPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<'invoices' | 'bills' | 'payments' | 'banks'>('invoices')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Data
  const [invoices, setInvoices] = useState<CustomerInvoice[]>([])
  const [bills, setBills] = useState<SupplierBill[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([])

  // Allocate Modal
  const [selectedPaymentForAlloc, setSelectedPaymentForAlloc] = useState<Payment | null>(null)
  const [allocTargetInvoiceId, setAllocTargetInvoiceId] = useState('')
  const [allocTargetBillId, setAllocTargetBillId] = useState('')
  const [allocAmount, setAllocAmount] = useState('')

  // Create invoice / payment
  const [showInvoiceForm, setShowInvoiceForm] = useState(searchParams.get('newInvoice') === '1')
  const [showPaymentForm, setShowPaymentForm] = useState(searchParams.get('newPayment') === '1')
  const [formError, setFormError] = useState('')
  const [customers, setCustomers] = useState<Option[]>([])
  const [suppliers, setSuppliers] = useState<Option[]>([])
  const [currencies, setCurrencies] = useState<Option[]>([])
  const [invoiceForm, setInvoiceForm] = useState({
    customer: searchParams.get('customer') || '',
    deal: searchParams.get('deal') || '',
    sales_order: searchParams.get('salesOrder') || '',
    currency: '',
    due_date: '',
    notes: '',
    lines: [{ description: '', quantity: '1', unit_price: '' }],
  })
  const [paymentForm, setPaymentForm] = useState({
    payment_type: 'CUSTOMER_RECEIPT',
    customer: searchParams.get('customer') || '',
    supplier: '',
    bank_account: '',
    currency: '',
    amount: '',
    payment_method: 'CASH',
    payment_date: '',
    reference_number: '',
    notes: '',
  })

  const loadOptions = async () => {
    try {
      const [cust, sup, cur] = await Promise.all([
        api<{ results: any[] }>('/customers/?page_size=100'),
        api<{ results: any[] }>('/suppliers/?page_size=100'),
        api<{ results: any[] }>('/accounting/currencies/?page_size=100'),
      ])
      setCustomers((cust.results || []).map((c) => ({ id: c.id, label: c.legal_name_ar })))
      setSuppliers((sup.results || []).map((x) => ({ id: x.id, label: x.name_ar })))
      const curs = (cur.results || []).map((c) => ({ id: c.id, label: c.code }))
      setCurrencies(curs)
      const usd = curs.find((c) => c.label === 'USD') || curs[0]
      if (usd) {
        setInvoiceForm((f) => ({ ...f, currency: f.currency || usd.id }))
        setPaymentForm((f) => ({ ...f, currency: f.currency || usd.id }))
      }
    } catch (e: any) {
      setFormError(e.message || t('common.error'))
    }
  }

  useEffect(() => {
    if (showInvoiceForm || showPaymentForm) {
      loadOptions()
      if (bankAccounts.length === 0) loadBankAccounts()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showInvoiceForm, showPaymentForm])

  // Prefill invoice lines from the linked sales order (arriving from Deals)
  useEffect(() => {
    const soId = searchParams.get('salesOrder')
    if (!soId || searchParams.get('newInvoice') !== '1') return
    api<any>(`/sales-orders/${soId}/`)
      .then((so) => {
        if (so?.lines?.length) {
          setInvoiceForm((f) => ({
            ...f,
            customer: f.customer || so.customer || '',
            lines: so.lines.map((l: any) => ({
              description: l.model_name || l.description || '',
              quantity: String(l.quantity || 1),
              unit_price: String(l.unit_price || ''),
            })),
          }))
        }
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submitInvoice = async (e: FormEvent) => {
    e.preventDefault()
    const lines = invoiceForm.lines.filter((l) => l.description.trim() && Number(l.unit_price) > 0)
    if (!invoiceForm.customer || !invoiceForm.currency || lines.length === 0) {
      setFormError('اختر العميل والعملة وأدخل بندًا واحدًا على الأقل بوصف وسعر')
      return
    }
    try {
      await api('/payments/invoices/', {
        method: 'POST',
        json: {
          customer: invoiceForm.customer,
          deal: invoiceForm.deal || null,
          sales_order: invoiceForm.sales_order || null,
          currency: invoiceForm.currency,
          due_date: invoiceForm.due_date || null,
          notes: invoiceForm.notes,
          lines: lines.map((l) => ({ description: l.description, quantity: Number(l.quantity) || 1, unit_price: l.unit_price })),
        },
      })
      setShowInvoiceForm(false)
      setFormError('')
      setTab('invoices')
      loadInvoices()
    } catch (err: any) {
      setFormError(err.message || t('common.error'))
    }
  }

  const submitPayment = async (e: FormEvent) => {
    e.preventDefault()
    if (!paymentForm.bank_account || !paymentForm.currency || Number(paymentForm.amount) <= 0) {
      setFormError('اختر الحساب والعملة وأدخل مبلغًا صحيحًا')
      return
    }
    if (paymentForm.payment_type === 'CUSTOMER_RECEIPT' && !paymentForm.customer) {
      setFormError('اختر العميل لسند القبض')
      return
    }
    if (paymentForm.payment_type === 'SUPPLIER_DISBURSEMENT' && !paymentForm.supplier) {
      setFormError('اختر المورد لسند الصرف')
      return
    }
    try {
      await api('/payments/payments/', {
        method: 'POST',
        json: {
          payment_type: paymentForm.payment_type,
          customer: paymentForm.payment_type === 'CUSTOMER_RECEIPT' ? paymentForm.customer : null,
          supplier: paymentForm.payment_type === 'SUPPLIER_DISBURSEMENT' ? paymentForm.supplier : null,
          bank_account: paymentForm.bank_account,
          currency: paymentForm.currency,
          amount: paymentForm.amount,
          payment_method: paymentForm.payment_method,
          payment_date: paymentForm.payment_date || undefined,
          reference_number: paymentForm.reference_number,
          notes: paymentForm.notes,
        },
      })
      setShowPaymentForm(false)
      setFormError('')
      setTab('payments')
      loadPayments()
    } catch (err: any) {
      setFormError(err.message || t('common.error'))
    }
  }

  const loadInvoices = async () => {
    setLoading(true)
    try {
      const res = await api<{ results: CustomerInvoice[] }>('/payments/invoices/')
      setInvoices(res.results || [])
    } catch (e: any) {
      setError(e.message || t('common.error'))
    } finally {
      setLoading(false)
    }
  }

  const loadBills = async () => {
    setLoading(true)
    try {
      const res = await api<{ results: SupplierBill[] }>('/payments/bills/')
      setBills(res.results || [])
    } catch (e: any) {
      setError(e.message || t('common.error'))
    } finally {
      setLoading(false)
    }
  }

  const loadPayments = async () => {
    setLoading(true)
    try {
      const res = await api<{ results: Payment[] }>('/payments/payments/')
      setPayments(res.results || [])
    } catch (e: any) {
      setError(e.message || t('common.error'))
    } finally {
      setLoading(false)
    }
  }

  const loadBankAccounts = async () => {
    setLoading(true)
    try {
      const res = await api<{ results: BankAccount[] }>('/payments/bank-accounts/')
      setBankAccounts(res.results || [])
    } catch (e: any) {
      setError(e.message || t('common.error'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (tab === 'invoices') loadInvoices()
    if (tab === 'bills') loadBills()
    if (tab === 'payments') loadPayments()
    if (tab === 'banks') loadBankAccounts()
  }, [tab])

  const handlePostInvoice = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من ترحيل الفاتورة وتوليد القيد المحاسبي؟')) return
    try {
      await api(`/payments/invoices/${id}/post_invoice/`, { method: 'POST', json: {} })
      loadInvoices()
    } catch (e: any) {
      alert(e.message || t('common.error'))
    }
  }

  const handlePostBill = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من ترحيل فاتورة المورد وتوليد القيد المحاسبي؟')) return
    try {
      await api(`/payments/bills/${id}/post_bill/`, { method: 'POST', json: {} })
      loadBills()
    } catch (e: any) {
      alert(e.message || t('common.error'))
    }
  }

  const handlePostPayment = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من ترحيل السند وتحديث رصيد البنك/الصندوق؟')) return
    try {
      await api(`/payments/payments/${id}/post_payment/`, { method: 'POST', json: {} })
      loadPayments()
    } catch (e: any) {
      alert(e.message || t('common.error'))
    }
  }

  const handleAllocate = async () => {
    if (!selectedPaymentForAlloc) return
    if (!allocAmount || Number(allocAmount) <= 0) {
      alert('يرجى إدخال مبلغ توزيع صحيح')
      return
    }
    try {
      await api(`/payments/payments/${selectedPaymentForAlloc.id}/allocate/`, {
        method: 'POST',
        json: {
          amount: allocAmount,
          invoice_id: allocTargetInvoiceId || undefined,
          bill_id: allocTargetBillId || undefined,
        },
      })
      alert('تم توزيع الدفعة بنجاح')
      setSelectedPaymentForAlloc(null)
      setAllocAmount('')
      setAllocTargetInvoiceId('')
      setAllocTargetBillId('')
      loadPayments()
      loadInvoices()
    } catch (e: any) {
      alert(e.message || t('common.error'))
    }
  }

  return (
    <div className="payments-page">
      <div className="page-header">
        <div className="page-header-title">
          <span className="page-header-icon">💳</span>
          <div>
            <h1>{t('payments.title')}</h1>
            <p>فواتير المبيعات، فواتير المشتريات، سندات القبض والصرف، والحسابات البنكية</p>
          </div>
        </div>
        <div className="page-header-actions">
          {can('payments.invoice.create') && (
            <button className="btn" onClick={() => { setShowInvoiceForm((v) => !v); setShowPaymentForm(false) }}>+ فاتورة عميل</button>
          )}
          {can('payments.payment.create') && (
            <button className="btn secondary" onClick={() => { setShowPaymentForm((v) => !v); setShowInvoiceForm(false) }}>+ سند قبض/صرف</button>
          )}
        </div>
      </div>

      {formError && <div className="error" role="alert">{formError}</div>}

      {showInvoiceForm && can('payments.invoice.create') && (
        <form className="card" onSubmit={submitInvoice} style={{ marginBottom: '1rem' }}>
          <h3 style={{ marginTop: 0 }}>إنشاء فاتورة عميل</h3>
          <div className="form-grid">
            <div className="field"><label>العميل *</label>
              <select value={invoiceForm.customer} onChange={(e) => setInvoiceForm({ ...invoiceForm, customer: e.target.value })} required>
                <option value="">اختر العميل…</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select></div>
            <div className="field"><label>العملة *</label>
              <select value={invoiceForm.currency} onChange={(e) => setInvoiceForm({ ...invoiceForm, currency: e.target.value })} required>
                <option value="">اختر العملة…</option>
                {currencies.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select></div>
            <div className="field"><label>تاريخ الاستحقاق</label>
              <input type="date" value={invoiceForm.due_date} onChange={(e) => setInvoiceForm({ ...invoiceForm, due_date: e.target.value })} /></div>
          </div>
          <h4>بنود الفاتورة</h4>
          {invoiceForm.lines.map((l, i) => (
            <div className="form-grid" key={i} style={{ marginBottom: '0.5rem' }}>
              <div className="field"><label>الوصف *</label>
                <input value={l.description} onChange={(e) => {
                  const lines = [...invoiceForm.lines]; lines[i] = { ...lines[i], description: e.target.value }
                  setInvoiceForm({ ...invoiceForm, lines })
                }} /></div>
              <div className="field"><label>الكمية</label>
                <input type="number" min="1" value={l.quantity} onChange={(e) => {
                  const lines = [...invoiceForm.lines]; lines[i] = { ...lines[i], quantity: e.target.value }
                  setInvoiceForm({ ...invoiceForm, lines })
                }} /></div>
              <div className="field"><label>سعر الوحدة *</label>
                <input type="number" min="0" step="0.01" value={l.unit_price} onChange={(e) => {
                  const lines = [...invoiceForm.lines]; lines[i] = { ...lines[i], unit_price: e.target.value }
                  setInvoiceForm({ ...invoiceForm, lines })
                }} /></div>
            </div>
          ))}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn secondary" type="button"
              onClick={() => setInvoiceForm({ ...invoiceForm, lines: [...invoiceForm.lines, { description: '', quantity: '1', unit_price: '' }] })}>+ بند</button>
            <button className="btn" type="submit">{t('common.save')}</button>
            <button className="btn secondary" type="button" onClick={() => setShowInvoiceForm(false)}>{t('common.cancel')}</button>
          </div>
        </form>
      )}

      {showPaymentForm && can('payments.payment.create') && (
        <form className="card" onSubmit={submitPayment} style={{ marginBottom: '1rem' }}>
          <h3 style={{ marginTop: 0 }}>إنشاء سند قبض/صرف</h3>
          <div className="form-grid">
            <div className="field"><label>نوع السند</label>
              <select value={paymentForm.payment_type} onChange={(e) => setPaymentForm({ ...paymentForm, payment_type: e.target.value })}>
                <option value="CUSTOMER_RECEIPT">سند قبض عميل</option>
                <option value="SUPPLIER_DISBURSEMENT">سند صرف مورد</option>
              </select></div>
            {paymentForm.payment_type === 'CUSTOMER_RECEIPT' ? (
              <div className="field"><label>العميل *</label>
                <select value={paymentForm.customer} onChange={(e) => setPaymentForm({ ...paymentForm, customer: e.target.value })}>
                  <option value="">اختر العميل…</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select></div>
            ) : (
              <div className="field"><label>المورد *</label>
                <select value={paymentForm.supplier} onChange={(e) => setPaymentForm({ ...paymentForm, supplier: e.target.value })}>
                  <option value="">اختر المورد…</option>
                  {suppliers.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                </select></div>
            )}
            <div className="field"><label>الحساب/الصندوق *</label>
              <select value={paymentForm.bank_account} onChange={(e) => setPaymentForm({ ...paymentForm, bank_account: e.target.value })} required>
                <option value="">اختر الحساب…</option>
                {bankAccounts.map((b) => <option key={b.id} value={b.id}>{b.name_ar} ({b.currency_code})</option>)}
              </select></div>
            <div className="field"><label>العملة *</label>
              <select value={paymentForm.currency} onChange={(e) => setPaymentForm({ ...paymentForm, currency: e.target.value })} required>
                <option value="">اختر العملة…</option>
                {currencies.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select></div>
            <div className="field"><label>المبلغ *</label>
              <input type="number" min="0" step="0.01" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} required /></div>
            <div className="field"><label>طريقة الدفع</label>
              <select value={paymentForm.payment_method} onChange={(e) => setPaymentForm({ ...paymentForm, payment_method: e.target.value })}>
                <option value="CASH">نقدًا</option>
                <option value="BANK_TRANSFER">تحويل بنكي</option>
                <option value="CHECK">شيك</option>
                <option value="OTHER">أخرى</option>
              </select></div>
            <div className="field"><label>التاريخ</label>
              <input type="date" value={paymentForm.payment_date} onChange={(e) => setPaymentForm({ ...paymentForm, payment_date: e.target.value })} /></div>
            <div className="field"><label>رقم المرجع</label>
              <input value={paymentForm.reference_number} onChange={(e) => setPaymentForm({ ...paymentForm, reference_number: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn" type="submit">{t('common.save')}</button>
            <button className="btn secondary" type="button" onClick={() => setShowPaymentForm(false)}>{t('common.cancel')}</button>
          </div>
        </form>
      )}

      <div className="tabs">
        <button className={tab === 'invoices' ? 'active' : ''} onClick={() => setTab('invoices')}>
          🧾 {t('payments.invoicesTab')}
        </button>
        <button className={tab === 'bills' ? 'active' : ''} onClick={() => setTab('bills')}>
          📥 {t('payments.billsTab')}
        </button>
        <button className={tab === 'payments' ? 'active' : ''} onClick={() => setTab('payments')}>
          💳 {t('payments.paymentsTab')}
        </button>
        <button className={tab === 'banks' ? 'active' : ''} onClick={() => setTab('banks')}>
          🏦 {t('payments.bankAccountsTab')}
        </button>
      </div>

      {error && <div className="error" role="alert">{error}</div>}

      {/* Tab: Customer Invoices */}
      {tab === 'invoices' && (
        <div className="card fade-in">
          <h3>{t('payments.invoicesTab')}</h3>
          {loading ? (
            <div>{t('common.loading')}</div>
          ) : (
            <div className="table-container">
              <table className="table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>{t('payments.invoiceNumber')}</th>
                    <th>{t('payments.customer')}</th>
                    <th>التاريخ</th>
                    <th>{t('payments.total')}</th>
                    <th>{t('payments.paid')}</th>
                    <th>{t('payments.remaining')}</th>
                    <th>القيد المحاسبي</th>
                    <th>{t('common.status')}</th>
                    <th>الإجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td style={{ fontWeight: 'bold' }}>{inv.invoice_number}</td>
                      <td>{inv.customer_name}</td>
                      <td>{inv.invoice_date}</td>
                      <td>
                        {Number(inv.total_amount).toLocaleString()} {inv.currency_code}
                      </td>
                      <td style={{ color: 'green' }}>{Number(inv.paid_amount).toLocaleString()}</td>
                      <td style={{ color: Number(inv.remaining_amount) > 0 ? 'red' : 'inherit', fontWeight: 'bold' }}>
                        {Number(inv.remaining_amount).toLocaleString()}
                      </td>
                      <td>{inv.gl_entry_number || '-'}</td>
                      <td>
                        <span className={`badge status-${inv.status.toLowerCase()}`}>
                          {t(`payments.invoiceStatuses.${inv.status}` as any) || inv.status}
                        </span>
                      </td>
                      <td>
                        {inv.status === 'DRAFT' && can('payments.invoice.post') && (
                          <button className="btn ok" style={{ fontSize: '0.8rem', padding: '0.2rem 0.5rem' }} onClick={() => handlePostInvoice(inv.id)}>
                            {t('payments.post')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Supplier Bills */}
      {tab === 'bills' && (
        <div className="card">
          <h3>{t('payments.billsTab')}</h3>
          {loading ? (
            <div>{t('common.loading')}</div>
          ) : (
            <div className="table-container">
              <table className="table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>{t('payments.billNumber')}</th>
                  <th>{t('payments.supplier')}</th>
                  <th>التاريخ</th>
                  <th>{t('payments.total')}</th>
                  <th>{t('payments.paid')}</th>
                  <th>{t('payments.remaining')}</th>
                  <th>القيد المحاسبي</th>
                  <th>{t('common.status')}</th>
                  <th>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.id}>
                    <td style={{ fontWeight: 'bold' }}>{b.bill_number}</td>
                    <td>{b.supplier_name}</td>
                    <td>{b.bill_date}</td>
                    <td>
                      {Number(b.total_amount).toLocaleString()} {b.currency_code}
                    </td>
                    <td style={{ color: 'green' }}>{Number(b.paid_amount).toLocaleString()}</td>
                    <td style={{ color: Number(b.remaining_amount) > 0 ? 'red' : 'inherit', fontWeight: 'bold' }}>
                      {Number(b.remaining_amount).toLocaleString()}
                    </td>
                    <td>{b.gl_entry_number || '-'}</td>
                    <td>
                      <span className={`badge status-${b.status.toLowerCase()}`}>
                        {t(`payments.invoiceStatuses.${b.status}` as any) || b.status}
                      </span>
                    </td>
                    <td>
                      {b.status === 'DRAFT' && can('payments.bill.post') && (
                        <button onClick={() => handlePostBill(b.id)} style={{ color: 'green' }}>
                          {t('payments.post')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Payments */}
      {tab === 'payments' && (
        <div className="card">
          <h3>{t('payments.paymentsTab')}</h3>
          {loading ? (
            <div>{t('common.loading')}</div>
          ) : (
            <div className="table-container">
              <table className="table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>{t('payments.paymentNumber')}</th>
                  <th>{t('payments.paymentType')}</th>
                  <th>الطرف (عميل/مورد)</th>
                  <th>{t('payments.bankAccount')}</th>
                  <th>التاريخ</th>
                  <th>المبلغ</th>
                  <th>{t('payments.unallocated')}</th>
                  <th>القيد المحاسبي</th>
                  <th>{t('common.status')}</th>
                  <th>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 'bold' }}>{p.payment_number}</td>
                    <td>{t(`payments.paymentTypes.${p.payment_type}` as any) || p.payment_type}</td>
                    <td>{p.customer_name || p.supplier_name || '-'}</td>
                    <td>{p.bank_account_name}</td>
                    <td>{p.payment_date}</td>
                    <td style={{ fontWeight: 'bold' }}>
                      {Number(p.amount).toLocaleString()} {p.currency_code}
                    </td>
                    <td style={{ color: Number(p.unallocated_amount) > 0 ? '#d97706' : 'green' }}>
                      {Number(p.unallocated_amount).toLocaleString()}
                    </td>
                    <td>{p.gl_entry_number || '-'}</td>
                    <td>
                      <span className={`badge status-${p.status.toLowerCase()}`}>
                        {t(`payments.paymentStatuses.${p.status}` as any) || p.status}
                      </span>
                    </td>
                    <td style={{ display: 'flex', gap: '4px' }}>
                      {p.status === 'DRAFT' && can('payments.payment.post') && (
                        <button onClick={() => handlePostPayment(p.id)} style={{ color: 'green' }}>
                          {t('payments.post')}
                        </button>
                      )}
                      {p.status === 'POSTED' && Number(p.unallocated_amount) > 0 && can('payments.payment.edit') && (
                        <button
                          onClick={async () => {
                            if (invoices.length === 0) await loadInvoices()
                            if (bills.length === 0) await loadBills()
                            setSelectedPaymentForAlloc(p)
                            setAllocAmount(String(p.unallocated_amount))
                          }}
                        >
                          {t('payments.allocate')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Bank & Cash Accounts */}
      {tab === 'banks' && (
        <div className="card">
          <h3>{t('payments.bankAccountsTab')}</h3>
          {loading ? (
            <div>{t('common.loading')}</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {bankAccounts.map((b) => (
                <div key={b.id} className="card" style={{ padding: '16px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <h4 style={{ margin: 0 }}>{b.name_ar}</h4>
                    <span className="badge">{b.account_type === 'CASH_REGISTER' ? 'صندوق' : 'بنك'}</span>
                  </div>
                  {b.bank_name && <div><strong>البنك:</strong> {b.bank_name}</div>}
                  {b.account_number && <div><strong>رقم الحساب:</strong> {b.account_number}</div>}
                  <div style={{ marginTop: '12px', fontSize: '20px', fontWeight: 'bold', color: '#0f766e' }}>
                    {Number(b.current_balance).toLocaleString()} {b.currency_code}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Allocate Modal */}
      {selectedPaymentForAlloc && (
        <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div className="card" style={{ width: '600px', maxWidth: '90%' }}>
            <h3>توزيع دفعة من السند {selectedPaymentForAlloc.payment_number}</h3>
            <p>
              المبلغ المتاح للتوزيع: <strong>{Number(selectedPaymentForAlloc.unallocated_amount).toLocaleString()} {selectedPaymentForAlloc.currency_code}</strong>
            </p>

            {selectedPaymentForAlloc.payment_type === 'CUSTOMER_RECEIPT' ? (
              <div style={{ marginBottom: '16px' }}>
                <label>اختر فاتورة العميل المستحقة:</label>
                <select
                  style={{ width: '100%', marginTop: '4px' }}
                  value={allocTargetInvoiceId}
                  onChange={(e) => setAllocTargetInvoiceId(e.target.value)}
                >
                  <option value="">اختر فاتورة...</option>
                  {invoices
                    .filter((inv) => inv.status === 'POSTED' || inv.status === 'PARTIALLY_PAID')
                    .map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_number} - {inv.customer_name} (المتبقي: {Number(inv.remaining_amount).toLocaleString()})
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div style={{ marginBottom: '16px' }}>
                <label>اختر فاتورة المورد المستحقة:</label>
                <select
                  style={{ width: '100%', marginTop: '4px' }}
                  value={allocTargetBillId}
                  onChange={(e) => setAllocTargetBillId(e.target.value)}
                >
                  <option value="">اختر فاتورة مورد...</option>
                  {bills
                    .filter((b) => b.status === 'POSTED' || b.status === 'PARTIALLY_PAID')
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bill_number} - {b.supplier_name} (المتبقي: {Number(b.remaining_amount).toLocaleString()})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div style={{ marginBottom: '16px' }}>
              <label>المبلغ المراد توزيعه:</label>
              <input
                type="number"
                style={{ width: '100%', marginTop: '4px' }}
                value={allocAmount}
                onChange={(e) => setAllocAmount(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button onClick={() => setSelectedPaymentForAlloc(null)}>{t('common.cancel')}</button>
              <button onClick={handleAllocate} style={{ backgroundColor: '#2563eb', color: '#fff' }}>
                تأكيد التوزيع
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
