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
          <div class="col-12"><label class="form-label">{{ isAdmin ? 'Select Property' : 'Assigned Property' }}</label><select v-model="form.item_id" class="form-select" required><option value="">Select property</option><option v-for="r in (isAdmin ? inventoryItems : myProperties)" :key="r.id" :value="isAdmin ? r.id : r.item_id">{{ isAdmin ? r.property_number : r.items?.property_number }} — {{ isAdmin ? (r.description || r.article) : r.items?.description }}</option></select></div>
          <div class="col-md-6"><label class="form-label">Incident Classification</label><select v-model="form.incident_type" class="form-select" required><option value="">Select</option><option>Lost</option><option>Stolen</option><option>Damaged</option><option>Destroyed</option></select></div>
          <div class="col-md-6"><label class="form-label">Date of Incident</label><input v-model="form.incident_date" type="date" class="form-control" required></div>
          <div class="col-12"><label class="form-label">Circumstances</label><textarea v-model.trim="form.circumstances" class="form-control" rows="4" required></textarea></div>
          <div class="col-md-4"><label class="form-label">Police Notified?</label><select v-model="form.police_notified" class="form-select"><option :value="false">No</option><option :value="true">Yes</option></select></div>
          <template v-if="form.police_notified"><div class="col-md-4"><label class="form-label">Police Station</label><input v-model.trim="form.police_station" class="form-control" required></div><div class="col-md-4"><label class="form-label">Date Notified</label><input v-model="form.police_date" type="date" class="form-control" required></div></template>
        </div><p class="small text-secondary mt-3">{{ isAdmin ? 'This report will be automatically approved and the property status will be updated immediately.' : 'The Administrator must review the report. Inventory status changes after approval.' }}</p>
        <div class="d-flex justify-content-end gap-2 mt-4"><button type="button" class="btn btn-outline-secondary" @click="closeIncidentModal">Cancel</button><button class="btn btn-success" :disabled="saving">{{ saving ? 'Saving...' : (isAdmin ? 'Add and Approve Report' : 'Submit Report') }}</button></div></form>
      </section>
    </div>
    <div v-if="error" class="alert alert-danger">{{ error }}</div>
    <div class="card"><div class="card-header fw-semibold">{{ isAdmin ? 'Submitted Reports' : 'My Submitted Reports' }}</div><div class="table-responsive"><table class="table table-hover align-middle mb-0">
      <thead><tr><th>Report No.</th><th>Property No.</th><th>Incident</th><th>Date</th><th>Reported By</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody><tr v-for="r in reports" :key="r.id"><td>{{ r.report_number }}</td><td>{{ r.item?.property_number || '-' }}</td><td>{{ r.incident_type }}</td><td>{{ fmtDate(r.incident_date) }}</td><td>{{ r.reporter?.full_name || '-' }}</td><td><span class="badge" :class="r.report_status === 'Approved' ? 'bg-success' : r.report_status === 'Rejected' ? 'bg-danger' : 'bg-warning text-dark'">{{ r.report_status }}</span></td><td class="text-nowrap"><button class="btn btn-sm btn-outline-primary me-1" @click="printReport(r)">Print</button><template v-if="isAdmin && r.report_status === 'Pending'"><button class="btn btn-sm btn-success me-1" @click="review(r, 'Approved')">Approve</button><button class="btn btn-sm btn-outline-danger" @click="review(r, 'Rejected')">Reject</button></template></td></tr><tr v-if="!reports.length"><td colspan="7" class="text-center text-muted py-4">No incident reports found.</td></tr></tbody>
    </table></div></div>
    <section v-if="printing" class="print-form">
      <h2>REPORT OF LOST, STOLEN, DAMAGED OR DESTROYED SEMI-EXPENDABLE</h2>
      <div class="form-grid">
        <div><b>Entity Name:</b> NUEVA VIZCAYA STATE UNIVERSITY</div><div><b>Fund Cluster:</b> {{ printing.item?.fund_cluster || '' }}</div>
        <div><b>Department/Office:</b> {{ printing.item?.office_name || '' }}</div><div><b>RLSDDSP No.:</b> {{ printing.report_number }}</div>
        <div><b>Accountable Officer:</b> {{ printing.reporter?.full_name || '' }}</div><div><b>RLSDDSP Date:</b> {{ fmtDate(printing.created_at) }}</div>
        <div><b>Designation:</b> {{ printing.reporter?.job_title || '' }}</div><div><b>ICS No.:</b> {{ printing.ics_number || '' }}</div>
        <div><b>Police Notified:</b> {{ printing.police_notified ? 'Yes' : 'No' }}<br>Police Station: {{ printing.police_station || '' }}<br>Date: {{ fmtDate(printing.police_date) }}</div><div><b>ICS Date:</b> {{ fmtDate(printing.ics_date) }}</div>
      </div>
      <div class="status"><b>Status of Semi-expendable Property:</b> &nbsp; {{ mark('Lost') }} Lost &nbsp; {{ mark('Stolen') }} Stolen &nbsp; {{ mark('Damaged') }} Damaged &nbsp; {{ mark('Destroyed') }} Destroyed</div>
      <table><thead><tr><th>Property No.</th><th>Description</th><th>Acquisition Cost</th></tr></thead><tbody><tr><td>{{ printing.item?.property_number }}</td><td>{{ printing.item?.description }}</td><td>{{ money(printing.item?.cost) }}</td></tr><tr v-for="n in 5" :key="n"><td>&nbsp;</td><td></td><td></td></tr></tbody></table>
      <div class="circumstances"><b>Circumstances:</b><p>{{ printing.circumstances }}</p></div>
      <div class="signatures"><div><p>I hereby certify that the item/s and circumstances stated above are true and correct.</p><hr><p>Signature over Printed Name of the Accountable Officer</p><hr class="short"><p>Date</p><p>Government Issued ID: _________________________<br>ID No.: _____________________________________<br>Date Issued: ________________________________</p></div><div><p>Noted by:</p><hr><p>Signature over Printed Name of the Immediate Supervisor</p><hr class="short"><p>Date</p></div></div>
      <div class="notary"><b>SUBSCRIBED AND SWORN</b> to before me this _____ day of ______________, affiant exhibiting the above government issued identification card.<p>Doc. No. ________<br>Page No. ________<br>Book No. ________<br>Series of ________ <span>Notary Public</span></p></div>
    </section>
  </div>
</template>
<script>
export default {
  name: 'PropertyIncidents',
  data() { return { role: JSON.parse(localStorage.getItem('user') || 'null')?.role || '', myProperties: [], inventoryItems: [], reports: [], saving: false, error: '', message: '', messageClass: 'alert-success', printing: null, showIncidentModal: false, form: { item_id: '', incident_type: '', incident_date: new Date().toISOString().slice(0,10), police_notified: false, police_station: '', police_date: '', circumstances: '' } } },
  computed: { isAdmin() { return this.role === 'Administrator' } },
  mounted() { this.loadPage() },
  methods: {
    openIncidentModal() { this.message = ''; this.showIncidentModal = true },
    closeIncidentModal() { if (!this.saving) this.showIncidentModal = false },
    async loadPage() { this.error = ''; if (this.isAdmin) { const r = await fetch('/api/items'); const d = await r.json(); if (!r.ok) { this.error = d.error || 'Unable to load inventory properties.'; return }; this.inventoryItems = Array.isArray(d) ? d : (d.items || []) } else { const r = await fetch('/api/item-lookup/mine'); const d = await r.json(); if (!r.ok) { this.error = d.error || 'Unable to load assigned properties.'; return }; this.myProperties = d }; await this.loadReports() },
    async loadReports() { try { const r = await fetch('/api/property-incidents'); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Unable to load reports.'); this.reports = d } catch(e) { this.error = e.message } },
    async submitReport() { this.saving = true; this.message = ''; try { const r = await fetch('/api/property-incidents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.form) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Unable to submit report.'); this.message = this.isAdmin ? 'Incident report automatically approved and property status updated.' : 'Report submitted for Administrator review.'; this.form = { item_id: '', incident_type: '', incident_date: new Date().toISOString().slice(0,10), police_notified: false, police_station: '', police_date: '', circumstances: '' }; this.showIncidentModal = false; await this.loadPage() } catch(e) { this.message = e.message; this.messageClass = 'alert-danger' } finally { this.saving = false } },
    async review(r, decision) { const remarks = window.prompt(decision === 'Rejected' ? 'Reason for rejection:' : 'Review remarks (optional):'); if (decision === 'Rejected' && !String(remarks || '').trim()) return; if (!window.confirm(decision + ' this report?')) return; try { const response = await fetch('/api/property-incidents/' + r.id + '/review', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, review_remarks: remarks }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Review failed.'); await this.loadReports(); window.alert('Report ' + decision.toLowerCase() + '.') } catch(e) { window.alert(e.message) } },
    printReport(r) { this.printing = r; this.$nextTick(() => window.print()) },
    mark(type) { return this.printing.incident_type === type ? '☒' : '☐' },
    fmtDate(v) { if (!v) return ''; const d = new Date(v + (String(v).length === 10 ? 'T00:00:00' : '')); return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString('en-PH') },
    money(v) { return Number(v || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' }) }
  }
}
</script>
<style scoped>
.incident-page { color: #26372b; }
.print-form { display: none; }
@media print {
  @page { size: A4 portrait; margin: 12mm; }
  body * { visibility: hidden !important; }
  .print-form, .print-form * { visibility: visible !important; }
  .print-form { display: block !important; position: absolute; top: 0; left: 0; width: 100%; color: #111; font: 9pt "Times New Roman", serif; }
  .print-form h2 { text-align: center; font-size: 13pt; margin: 0 0 9px; }
  .form-grid { display: grid; grid-template-columns: 1.2fr 1fr; border: 1px solid #111; }
  .form-grid div { padding: 5px; min-height: 30px; border-bottom: 1px solid #111; }
  .status { border: 1px solid #111; padding: 7px; }
  .print-form table { width: 100%; border-collapse: collapse; }
  .print-form th, .print-form td { border: 1px solid #111; padding: 6px; height: 23px; }
  .circumstances { border: 1px solid #111; min-height: 90px; padding: 7px; }
  .circumstances p { min-height: 55px; white-space: pre-wrap; border-bottom: 1px solid #777; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #111; min-height: 190px; }
  .signatures div { padding: 8px; }.signatures div + div { border-left: 1px solid #111; }
  .signatures p { text-align: center; }.signatures p:first-child { text-align: left; }
  .signatures hr { width: 80%; margin: 30px auto 5px; border-color: #111; }.signatures hr.short { width: 40%; margin-top: 16px; }
  .notary { border: 1px solid #111; min-height: 110px; padding: 8px; }.notary p { margin-top: 15px; }.notary span { float: right; margin-right: 15%; }
}
</style>
