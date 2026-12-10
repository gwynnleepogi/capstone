<template>
  <section class="inspection-panel">
    <div class="row g-3">
      <div class="col-md-4"><div class="card h-100"><div class="card-body d-flex flex-column">
        <h6>1. Add Existing Unserviceable Properties</h6>
        <p class="small text-muted">Select returned unserviceable properties to add to the inspection list.</p>
        <button class="btn btn-success btn-sm mt-auto align-self-start" type="button" @click="openAddProperties"><i class="bi bi-plus-lg me-1"></i> Add Properties</button>
      </div></div></div>
      <div class="col-md-4"><div class="card h-100"><div class="card-body d-flex flex-column">
        <h6>2. Export Reports</h6>
        <p class="small text-muted">Download the inspection and disposal reports.</p>
        <button class="btn btn-outline-primary btn-sm mt-auto align-self-start" type="button" @click="showExportModal = true"><i class="bi bi-file-earmark-excel me-1"></i> Open Export Reports</button>
      </div></div></div>
      <div class="col-md-4"><div class="card h-100"><div class="card-body d-flex flex-column">
        <h6>3. Inspection Records</h6>
        <p class="small text-muted">Search, review, and update inspection and disposal records.</p>
        <button class="btn btn-outline-primary btn-sm mt-auto align-self-start" type="button" @click="openInspectionRecords"><i class="bi bi-clipboard-check me-1"></i> View Inspection Records</button>
      </div></div></div>
    </div>

    <div v-if="showExportModal" class="modal-backdrop-custom" @click.self="showExportModal = false">
      <div class="inspection-dialog card export-dialog">
        <div class="card-header bg-white d-flex justify-content-between align-items-center">
          <div><strong>Export Reports</strong><div class="small text-muted">Choose the report you want to download.</div></div>
          <button class="btn-close" type="button" aria-label="Close" @click="showExportModal = false"></button>
        </div>
        <div class="card-body d-flex flex-wrap gap-2">
          <button class="btn btn-outline-primary" type="button" @click="downloadExcel('PPE')"><i class="bi bi-file-earmark-excel me-1"></i> Download PPE Excel</button>
          <button class="btn btn-outline-primary" type="button" @click="downloadExcel('Semi-Expendable')"><i class="bi bi-file-earmark-excel me-1"></i> Download Semi-Expendable Excel</button>
        </div>
      </div>
    </div>

    <div v-if="showRecordsModal" class="modal-backdrop-custom" @click.self="showRecordsModal = false">
      <div class="inspection-dialog card inspection-records-dialog">
      <div class="card-header bg-white d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h6 class="mb-1">Inspection Records</h6>
          <div class="small text-muted">Review properties and update their inspection result and disposal decision.</div>
        </div>
        <span class="badge bg-secondary">{{ total.toLocaleString() }} {{ total === 1 ? 'record' : 'records' }}</span>
      </div>
      <div class="card-body border-bottom">
        <div class="row g-2 align-items-end">
          <div class="col-md-6">
            <label class="form-label small mb-1">Search properties</label>
            <input v-model.trim="searchInput" class="form-control form-control-sm" placeholder="Property No., article, or description" @keyup.enter="searchRecords">
          </div>
          <div class="col-auto">
            <button class="btn btn-primary btn-sm" type="button" @click="searchRecords">Search</button>
            <button class="btn btn-outline-secondary btn-sm ms-1" type="button" @click="clearSearch">Clear</button>
          </div>
          <div class="col-auto ms-md-auto">
            <label class="form-label small mb-1">Rows per page</label>
            <select v-model.number="pageSize" class="form-select form-select-sm" @change="changePageSize">
              <option :value="25">25</option><option :value="50">50</option><option :value="100">100</option>
            </select>
          </div>
        </div>
      </div>
      <div v-if="loading" class="card-body text-muted text-center py-4">Loading inspection records...</div>
      <div v-else class="table-responsive">
        <table class="table table-hover align-middle mb-0 inspection-table">
          <thead class="table-light">
            <tr>
              <th>Property No.</th>
              <th>Description</th>
              <th>Classification</th>
              <th>Cost</th>
              <th>Source</th>
              <th>Disposal Method</th>
              <th>Status</th>
              <th class="text-end">Action</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="record in records" :key="record.id">
              <td class="fw-semibold text-nowrap">{{ record.items?.property_number || '-' }}</td>
              <td class="inspection-description">{{ record.items?.description || record.items?.article || '-' }}</td>
              <td><span class="badge bg-light text-dark border">{{ record.property_classification || classify(record.items) }}</span></td>
              <td class="text-nowrap">{{ money(record.items?.cost) }}</td>
              <td>{{ record.source === 'Return' ? 'Return' : 'Admin Added' }}</td>
              <td>{{ record.disposal_method || 'Pending' }}<div v-if="record.other_details" class="small text-muted">{{ record.other_details }}</div></td>
              <td><span class="badge" :class="record.status === 'Disposed' ? 'bg-success' : record.status === 'For Disposal' ? 'bg-warning text-dark' : 'bg-secondary'">{{ record.status }}</span></td>
              <td class="text-end">
                <button class="btn btn-sm btn-outline-primary text-nowrap" type="button" @click="edit(record)">
                  <i class="bi bi-pencil-square me-1"></i> Update
                </button>
              </td>
            </tr>
            <tr v-if="!records.length"><td colspan="8" class="text-center text-muted py-5">No matching inspection records found.</td></tr>
          </tbody>
        </table>
      </div>
      <div v-if="!loading" class="card-footer bg-white d-flex justify-content-between align-items-center flex-wrap gap-2">
        <small class="text-muted">Showing {{ total ? ((page - 1) * pageSize + 1).toLocaleString() : 0 }}–{{ Math.min(page * pageSize, total).toLocaleString() }} of {{ total.toLocaleString() }} records</small>
        <div class="d-flex align-items-center gap-2">
          <button class="btn btn-outline-secondary btn-sm" type="button" :disabled="page <= 1" @click="goToPage(page - 1)">Previous</button>
          <span class="small text-muted">Page {{ page }} of {{ totalPages }}</span>
          <button class="btn btn-outline-secondary btn-sm" type="button" :disabled="page >= totalPages" @click="goToPage(page + 1)">Next</button>
        </div>
      </div>
      </div>
    </div>



    <div v-if="showAddPropertiesModal" class="modal-backdrop-custom add-properties-backdrop" @click.self="showAddPropertiesModal = false">
      <div class="inspection-dialog card add-properties-dialog">
        <div class="card-header bg-white d-flex justify-content-between align-items-center">
          <div>
            <strong>Add Existing Unserviceable Properties</strong>
            <div class="small text-muted">Select one or more properties to include in the inspection list.</div>
          </div>
          <button class="btn-close" type="button" aria-label="Close" @click="showAddPropertiesModal = false"></button>
        </div>
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-muted">Only existing unserviceable inventory records can be added.</span>
            <span class="badge bg-secondary">{{ selectedItemIds.length }} selected</span>
          </div>
          <div class="inspection-property-checklist">
            <label v-for="item in availableItems" :key="item.id" class="inspection-property-option">
              <input v-model="selectedItemIds" class="form-check-input" type="checkbox" :value="String(item.id)">
              <span class="inspection-property-option-text">
                <strong>{{ item.property_number || 'No property number' }}</strong>
                <span>{{ item.description || item.article || 'Property' }}</span>
              </span>
            </label>
            <div v-if="!availableItems.length" class="text-muted text-center small py-4">No returned unserviceable properties available.</div>
          </div>
        </div>
        <div class="card-footer bg-white d-flex justify-content-end gap-2">
          <button class="btn btn-secondary" type="button" @click="showAddPropertiesModal = false">Cancel</button>
          <button class="btn btn-success" type="button" :disabled="!selectedItemIds.length || saving" @click="addProperties">
            {{ saving ? 'Adding...' : 'Add Selected Properties' }}
          </button>
        </div>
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
              <div class="col-md-6"><label class="form-label">Disposal Method</label><select v-model="form.disposal_method" class="form-select"><option value="">Select method</option><option>Sale</option><option>Transfer to Another Agency</option><option>Destruction</option><option>Others</option></select></div>
              <div class="col-md-6"><label class="form-label">Status</label><input class="form-control" :value="form.disposal_method ? 'Disposed' : 'For Inspection'" readonly><div class="form-text">Status updates automatically when a disposal method is selected.</div></div>
              <div class="col-md-6"><label class="form-label">{{ form.disposal_method === 'Transfer to Another Agency' ? 'Receiving Agency / Entity' : 'Details (if applicable)' }}</label><input v-model.trim="form.other_details" class="form-control" maxlength="500" :placeholder="form.disposal_method === 'Transfer to Another Agency' ? 'Enter receiving agency/entity' : 'Specify details'"></div>
              <div class="col-md-6"><label class="form-label">Disposal Date</label><input v-model="form.disposal_date" type="date" class="form-control" :disabled="!form.disposal_method" :required="!!form.disposal_method"></div>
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
      total: 0,
      totalProperties: 0,
      forInspection: 0,
      disposed: 0,
      page: 1,
      pageSize: 25,
      searchInput: '',
      search: '',
      availableItems: [],
      selectedItemIds: [],
      showAddPropertiesModal: false,
      showExportModal: false,
      showRecordsModal: false,
      editing: null,
      form: { inspection_date: '', disposal_date: '', disposal_method: '', other_details: '', remarks: '' },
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
  computed: {
    totalPages() { return Math.max(1, Math.ceil(this.total / this.pageSize)) }
  },
  methods: {
    openAddProperties() {
      this.showAddPropertiesModal = true
      if (!this.availableItems.length) this.load()
    },
    openInspectionRecords() {
      this.showRecordsModal = true
      this.load()
    },
    async load() {
      this.loading = true
      try {
        const [recordsResponse, itemsResponse] = await Promise.all([
          fetch('/api/property-inspections?page=' + this.page + '&pageSize=' + this.pageSize + '&search=' + encodeURIComponent(this.search)),
          fetch('/api/property-inspections/available')
        ])
        const records = await recordsResponse.json()
        const items = await itemsResponse.json()
        if (!recordsResponse.ok) throw new Error(records.error || 'Unable to load inspection records.')
        if (!itemsResponse.ok) throw new Error(items.error || 'Unable to load available properties.')
        this.records = records.records || []
        this.total = records.total || 0
        this.totalProperties = records.totalProperties || 0
        this.forInspection = records.forInspection || 0
        this.disposed = records.disposed || 0
        this.availableItems = items
      } catch (error) {
        window.dispatchEvent(new CustomEvent('show-toast', { detail: error.message }))
      } finally { this.loading = false }
    },
    searchRecords() { this.search = this.searchInput; this.page = 1; this.load() },
    clearSearch() { this.searchInput = ''; this.search = ''; this.page = 1; this.load() },
    goToPage(page) { this.page = page; this.load() },
    changePageSize() { this.page = 1; this.load() },
    classify(item) { return Number(item?.cost || 0) >= 50000 ? 'PPE' : 'Semi-Expendable' },
    money(value) { return Number(value || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' }) },
    async addProperties() {
      this.saving = true
      try {
        const response = await fetch('/api/property-inspections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_ids: this.selectedItemIds }) })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Unable to add selected properties.')
        this.selectedItemIds = []
        this.showAddPropertiesModal = false
        await this.load()
        window.dispatchEvent(new CustomEvent('show-toast', { detail: `${data.added || 0} properties added to the inspection list.` }))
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
    async downloadExcel(group) {
      const { default: ExcelJS } = await import('exceljs')
      const isPpe = group === 'PPE'
      const rows = []
      const seenItemIds = new Set()
      let exportRecords = []
      const firstPageResponse = await fetch('/api/property-inspections?page=1&pageSize=100')
      const firstPageData = await firstPageResponse.json()
      if (!firstPageResponse.ok) throw new Error(firstPageData.error || 'Unable to load inspection records for export.')
      exportRecords = firstPageData.records || []
      const exportPages = Math.ceil((firstPageData.total || 0) / 100)
      for (let page = 2; page <= exportPages; page++) {
        const pageResponse = await fetch('/api/property-inspections?page=' + page + '&pageSize=100')
        const pageData = await pageResponse.json()
        if (!pageResponse.ok) throw new Error(pageData.error || 'Unable to load inspection records for export.')
        exportRecords = exportRecords.concat(pageData.records || [])
      }
      exportRecords.forEach(record => {
        const itemId = String(record.item_id || record.items?.id || '')
        if (this.classify(record.items) === group && itemId && !seenItemIds.has(itemId)) {
          seenItemIds.add(itemId)
          rows.push(record)
        }
      })
      const inventoryHeaders = isPpe
        ? ['Date Acquired', 'Particular / Articles', 'Property No.', 'Qty', 'Unit Cost', 'Total Cost', 'Accumulated Depreciation', 'Accumulated Impairment Losses', 'Carrying Amount', 'Remarks']
        : ['Date Acquired', 'Particular / Articles', 'Semi-expendable Property No.', 'Qty', 'Unit Cost', 'Total Cost', 'Accumulated Impairment Losses', 'Carrying Amount', 'Remarks']
      const disposalHeaders = ['Sale', 'Transfer', 'Destruction', 'Others (Specify)', 'Total', 'Appraised Value', 'OR No.', 'Amount']
      const inventoryCount = inventoryHeaders.length
      const colCount = inventoryCount + disposalHeaders.length
      const title = isPpe ? 'INVENTORY AND INSPECTION REPORT OF UNSERVICEABLE PROPERTY, PLANT, AND EQUIPMENT' : 'INVENTORY AND INSPECTION REPORT OF UNSERVICEABLE SEMI-EXPENDABLE PROPERTY'
      const workbook = new ExcelJS.Workbook()
      workbook.creator = 'NVSU Property Management System'
      const sheet = workbook.addWorksheet(isPpe ? 'PPE IIRUP' : 'Semi-Expendable IIRUP')
      sheet.columns = Array.from({ length: colCount }, (_, index) => ({ width: index === 1 ? 30 : 13 }))
      sheet.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1, margins: { left: 0.2, right: 0.2, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 } }
      const border = { style: 'thin', color: { argb: 'FF000000' } }
      const borders = { top: border, bottom: border, left: border, right: border }
      const center = { vertical: 'middle', horizontal: 'center', wrapText: true }
      const mergeText = (row, first, last, value) => { if (last > first) sheet.mergeCells(row, first, row, last); sheet.getCell(row, first).value = value; sheet.getCell(row, first).alignment = center }
      mergeText(1, 1, colCount, title)
      sheet.getCell(1, 1).font = { name: 'Times New Roman', size: 14, bold: true }
      mergeText(2, 1, colCount, 'As of ____________________')
      mergeText(3, 1, Math.ceil(colCount / 2), 'Entity Name: NUEVA VIZCAYA STATE UNIVERSITY')
      const clusters = [...new Set(rows.map(row => row.items && row.items.fund_cluster).filter(Boolean))]
      mergeText(3, Math.ceil(colCount / 2) + 1, colCount, 'Fund Cluster: ' + clusters.join(', '))
      mergeText(4, 1, Math.ceil(colCount / 3), '________________________\n(Name of Accountable Officer)')
      mergeText(4, Math.ceil(colCount / 3) + 1, Math.ceil(colCount * 2 / 3), '________________________\n(Designation)')
      mergeText(4, Math.ceil(colCount * 2 / 3) + 1, colCount, '________________________\n(Station)')
      mergeText(5, 1, inventoryCount, 'INVENTORY')
      mergeText(5, inventoryCount + 1, colCount, 'INSPECTION AND DISPOSAL')
      mergeText(6, inventoryCount + 1, inventoryCount + 5, 'DISPOSAL')
      sheet.mergeCells(6, inventoryCount + 7, 6, inventoryCount + 8)
      sheet.getCell(6, inventoryCount + 6).value = 'Appraised Value'
      sheet.getCell(6, inventoryCount + 7).value = 'RECORD OF SALES'
      inventoryHeaders.forEach((value, index) => { sheet.getCell(6, index + 1).value = value; sheet.mergeCells(6, index + 1, 7, index + 1) })
      disposalHeaders.forEach((value, index) => { sheet.getCell(7, inventoryCount + index + 1).value = value })
      rows.forEach(record => {
        const item = record.items || {}
        const qty = 1
        const cost = Number(item.cost || 0)
        const disposal = record.disposal_method || ''
        const inventory = [item.acquisition_date ? new Date(item.acquisition_date + 'T00:00:00') : '', (item.article || '') + (item.description ? ' — ' + item.description : ''), item.property_number || '', qty, cost, cost * qty]
        if (isPpe) inventory.push(item.accumulated_depreciation == null ? '' : Number(item.accumulated_depreciation))
        inventory.push(item.accumulated_impairment_losses == null ? '' : Number(item.accumulated_impairment_losses), item.carrying_amount == null ? '' : Number(item.carrying_amount), record.remarks || '')
        const disposalData = [disposal === 'Sale' ? Number(record.disposal_amount || 0) : '', disposal === 'Transfer to Another Agency' ? (record.other_details || 'X') : '', disposal === 'Destruction' ? 'X' : '', disposal === 'Others' ? (record.other_details || 'X') : '', disposal ? cost * qty : '', record.appraised_value == null ? '' : Number(record.appraised_value), record.or_number || '', record.sale_amount == null ? '' : Number(record.sale_amount)]
        const row = sheet.addRow(inventory.concat(disposalData))
        row.height = 28
        row.eachCell((cell, col) => { cell.alignment = center; cell.border = borders; if (col <= (isPpe ? 10 : 5)) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7C43B' } }; if (cell.value instanceof Date) cell.numFmt = 'dd/mm/yyyy'; else if (typeof cell.value === 'number') cell.numFmt = cell.col === 4 ? '0' : '#,##0.00' })
      })
      if (!rows.length) { const row = sheet.addRow(Array(colCount).fill('')); row.eachCell((cell, col) => { cell.border = borders; if (col <= (isPpe ? 10 : 5)) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7C43B' } } }) }
      for (let r = 5; r <= 8; r++) { sheet.getRow(r).eachCell({ includeEmpty: true }, cell => { cell.border = borders; cell.alignment = center; cell.font = { name: 'Times New Roman', size: 8, bold: r === 5 } }) }
      const footer = sheet.rowCount + 2
      mergeText(footer, 1, inventoryCount, 'I HEREBY request inspection and disposition, pursuant to Section 79 of PD 1445, of the property enumerated above.')
      mergeText(footer, inventoryCount + 1, inventoryCount + 4, 'I CERTIFY that I have inspected each and every article enumerated in this report, and that the disposition made thereof was, in my judgment, the best for the public interest.')
      mergeText(footer, inventoryCount + 5, colCount, 'I CERTIFY that I have witnessed the disposition of the articles enumerated on this report this ____ day of ____________.')
      sheet.getRow(footer).height = 75
      mergeText(footer + 1, 1, Math.floor(inventoryCount / 2), 'Requested by: ____________________\n(Signature over Printed Name of Accountable Officer)')
      mergeText(footer + 1, Math.floor(inventoryCount / 2) + 1, inventoryCount, 'Approved by: ____________________\n(Signature over Printed Name of Authorized Official)')
      mergeText(footer + 1, inventoryCount + 1, inventoryCount + 4, '________________________\n(Signature over Printed Name of Inspection Officer)')
      mergeText(footer + 1, inventoryCount + 5, colCount, '________________________\n(Signature over Printed Name of Witness)')
      sheet.getRow(footer + 1).height = 55
      sheet.eachRow(row => row.eachCell({ includeEmpty: true }, cell => { if (!cell.font || !cell.font.name) cell.font = { name: 'Times New Roman', size: 8 } }))
      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = (isPpe ? 'IIRUP-PPE-' : 'IIRUP-Semi-Expendable-') + new Date().toISOString().slice(0, 10) + '.xlsx'
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url)
      window.dispatchEvent(new CustomEvent('show-toast', { detail: 'Excel report downloaded.' }))
    }
  }
}
</script>

<style scoped>
.inspection-panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.inspection-property-checklist {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: .5rem;
  max-height: 230px;
  overflow-y: auto;
  padding: .25rem;
}

.inspection-property-option {
  display: flex;
  align-items: flex-start;
  gap: .65rem;
  min-width: 0;
  padding: .7rem;
  border: 1px solid #dee2e6;
  border-radius: .5rem;
  background: #fff;
  cursor: pointer;
  user-select: none;
}

.inspection-property-option:hover {
  border-color: #86b7fe;
  background: #f4f8ff;
}

.inspection-property-option .form-check-input {
  flex: 0 0 auto;
  margin-top: .2rem;
}

.inspection-property-option-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: .15rem;
  font-size: .875rem;
  overflow-wrap: anywhere;
}

.inspection-property-option-text strong {
  color: #212529;
}

.inspection-property-option-text span {
  color: #6c757d;
}

.inspection-empty-options {
  grid-column: 1 / -1;
  padding: 1rem;
  color: #6c757d;
  text-align: center;
  background: #fff;
  border: 1px dashed #ced4da;
  border-radius: .5rem;
}

.inspection-table {
  min-width: 1050px;
}

.inspection-table th {
  padding: .8rem .75rem;
  background: #f8f9fa;
  color: #495057;
  font-size: .78rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .025em;
  white-space: nowrap;
}

.inspection-table td {
  padding: .85rem .75rem;
  vertical-align: middle;
}

.inspection-property-number {
  font-weight: 600;
  white-space: nowrap;
}

.inspection-description {
  min-width: 210px;
  max-width: 310px;
  overflow-wrap: anywhere;
}

.inspection-disposal {
  min-width: 180px;
}

.modal-backdrop-custom{position:fixed;inset:0;z-index:1060;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:1rem}
.inspection-dialog{width:min(760px,100%);max-height:90vh;overflow:auto;box-shadow:0 1rem 3rem rgba(0,0,0,.2)}
.add-properties-backdrop{z-index:1070;background:rgba(0,0,0,.55)}
.add-properties-dialog{width:min(680px,100%);}
.export-dialog{width:min(560px,100%);}
.inspection-records-dialog{width:min(1500px,100%);max-height:94vh;}

@media (max-width: 600px) {
  .inspection-control-grid {
    grid-template-columns: 1fr;
  }
  .inspection-export-card {
    grid-column: auto;
  }
  .inspection-export-actions {
    flex-direction: column;
  }
  .inspection-property-checklist { grid-template-columns: 1fr; }
}
</style>
