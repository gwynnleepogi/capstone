<template>
  <div class="incident-page">
    <header class="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-4">
      <div><h1 class="h3 mb-1">{{ isAdmin ? 'Property Incident Reports' : 'Report Property Incident' }}</h1><p class="text-secondary mb-0">{{ isAdmin ? 'Review lost, stolen, damaged, and destroyed property reports.' : 'Submit a report for a property assigned to you.' }}</p></div>
      <div class="d-flex gap-2 align-items-center">
        <button class="btn btn-outline-success" @click="loadPage">Refresh</button>
        <button class="btn btn-success" @click="openIncidentModal">{{ isAdmin ? 'Add Property Incident' : 'Report Property Incident' }}</button>
      </div>
    </header>
    <div v-if="message" class="alert" :class="messageClass">{{ message }}</div>
    <div v-if="showIncidentModal" class="incident-modal-backdrop" @click.self="closeIncidentModal">
      <section class="incident-modal" role="dialog" aria-modal="true" aria-labelledby="incident-modal-title">
        <div class="incident-modal-header">
          <div><h2 id="incident-modal-title" class="h5 mb-1">{{ isAdmin ? 'Add Property Incident (Automatically Approved)' : 'Submit Incident Report' }}</h2><p class="small text-secondary mb-0">Complete the incident details below.</p></div>
          <button type="button" class="btn-close" aria-label="Close" @click="closeIncidentModal"></button>
        </div>
        <form @submit.prevent="submitReport"><div class="row g-3">
          <div class="col-12"><label class="form-label">{{ isAdmin ? 'Select Property' : 'Assigned Property' }}</label><SearchableSelect v-model="form.item_id" :options="propertyOptions" placeholder="Search property number, description, or assigned employee" required /></div>
          <div class="col-md-6"><label class="form-label">Incident Classification</label><select v-model="form.incident_type" class="form-select" required><option value="">Select</option><option>Lost</option><option>Stolen</option><option>Damaged</option><option>Destroyed</option></select></div>
          <div class="col-md-6"><label class="form-label">Date of Incident</label><input v-model="form.incident_date" type="date" class="form-control" required></div>
          <div class="col-12"><label class="form-label">Circumstances</label><textarea v-model.trim="form.circumstances" class="form-control" rows="4" required></textarea></div>
          <div class="col-md-4"><label class="form-label">Police Notified?</label><select v-model="form.police_notified" class="form-select"><option :value="false">No</option><option :value="true">Yes</option></select></div>
          <template v-if="form.police_notified"><div class="col-md-4"><label class="form-label">Police Station</label><input v-model.trim="form.police_station" class="form-control" required></div><div class="col-md-4"><label class="form-label">Date Notified</label><input v-model="form.police_date" type="date" class="form-control" required></div></template>
        </div><p class="small text-secondary mt-3">{{ isAdmin ? 'This report will be automatically approved and the property status will be updated immediately.' : 'The Administrator must review the report. Inventory status changes after approval.' }}</p>
        <div class="d-flex justify-content-end gap-2 mt-4"><button type="button" class="btn btn-outline-secondary" @click="closeIncidentModal">Cancel</button><button class="btn btn-success" :disabled="saving">{{ saving ? 'Saving...' : (isAdmin ? 'Add and Approve Report' : 'Submit Report') }}</button></div></form>
      </section>
    </div>
    <div v-if="showDetailsModal && selectedReport" class="incident-modal-backdrop" @click.self="closeDetailsModal">
      <section class="incident-modal details-modal" role="dialog" aria-modal="true" aria-labelledby="details-modal-title">
        <div class="incident-modal-header">
          <div><h2 id="details-modal-title" class="h5 mb-1">Incident Report Details</h2><p class="small text-secondary mb-0">{{ selectedReport.report_number }}</p></div>
          <button type="button" class="btn-close" aria-label="Close" @click="closeDetailsModal"></button>
        </div>
        <div class="details-grid">
          <div><span>Property No.</span><strong>{{ selectedReport.item?.property_number || '-' }}</strong></div>
          <div><span>Incident</span><strong>{{ selectedReport.incident_type }}</strong></div>
          <div><span>Incident Date</span><strong>{{ fmtDate(selectedReport.incident_date) }}</strong></div>
          <div><span>Reported By</span><strong>{{ selectedReport.reporter?.full_name || '-' }}</strong></div>
          <div><span>Report Status</span><strong>{{ selectedReport.report_status }}</strong></div>
          <div><span>Receipt</span><strong>{{ selectedReport.receipt?.receipt_type || '-' }} {{ selectedReport.receipt?.receipt_number || '' }}</strong></div>
          <div><span>Receipt Date</span><strong>{{ fmtDate(selectedReport.receipt?.date_issued) || '-' }}</strong></div>
          <div><span>Police Notified</span><strong>{{ selectedReport.police_notified ? 'Yes' : 'No' }}</strong></div>
          <div v-if="selectedReport.police_notified"><span>Police Station</span><strong>{{ selectedReport.police_station || '-' }}</strong></div>
          <div v-if="selectedReport.police_notified"><span>Date Notified</span><strong>{{ fmtDate(selectedReport.police_date) || '-' }}</strong></div>
        </div>
        <div class="details-section"><label>Circumstances</label><p>{{ selectedReport.circumstances || '-' }}</p></div>
        <div v-if="selectedReport.review_remarks" class="details-section"><label>Review Remarks</label><p>{{ selectedReport.review_remarks }}</p></div>
        <div class="d-flex justify-content-end flex-wrap gap-2 mt-4">
          <button type="button" class="btn btn-outline-secondary" @click="closeDetailsModal">Close</button>
          <button type="button" class="btn btn-outline-primary" @click="printReport(selectedReport)">Print Report</button>
          <button v-if="isAdmin && selectedReport.report_status === 'Approved' && ['Lost', 'Stolen'].includes(selectedReport.incident_type) && selectedReport.item?.status === 'Lost'" type="button" class="btn btn-success" @click="openRecoveryModal(selectedReport)">Record Recovery</button>
          <template v-if="isAdmin && selectedReport.report_status === 'Pending'">
            <button type="button" class="btn btn-success" @click="review(selectedReport, 'Approved')">Approve</button>
            <button type="button" class="btn btn-outline-danger" @click="review(selectedReport, 'Rejected')">Reject</button>
          </template>
        </div>
      </section>
    </div>
    <div v-if="showRecoveryModal" class="incident-modal-backdrop" @click.self="closeRecoveryModal">
      <section class="incident-modal recovery-modal" role="dialog" aria-modal="true" aria-labelledby="recovery-modal-title">
        <div class="incident-modal-header">
          <div><h2 id="recovery-modal-title" class="h5 mb-1">Record Property Recovery</h2><p class="small text-secondary mb-0">Inspect the recovered property and record its condition.</p></div>
          <button type="button" class="btn-close" aria-label="Close" @click="closeRecoveryModal"></button>
        </div>
        <div v-if="recoveryError" class="alert alert-danger">{{ recoveryError }}</div>
        <div v-if="selectedRecovery" class="mb-3 p-3 rounded bg-light">
          <div><strong>Property No.:</strong> {{ selectedRecovery.item?.property_number || '-' }}</div>
          <div><strong>Incident:</strong> {{ selectedRecovery.incident_type }}</div>
          <div><strong>Reported By:</strong> {{ selectedRecovery.reporter?.full_name || '-' }}</div>
        </div>
        <form @submit.prevent="recoverProperty">
          <div class="mb-3">
            <label class="form-label">Condition After Recovery</label>
            <select v-model="recoveryForm.condition" class="form-select" required>
              <option value="Serviceable">Serviceable</option>
              <option value="Unserviceable">Unserviceable</option>
            </select>
            <small class="text-secondary">Serviceable properties will be restored to their original accountable employee. Unserviceable properties will be recorded as returned.</small>
          </div>
          <div class="mb-3"><label class="form-label">Recovery Date</label><input v-model="recoveryForm.recovery_date" type="date" class="form-control" required></div>
          <div class="mb-3"><label class="form-label">Recovery Remarks</label><textarea v-model.trim="recoveryForm.remarks" class="form-control" rows="3" placeholder="Enter inspection or recovery notes (optional)"></textarea></div>
          <div class="d-flex justify-content-end gap-2 mt-4">
            <button type="button" class="btn btn-outline-secondary" @click="closeRecoveryModal" :disabled="recoverySaving">Cancel</button>
            <button type="submit" class="btn btn-success" :disabled="recoverySaving">{{ recoverySaving ? 'Saving...' : 'Record Recovery' }}</button>
          </div>
        </form>
      </section>
    </div>
    <div v-if="error" class="alert alert-danger">{{ error }}</div>
    <div class="card">
      <div class="card-header fw-semibold">{{ isAdmin ? 'Submitted Reports' : 'My Submitted Reports' }}</div>
      <div class="card-body border-bottom">
        <div class="row g-2">
          <div class="col-lg-6">
            <input v-model.trim="reportSearch" type="search" class="form-control" placeholder="Search report no., property no., or reported by...">
          </div>
          <div class="col-sm-6 col-lg-3">
            <select v-model="incidentFilter" class="form-select" aria-label="Filter by incident">
              <option value="">All Incidents</option><option>Lost</option><option>Stolen</option><option>Damaged</option><option>Destroyed</option>
            </select>
          </div>
          <div class="col-sm-6 col-lg-3">
            <select v-model="statusFilter" class="form-select" aria-label="Filter by status">
              <option value="">All Statuses</option><option>Pending</option><option>Approved</option><option>Rejected</option>
            </select>
          </div>
        </div>
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-2">
          <small class="text-secondary">Showing {{ filteredReports.length }} of {{ reports.length }} reports</small>
          <button v-if="reportSearch || incidentFilter || statusFilter" type="button" class="btn btn-sm btn-outline-secondary" @click="clearReportFilters">Clear Filters</button>
        </div>
      </div>
      <div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead><tr><th>Report No.</th><th>Property No.</th><th>Incident</th><th>Date</th><th>Reported By</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody><tr v-for="r in filteredReports" :key="r.id"><td>{{ r.report_number }}</td><td>{{ r.item?.property_number || '-' }}</td><td>{{ r.incident_type }}</td><td>{{ fmtDate(r.incident_date) }}</td><td>{{ r.reporter?.full_name || '-' }}</td><td><span class="badge" :class="r.report_status === 'Approved' ? 'bg-success' : r.report_status === 'Rejected' ? 'bg-danger' : 'bg-warning text-dark'">{{ r.report_status }}</span></td><td class="text-nowrap"><button class="btn btn-sm btn-outline-primary" @click="openDetailsModal(r)">Details</button></td></tr><tr v-if="!filteredReports.length"><td colspan="7" class="text-center text-muted py-4">No matching incident reports found.</td></tr></tbody>
      </table></div>
    </div>
    <section v-if="printing" class="print-form">
      <h2>REPORT OF LOST, STOLEN, DAMAGED OR DESTROYED SEMI-EXPENDABLE</h2>
      <div class="report-meta">
        <div><b>Entity Name:</b> NUEVA VIZCAYA STATE UNIVERSITY</div>
        <div><b>Fund Cluster:</b> <span class="blank-field"></span></div>
      </div>
      <div class="report-header">
        <div class="header-left">
          <div><b>Department/Office:</b> {{ printing.item?.office_name || '' }}</div>
          <div><b>Accountable Officer:</b> {{ printing.reporter?.full_name || '' }}</div>
          <div><b>Designation:</b> {{ printing.reporter?.job_title || '' }}</div>
          <div class="police-line"><b>Police Notified:</b><span>{{ printing.police_notified ? '☒ Yes' : '☐ Yes' }}</span><span>{{ printing.police_notified ? '☐ No' : '☒ No' }}</span></div>
          <div class="police-details"><span>Police Station: <i>{{ printing.police_station || '' }}</i></span><span>Date: <i>{{ fmtDate(printing.police_date) || '' }}</i></span></div>
        </div>
        <div class="header-right">
          <div><b>RLSDDSP No.:</b> {{ printing.report_number }}</div>
          <div><b>RLSDDSP Date:</b> {{ fmtDate(printing.created_at) }}</div>
          <template v-if="printing.receipt?.receipt_type === 'ICS'"><div><b>ICS No.:</b> {{ printing.receipt.receipt_number || '' }}</div><div><b>ICS Date:</b> {{ fmtDate(printing.receipt.date_issued) }}</div></template>
          <template v-else-if="printing.receipt?.receipt_type === 'PAR'"><div><b>PAR No.:</b> {{ printing.receipt.receipt_number || '' }}</div><div><b>PAR Date:</b> {{ fmtDate(printing.receipt.date_issued) }}</div></template>
        </div>
      </div>
      <div class="report-status">
        <div class="status-heading">Status of Semi-expendable Property : (check applicable box)</div>
        <div class="status-options">
          <span>{{ mark('Lost') }} Lost</span><span>{{ mark('Damaged') }} Damaged</span>
          <span>{{ mark('Stolen') }} Stolen</span><span>{{ mark('Destroyed') }} Destroyed</span>
        </div>
      </div>
      <table class="property-table">
        <thead><tr><th>Property No.</th><th>Description</th><th>Acquisition Cost</th></tr></thead>
        <tbody>
          <tr><td>{{ printing.item?.property_number || '' }}</td><td>{{ printing.item?.description || printing.item?.article || '' }}</td><td>{{ money(printing.item?.cost) }}</td></tr>
          <tr v-for="n in 6" :key="n"><td></td><td></td><td></td></tr>
        </tbody>
      </table>
      <div class="circumstances"><b>Circumstances:</b><div class="circumstance-lines">{{ printing.circumstances }}</div></div>
      <div class="signature-area">
        <div class="accountable-signature">
          <p>I hereby certify that the item/s and circumstances stated above are true and correct.</p>
          <div class="signature-line"></div>
          <div class="signature-label">Signature over Printed Name of the Accountable Officer</div>
          <div class="date-line"></div><div class="date-label">Date</div>
          <div class="id-details"><div>Government Issued ID: <span class="blank-field"></span></div><div>ID No.: <span class="blank-field"></span></div><div>Date Issued: <span class="blank-field"></span></div></div>
        </div>
        <div class="supervisor-signature">
          <p>Noted by:</p>
          <div class="signature-line"></div>
          <div class="signature-label">Signature over Printed Name of the Immediate Supervisor</div>
          <div class="date-line"></div><div class="date-label">Date</div>
        </div>
      </div>
      <div class="notary">
        <div class="notary-sentence"><b>SUBSCRIBED AND SWORN</b> to before me this <span class="notary-day-line"></span> day of <span class="notary-month-line"></span>, affiant exhibiting the above government issued identification card.</div>
        <div class="notary-bottom">
          <div class="notary-records"><div>Doc. No. <i></i></div><div>Page No. <i></i></div><div>Book No. <i></i></div><div>Series of <i></i></div></div>
          <div class="notary-signature"><div></div>Notary Public</div>
        </div>
      </div>
    </section>
  </div>
</template>
<script>
import SearchableSelect from '@/components/SearchableSelect.vue'

export default {
  name: 'PropertyIncidents',
  components: { SearchableSelect },
  data() { return { role: JSON.parse(localStorage.getItem('user') || 'null')?.role || '', myProperties: [], inventoryItems: [], receipts: [], reports: [], reportSearch: '', incidentFilter: '', statusFilter: '', saving: false, error: '', message: '', messageClass: 'alert-success', printing: null, showIncidentModal: false, showDetailsModal: false, selectedReport: null, showRecoveryModal: false, selectedRecovery: null, recoverySaving: false, recoveryError: '', recoveryForm: { condition: 'Serviceable', recovery_date: new Date().toISOString().slice(0,10), remarks: '' }, form: { item_id: '', incident_type: '', incident_date: new Date().toISOString().slice(0,10), police_notified: false, police_station: '', police_date: '', circumstances: '' } } },
  computed: {
    isAdmin() { return this.role === 'Administrator' },
    filteredReports() {
      const search = this.reportSearch.toLowerCase()
      return this.reports.filter(report => {
        const searchableText = [report.report_number, report.item?.property_number, report.incident_type, report.reporter?.full_name].join(' ').toLowerCase()
        return (!search || searchableText.includes(search))
          && (!this.incidentFilter || report.incident_type === this.incidentFilter)
          && (!this.statusFilter || report.report_status === this.statusFilter)
      })
    },
    propertyOptions() {
      const properties = this.isAdmin ? this.inventoryItems : this.myProperties
      const activeReceiptIds = new Set(this.receipts.filter(receipt => receipt.status === 'Issued').map(receipt => String(receipt.item_id)))
      return properties.filter(record => {
        const item = this.isAdmin ? record : record.items
        const itemId = this.isAdmin ? record.id : record.item_id
        return item?.status === 'Issued' && activeReceiptIds.has(String(itemId))
      }).map(record => {
        const item = this.isAdmin ? record : record.items
        const itemId = this.isAdmin ? record.id : record.item_id
        const assignedTo = item?.accountable_employee || 'No assigned employee'
        const propertyNumber = item?.property_number || 'No property number'
        const description = item?.description || item?.article || 'No description'
        return {
          value: String(itemId),
          label: `${propertyNumber} — ${description} — Assigned to: ${assignedTo}`
        }
      }).filter(option => option.value && option.value !== 'undefined')
    }
  },
  mounted() { this.loadPage() },
  methods: {
    clearReportFilters() { this.reportSearch = ''; this.incidentFilter = ''; this.statusFilter = '' },
    openIncidentModal() { this.message = ''; this.showIncidentModal = true },
    openDetailsModal(report) { this.selectedReport = report; this.showDetailsModal = true },
    closeDetailsModal() { this.showDetailsModal = false; this.selectedReport = null },
    closeIncidentModal() { if (!this.saving) this.showIncidentModal = false },
    async loadPage() { this.error = ''; if (this.isAdmin) { const receiptResponse = await fetch('/api/receipts'); const receiptData = await receiptResponse.json(); if (!receiptResponse.ok) { this.error = receiptData.error || 'Unable to load property receipts.'; return }; this.receipts = Array.isArray(receiptData) ? receiptData : []; const r = await fetch('/api/items'); const d = await r.json(); if (!r.ok) { this.error = d.error || 'Unable to load inventory properties.'; return }; this.inventoryItems = Array.isArray(d) ? d : (d.items || []) } else { const r = await fetch('/api/item-lookup/mine'); const d = await r.json(); if (!r.ok) { this.error = d.error || 'Unable to load assigned properties.'; return }; this.myProperties = Array.isArray(d) ? d : []; this.receipts = this.myProperties }; await this.loadReports() },
    async loadReports() { try { const r = await fetch('/api/property-incidents'); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Unable to load reports.'); this.reports = d } catch(e) { this.error = e.message } },
    async submitReport() { this.saving = true; this.message = ''; try { const r = await fetch('/api/property-incidents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.form) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Unable to submit report.'); this.message = ''; window.dispatchEvent(new CustomEvent('show-toast', { detail: this.isAdmin ? 'Incident report automatically approved and property status updated.' : 'Incident report submitted for Administrator review.' })); this.form = { item_id: '', incident_type: '', incident_date: new Date().toISOString().slice(0,10), police_notified: false, police_station: '', police_date: '', circumstances: '' }; this.showIncidentModal = false; await this.loadPage() } catch(e) { this.message = e.message; this.messageClass = 'alert-danger' } finally { this.saving = false } },
    async review(r, decision) { const remarks = window.prompt(decision === 'Rejected' ? 'Reason for rejection:' : 'Review remarks (optional):'); if (decision === 'Rejected' && !String(remarks || '').trim()) return; if (!window.confirm(decision + ' this report?')) return; try { const response = await fetch('/api/property-incidents/' + r.id + '/review', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, review_remarks: remarks }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Review failed.'); await this.loadReports(); window.alert('Report ' + decision.toLowerCase() + '.') } catch(e) { window.alert(e.message) } },
    openRecoveryModal(r) {
      this.showDetailsModal = false
      this.selectedRecovery = r
      this.recoveryError = ''
      this.recoveryForm = { condition: 'Serviceable', recovery_date: new Date().toISOString().slice(0,10), remarks: '' }
      this.showRecoveryModal = true
    },
    closeRecoveryModal() {
      if (!this.recoverySaving) this.showRecoveryModal = false
    },
    async recoverProperty() {
      if (!this.selectedRecovery) return
      this.recoverySaving = true
      this.recoveryError = ''
      try {
        const response = await fetch('/api/property-incidents/' + this.selectedRecovery.id + '/recover', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.recoveryForm)
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Unable to record recovery.')
        window.dispatchEvent(new CustomEvent('show-toast', {
          detail: this.recoveryForm.condition === 'Serviceable'
            ? 'Recovery recorded. The original accountable employee and Issued status have been restored.'
            : 'Recovery recorded. Property is marked Returned and Unserviceable.'
        }))
        this.showRecoveryModal = false
        this.selectedRecovery = null
        await this.loadPage()
      } catch (e) {
        this.recoveryError = e.message
      } finally {
        this.recoverySaving = false
      }
    },
    printReport(r) { this.printing = r; this.$nextTick(() => window.print()) },
    mark(type) { return this.printing.incident_type === type ? '☒' : '☐' },
    fmtDate(v) { if (!v) return ''; const d = new Date(v + (String(v).length === 10 ? 'T00:00:00' : '')); return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString('en-PH') },
    money(v) { return Number(v || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' }) }
  }
}
</script>
<style scoped>
.incident-page { color: #26372b; }
.incident-modal-backdrop { position: fixed; inset: 0; z-index: 1050; display: flex; align-items: center; justify-content: center; padding: 20px; background: rgba(0, 0, 0, .48); }
.incident-modal { width: 100%; max-width: 620px; max-height: calc(100vh - 40px); overflow-y: auto; padding: 28px; border: 1px solid rgba(32, 58, 40, .08); border-radius: 16px; background: #fff; box-shadow: 0 18px 55px rgba(0, 0, 0, .24); }
.recovery-modal { max-width: 620px; }
.details-modal { max-width: 760px; }
.details-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 22px; }
.details-grid > div { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.details-grid span, .details-section label { color: #6c7b70; font-size: .78rem; font-weight: 600; text-transform: uppercase; letter-spacing: .03em; }
.details-grid strong { color: #26372b; overflow-wrap: anywhere; font-weight: 600; }
.details-section { margin-top: 20px; padding: 14px; border-radius: 9px; background: #f6f8f6; }
.details-section p { margin: 6px 0 0; white-space: pre-wrap; color: #34463a; }
@media (max-width: 576px) { .details-grid { grid-template-columns: 1fr; } }
.incident-modal-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin: -2px 0 24px; padding-bottom: 18px; border-bottom: 1px solid #e9eee9; }
.incident-modal-header h2 { color: #26372b; font-weight: 650; }
.incident-modal form .form-label { margin-bottom: 7px; color: #34463a; font-size: .9rem; font-weight: 600; }
.incident-modal form .form-control, .incident-modal form .form-select { min-height: 42px; border-color: #dce5dd; border-radius: 8px; }
.incident-modal form textarea.form-control { min-height: 108px; }
.incident-modal form .form-control:focus, .incident-modal form .form-select:focus { border-color: #75a985; box-shadow: 0 0 0 .2rem rgba(25, 135, 84, .12); }
.incident-modal form > .d-flex { padding-top: 18px; border-top: 1px solid #e9eee9; }
.incident-modal form .btn { min-height: 40px; padding-right: 18px; padding-left: 18px; border-radius: 8px; }
@media (max-width: 576px) { .incident-modal-backdrop { padding: 10px; } .incident-modal { padding: 20px; max-height: calc(100vh - 20px); } }
.print-form { display: none; }
@media print {
  @page { size: A4 portrait; margin: 7mm 12mm 10mm; }
  /* Hide the application interface; keep only the printable report. */
  .incident-page > :not(.print-form) { display: none !important; }
  .incident-page > .print-form { display: block !important; visibility: visible !important; }
  .print-form, .print-form * { visibility: visible !important; }
  .print-form { position: static !important; width: 100%; margin: 0; color: #111; font: 9pt "Times New Roman", serif; }
  .print-form h2 { text-align: center; font-size: 12pt; line-height: 1.2; margin: 0 0 12px; font-weight: bold; }
  .report-meta { display: flex; justify-content: space-between; align-items: flex-end; padding: 0 5px 3px; font-size: 9pt; }
  .blank-field { display: inline-block; min-width: 125px; height: 12px; border-bottom: 1px solid #111; vertical-align: bottom; }
  .report-header { display: grid; grid-template-columns: 58% 42%; border: 1.4px solid #111; }
  .header-left, .header-right { min-width: 0; }
  .header-left { border-right: 1.4px solid #111; }
  .header-left > div, .header-right > div { min-height: 22px; padding: 3px 5px; }
  .header-right > div { border-bottom: 1px solid #222; }
  .header-right > div:last-child { border-bottom: 0; }
  .entity { padding-top: 0 !important; }
  .police-line { display: flex; align-items: center; gap: 16px; }
  .police-line b { margin-right: 4px; }
  .police-details { display: flex; justify-content: space-between; border-bottom: 1px solid #222; }
  .police-details i { display: inline-block; min-width: 95px; min-height: 14px; border-bottom: 1px solid #111; font-style: normal; padding: 0 3px; }
  .police-details span:first-child i { min-width: 115px; }
  .report-status { border: 1.4px solid #111; border-top: 0; padding: 5px; }
  .status-heading { margin-bottom: 5px; }
  .status-options { display: grid; grid-template-columns: 1fr 1fr; padding-left: 14%; row-gap: 4px; }
  .property-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .property-table th, .property-table td { border: 1.2px solid #111; padding: 3px 5px; height: 22px; }
  .property-table th { text-align: center; font-weight: bold; }
  .property-table th:nth-child(1), .property-table td:nth-child(1) { width: 21%; }
  .property-table th:nth-child(2), .property-table td:nth-child(2) { width: 37%; }
  .property-table th:nth-child(3), .property-table td:nth-child(3) { width: 42%; }
  .circumstances { border: 1.4px solid #111; border-top: 0; min-height: 118px; padding: 5px; }
  .circumstance-lines { min-height: 96px; margin: 6px 5px 0; padding: 0 4px; white-space: pre-wrap; line-height: 24px; background-image: repeating-linear-gradient(to bottom, transparent 0, transparent 22px, #111 22px, #111 23px); background-position: left top; background-repeat: repeat-y; }
  .signature-area { display: grid; grid-template-columns: 58% 42%; border: 1.4px solid #111; border-top: 0; min-height: 205px; }
  .accountable-signature { border-right: 1.4px solid #111; padding: 7px 5px; }
  .supervisor-signature { padding: 7px 5px; }
  .signature-area p { min-height: 35px; margin: 0; }
  .signature-line { width: 72%; border-bottom: 1px solid #111; margin: 34px auto 5px; height: 1px; }
  .signature-label, .date-label { text-align: center; }
  .signature-label { min-height: 28px; }
  .date-line { width: 34%; border-bottom: 1px solid #111; margin: 8px auto 4px; }
  .date-label { margin-bottom: 14px; }
  .id-details { line-height: 20px; }
  .id-details .blank-field { min-width: 180px; }
  .notary-sentence { line-height: 2; }
  .notary-day-line, .notary-month-line { display: inline-block !important; height: 13px; vertical-align: baseline; border-bottom: 1.5px solid #111 !important; box-shadow: 0 1px 0 #111; white-space: nowrap; }
  .notary-day-line { width: 48px; }
  .notary-month-line { width: 135px; }
  .notary-records { line-height: 19px; }
  .notary-records i { display: inline-block; width: 55px; height: 12px; border-bottom: 1px solid #111; }
  .notary { border: 1.4px solid #111; border-top: 0; min-height: 125px; padding: 8px 5px; }
  .notary-bottom { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 18px; }
  .notary-signature { width: 42%; text-align: center; margin-right: 3%; }
  .notary-signature div { border-bottom: 1px solid #111; height: 1px; margin-bottom: 6px; }
}
</style>
