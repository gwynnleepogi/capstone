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
      const rows = this.records.filter(row => this.classify(row.items) === group)
      const escape = value => String(value ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]))
      const isPpe = group === 'PPE'
      const headers = isPpe
        ? ['Item No.', 'Inventory Item', 'Description', 'Property No.', 'Date Acquired', 'Qty', 'Unit Cost', 'Total Cost', 'Accumulated Depreciation', 'Book Value', 'Appraised Value', 'Remarks']
        : ['Item No.', 'Inventory Item', 'Description', 'Property No.', 'Date Acquired', 'Qty', 'Unit Cost', 'Total Cost', 'Remarks']
      const body = rows.map((row, index) => {
        const item = row.items || {}
        const qty = Number(item.quantity || 1)
        const cells = [index + 1, item.article || '', item.description || '', item.property_number || '', item.acquisition_date || '', qty, Number(item.cost || 0).toFixed(2), (Number(item.cost || 0) * qty).toFixed(2)]
        if (isPpe) cells.push('', '', '')
        cells.push([row.disposal_method, row.other_details, row.remarks].filter(Boolean).join(' — '))
        return '<tr>' + cells.map(value => '<td>' + escape(value) + '</td>').join('') + '</tr>'
      }).join('')
      const win = window.open('', '_blank')
      if (!win) return
      const title = isPpe ? 'PROPERTY, PLANT AND EQUIPMENT' : 'SEMI-EXPENDABLE PROPERTY'
      win.document.write('<!doctype html><html><head><title>IIRUP - ' + title + '</title><style>@page{size:landscape;margin:12mm}body{font-family:Arial,sans-serif;padding:12px;color:#111}h2,h3,p{text-align:center;margin:4px}.meta{display:flex;justify-content:space-between;margin:18px 0 8px;font-size:11px}.table-wrap{width:100%;overflow:visible}table{width:100%;border-collapse:collapse;margin-top:10px;font-size:9px}th,td{border:1px solid #333;padding:5px;text-align:center;vertical-align:middle}th{font-weight:bold}td:nth-child(2),td:nth-child(3),td:last-child{text-align:left}.signatures{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-top:55px;font-size:11px}.signatures div{text-align:center;border-top:1px solid #222;padding-top:5px}.note{font-size:10px;margin-top:18px}@media print{body{padding:0}}</style></head><body><h3>REPUBLIC OF THE PHILIPPINES</h3><h2>NUEVA VIZCAYA STATE UNIVERSITY</h2><h3>INVENTORY AND INSPECTION REPORT OF UNSERVICEABLE ' + title + '</h3><div class="meta"><span>Entity Name: Nueva Vizcaya State University</span><span>Fund Cluster: __________________</span><span>As of: ' + new Date().toLocaleDateString() + '</span></div><div class="meta"><span>Department/Office: ______________________________</span><span>Sheet No.: __________</span></div><div class="table-wrap"><table><thead><tr>' + headers.map(header => '<th>' + escape(header) + '</th>').join('') + '</tr></thead><tbody>' + (body || '<tr><td colspan="' + headers.length + '">No records</td></tr>') + '</tbody></table></div><p class="note">Disposal decisions are recorded in the inspection and disposal register. Blank accounting valuation fields must be completed by the authorized property/accounting personnel.</p><div class="signatures"><div>Prepared by<br><br>____________________________<br>Property Officer</div><div>Inspected by<br><br>____________________________<br>Inspection Committee</div><div>Approved by<br><br>____________________________<br>Authorized Official</div></div><script>window.onload=()=>window.print()<\\/script></body></html>')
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
