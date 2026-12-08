<template>
  <section class="card mb-4">
    <div class="card-header bg-white d-flex justify-content-end align-items-center flex-wrap gap-2">
      <button class="btn btn-outline-primary btn-sm" type="button" @click="printReport('PPE')">Print PPE IIRUP</button>
      <button class="btn btn-outline-primary btn-sm" type="button" @click="printReport('Semi-Expendable')">Print Semi-Expendable IIRUP</button>
    </div>
    <div class="card-body">
      <div class="row g-2 align-items-end mb-3">
        <div class="col-md-8">
          <label class="form-label">Add Existing Unserviceable Property</label>
          <select v-model="selectedItemId" class="form-select">
            <option value="">Select an existing inventory property</option>
            <option v-for="item in availableItems" :key="item.id" :value="String(item.id)">
              {{ item.property_number || 'No property number' }} — {{ item.description || item.article || 'Property' }}
            </option>
          </select>
        </div>
        <div class="col-md-4">
          <button class="btn btn-success w-100" type="button" :disabled="!selectedItemId || saving" @click="addProperty">
            Add to Inspection List
          </button>
        </div>
      </div>
      <div v-if="loading" class="text-muted py-3">Loading inspection records...</div>
      <div v-else class="table-responsive">
        <table class="table table-hover align-middle inspection-table">
          <thead><tr><th>Property No.</th><th>Description</th><th>Classification</th><th>Cost</th><th>Source</th><th>Disposal Method</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            <tr v-for="record in records" :key="record.id">
              <td>{{ record.items?.property_number || '-' }}</td>
              <td>{{ record.items?.description || record.items?.article || '-' }}</td>
              <td>{{ record.property_classification || classify(record.items) }}</td>
              <td>{{ money(record.items?.cost) }}</td>
              <td>{{ record.source === 'Return' ? 'Return' : 'Admin Added' }}</td>
              <td>{{ record.disposal_method || 'Pending' }}<div v-if="record.other_details" class="small text-muted">{{ record.other_details }}</div></td>
              <td><span class="badge" :class="record.status === 'Disposed' ? 'bg-success' : record.status === 'For Disposal' ? 'bg-warning text-dark' : 'bg-secondary'">{{ record.status }}</span></td>
              <td><button class="btn btn-sm btn-outline-primary" type="button" @click="edit(record)">Inspect / Update</button></td>
            </tr>
            <tr v-if="!records.length"><td colspan="8" class="text-center text-muted py-4">No properties in the inspection list.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="editing" class="modal-backdrop-custom">
      <div class="inspection-dialog card">
        <div class="card-header bg-white d-flex justify-content-between align-items-center">
          <div><strong>Inspection and Disposal Decision</strong><div class="small text-muted">{{ editing.items?.property_number }} — {{ editing.items?.description }}</div></div>
          <button class="btn-close" type="button" @click="editing = null"></button>
        </div>
        <form @submit.prevent="save">
          <div class="card-body">
            <div class="row g-3">
              <div class="col-md-6"><label class="form-label">Inspection Date</label><input v-model="form.inspection_date" type="date" class="form-control"></div>
              <div class="col-md-6"><label class="form-label">Status</label><select v-model="form.status" class="form-select"><option>For Inspection</option><option>For Disposal</option><option>Disposed</option></select></div>
              <div class="col-md-6"><label class="form-label">Disposal Method</label><select v-model="form.disposal_method" class="form-select"><option value="">Select method</option><option>Sale</option><option>Transfer to Another Agency</option><option>Destruction</option><option>Others</option></select></div>
              <div class="col-md-6"><label class="form-label">{{ form.disposal_method === 'Transfer to Another Agency' ? 'Receiving Agency / Entity' : 'Details (if applicable)' }}</label><input v-model.trim="form.other_details" class="form-control" maxlength="500" :placeholder="form.disposal_method === 'Transfer to Another Agency' ? 'Enter receiving agency/entity' : 'Specify details'"></div>
              <div class="col-md-6"><label class="form-label">Disposal Date</label><input v-model="form.disposal_date" type="date" class="form-control" :disabled="form.status !== 'Disposed'"></div>
              <div class="col-12"><label class="form-label">Remarks</label><textarea v-model.trim="form.remarks" class="form-control" rows="2"></textarea></div>
            </div>
          </div>
          <div class="card-footer bg-white d-flex justify-content-end gap-2">
            <button class="btn btn-secondary" type="button" @click="editing = null">Cancel</button>
            <button class="btn btn-success" type="submit" :disabled="saving">{{ saving ? 'Saving...' : 'Save Inspection' }}</button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<script>
export default {
  name: 'PropertyInspectionPanel',
  data() {
    return {
      records: [],
      availableItems: [],
      selectedItemId: '',
      editing: null,
      form: { inspection_date: '', disposal_date: '', disposal_method: '', other_details: '', status: 'For Inspection', remarks: '' },
      loading: false,
      saving: false
    }
  },
  mounted() {
    this.load()
    window.addEventListener('returns-updated', this.load)
  },
  beforeUnmount() {
    window.removeEventListener('returns-updated', this.load)
  },
  methods: {
    async load() {
      this.loading = true
      try {
        const [recordsResponse, itemsResponse] = await Promise.all([
          fetch('/api/property-inspections'),
          fetch('/api/property-inspections/available')
        ])
        const records = await recordsResponse.json()
        const items = await itemsResponse.json()
        if (!recordsResponse.ok) throw new Error(records.error || 'Unable to load inspection records.')
        if (!itemsResponse.ok) throw new Error(items.error || 'Unable to load available properties.')
        this.records = records
        this.availableItems = items
      } catch (error) {
        window.dispatchEvent(new CustomEvent('show-toast', { detail: error.message }))
      } finally { this.loading = false }
    },
    classify(item) { return Number(item?.cost || 0) >= 50000 ? 'PPE' : 'Semi-Expendable' },
    money(value) { return Number(value || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' }) },
    async addProperty() {
      this.saving = true
      try {
        const response = await fetch('/api/property-inspections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_id: this.selectedItemId }) })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Unable to add property.')
        this.selectedItemId = ''
        await this.load()
        window.dispatchEvent(new CustomEvent('show-toast', { detail: 'Property added to inspection list.' }))
      } catch (error) {
        window.dispatchEvent(new CustomEvent('show-toast', { detail: error.message }))
      } finally { this.saving = false }
    },
    edit(record) {
      this.editing = record
      this.form = {
        inspection_date: record.inspection_date || new Date().toISOString().slice(0, 10),
        disposal_date: record.disposal_date || '',
        disposal_method: record.disposal_method || '',
        other_details: record.other_details || '',
        status: record.status || 'For Inspection',
        remarks: record.remarks || ''
      }
    },
    async save() {
      this.saving = true
      try {
        const response = await fetch('/api/property-inspections/' + this.editing.id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.form) })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Unable to save inspection.')
        this.editing = null
        await this.load()
        window.dispatchEvent(new CustomEvent('show-toast', { detail: 'Inspection and disposal decision saved.' }))
      } catch (error) {
        window.dispatchEvent(new CustomEvent('show-toast', { detail: error.message }))
      } finally { this.saving = false }
    },
    printReport(group) {
      const isPpe = group === 'PPE'
      const rows = this.records.filter(row => this.classify(row.items) === group)
      const escape = value => String(value == null ? '' : value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]))
      const moneyValue = value => value == null || value === '' ? '' : Number(value).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      const dateValue = value => {
        if (!value) return ''
        const date = new Date(value + (String(value).length === 10 ? 'T00:00:00' : ''))
        return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-PH')
      }
      const fundClusters = [...new Set(rows.map(row => row.items?.fund_cluster).filter(Boolean))]
      const fundCluster = fundClusters.length === 1 ? fundClusters[0] : ''
      const body = rows.map(row => {
        const item = row.items || {}
        const qty = Number(item.quantity || 1)
        const unitCost = Number(item.cost || 0)
        const totalCost = unitCost * qty
        const disposal = row.disposal_method || ''
        const cells = [
          dateValue(item.acquisition_date),
          (item.article || '') + (item.description ? ' — ' + item.description : ''),
          item.property_number || '',
          qty || '',
          moneyValue(unitCost),
          moneyValue(totalCost),
          isPpe ? moneyValue(item.accumulated_depreciation) : null,
          moneyValue(item.accumulated_impairment_losses),
          moneyValue(item.carrying_amount),
          row.remarks || ''
        ]
        const disposalCells = [
          disposal === 'Sale' ? moneyValue(row.disposal_amount) : '',
          disposal === 'Transfer to Another Agency' ? (row.other_details || 'X') : '',
          disposal === 'Destruction' ? 'X' : '',
          disposal === 'Others' ? (row.other_details || 'X') : '',
          disposal ? moneyValue(totalCost) : '',
          moneyValue(row.appraised_value),
          row.or_number || '',
          moneyValue(row.sale_amount)
        ]
        const finalCells = cells.filter(value => value !== null).concat(disposalCells)
        return '<tr>' + finalCells.map((value, index) => {
          const yellow = index < (isPpe ? 10 : 9) ? ' class="inventory-cell"' : ''
          return '<td' + yellow + '>' + escape(value) + '</td>'
        }).join('') + '</tr>'
      }).join('')
      const inventoryHeaders = isPpe
        ? ['Date Acquired', 'Particular / Articles', 'Property No.', 'Qty', 'Unit Cost', 'Total Cost', 'Accumulated Depreciation', 'Accumulated Impairment Losses', 'Carrying Amount', 'Remarks']
        : ['Date Acquired', 'Particular / Articles', 'Semi-expendable Property No.', 'Qty', 'Unit Cost', 'Total Cost', 'Accumulated Impairment Losses', 'Carrying Amount', 'Remarks']
      const disposalHeaders = ['Sale', 'Transfer', 'Destruction', 'Others (Specify)', 'Total', 'Appraised Value', 'OR No.', 'Amount']
      const colCount = isPpe ? 18 : 17
      const title = isPpe
        ? 'INVENTORY AND INSPECTION REPORT OF UNSERVICEABLE PROPERTY, PLANT, AND EQUIPMENT'
        : 'INVENTORY AND INSPECTION REPORT OF UNSERVICEABLE SEMI-EXPENDABLE PROPERTY'
      const win = window.open('', '_blank')
      if (!win) return
      const inventoryHeaderHtml = inventoryHeaders.map(header => '<th>' + escape(header) + '</th>').join('')
      const firstRow = '<tr><th colspan="' + inventoryHeaders.length + '">INVENTORY</th><th colspan="8">INSPECTION and DISPOSAL</th></tr>'
      const secondRow = '<tr>' + inventoryHeaderHtml + '<th colspan="5">DISPOSAL</th><th rowspan="1">Appraised Value</th><th colspan="2">RECORD OF SALES</th></tr>'
      const columnNumbers = isPpe ? Array.from({ length: 18 }, (_, index) => index + 1) : [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]\n      const thirdRow = '<tr>' + columnNumbers.map(number => '<th>' + number + '</th>').join('') + '</tr>'
      const blankRows = rows.length ? '' : '<tr>' + Array.from({ length: colCount }, () => '<td class="inventory-cell">&nbsp;</td>').join('') + '</tr>'
      const printedRows = body || blankRows
      const dateText = new Date().toLocaleDateString('en-PH')
      win.document.write('<!doctype html><html><head><meta charset="utf-8"><title>' + escape(title) + '</title><style>@page{size:landscape;margin:8mm}*{box-sizing:border-box}body{font-family:"Times New Roman",serif;color:#000;margin:0;font-size:8px}h1{font-size:12px;text-align:center;margin:0 0 4px;font-weight:bold}.asof{text-align:center;margin:0 0 7px}.topline{display:flex;justify-content:space-between;border-top:5px solid #d9b52b;border-bottom:5px solid #d9b52b;padding:3px 2px;margin-bottom:4px;font-size:8px}.officer{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:12px;text-align:center;margin:4px 0 12px}.officer div{border-bottom:1px solid #111;height:13px}.officer small{display:block;font-style:italic;font-size:8px;margin-top:2px}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7px}th,td{border:1px solid #111;text-align:center;vertical-align:middle;padding:3px 2px;overflow-wrap:anywhere}thead th{font-weight:normal}thead tr:first-child th{font-weight:bold;font-size:8px;height:18px}thead tr:nth-child(2) th{height:32px}thead tr:nth-child(3) th{height:15px}.inventory-cell{background:#e7c43b}.data-row td{height:20px}.footer{display:grid;grid-template-columns:2fr 1.15fr 1.15fr;border:1px solid #111;border-top:0;min-height:145px}.request{border-right:1px solid #111;display:flex;flex-direction:column}.request-text{text-align:center;padding:25px 12px 16px;flex:1}.request-sign{background:#e7c43b;display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px 8px;text-align:center;min-height:72px}.request-sign .line{border-bottom:1px solid #111;width:40%;height:18px;margin:0 auto 4px}.designation{display:grid;grid-template-columns:1fr 1fr;text-align:center;padding:8px 4px}.cert{padding:10px 7px;display:flex;flex-direction:column;justify-content:space-between;line-height:1.25}.cert:not(:last-child){border-right:1px solid #111}.cert p{margin:0;text-align:left}.sigline{border-bottom:1px solid #111;width:65%;height:20px;margin:14px 0 3px}.siglabel{text-align:left}.witness .sigline{margin-top:42px}.annex{text-align:right;font-weight:bold;margin-bottom:3px}.no-data{text-align:center;height:22px}@media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body>' +
        (!isPpe ? '<div class="annex">Annex A.10</div>' : '') +
        '<h1>' + escape(title) + '</h1><div class="asof">As of ____________________</div>' +
        '<div class="topline"><span>Entity Name: NUEVA VIZCAYA STATE UNIVERSITY</span><span>Fund Cluster: ' + escape(fundCluster) + '</span></div>' +
        '<div class="officer"><div><small>(Name of Accountable Officer)</small></div><div><small>(Designation)</small></div><div><small>(Station)</small></div></div>' +
        '<table><thead>' + firstRow + secondRow + thirdRow + '</thead><tbody>' + printedRows + '</tbody></table>' +
        '<div class="footer"><div class="request"><div class="request-text">I HEREBY request inspection and disposition, pursuant to Section 79 of PD 1445, of the property enumerated above.</div><div class="request-sign"><div>Requested by:<div class="line"></div>(Signature over Printed Name of Accountable Officer)</div><div>Approved by:<div class="line"></div>(Signature over Printed Name of Authorized Official)</div></div><div class="designation"><div>(Designation of Accountable Officer)</div><div>(Designation of Authorized Official)</div></div></div>' +
        '<div class="cert"><p>I CERTIFY that I have inspected each and every article enumerated in this report, and that the disposition made thereof was, in my judgment, the best for the public interest.</p><div><div class="sigline"></div><div class="siglabel">(Signature over Printed Name of Inspection Officer)</div></div></div>' +
        '<div class="cert witness"><p>I CERTIFY that I have witnessed the disposition of the articles enumerated on this report this ____ day of ____________.</p><div><div class="sigline"></div><div class="siglabel">(Signature over Printed Name of Witness)</div></div></div></div>' +
        '<script>window.onload=function(){window.print()}<\\/script></body></html>')
      win.document.close()
    }
  }
}
</script>

<style scoped>
.inspection-table {
  width: 100%;
  min-width: 1100px;
  table-layout: auto;
}

.inspection-table th,
.inspection-table td {
  white-space: normal;
  vertical-align: middle;
}

.inspection-table th:nth-child(1),
.inspection-table td:nth-child(1),
.inspection-table th:nth-child(3),
.inspection-table td:nth-child(3),
.inspection-table th:nth-child(4),
.inspection-table td:nth-child(4),
.inspection-table th:nth-child(5),
.inspection-table td:nth-child(5),
.inspection-table th:nth-child(7),
.inspection-table td:nth-child(7),
.inspection-table th:nth-child(8),
.inspection-table td:nth-child(8) {
  white-space: nowrap;
}

.modal-backdrop-custom{position:fixed;inset:0;z-index:1060;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:1rem}
.inspection-dialog{width:min(760px,100%);max-height:90vh;overflow:auto;box-shadow:0 1rem 3rem rgba(0,0,0,.2)}
</style>
