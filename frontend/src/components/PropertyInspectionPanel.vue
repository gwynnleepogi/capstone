<template>
  <section class="card mb-4">
    <div class="card-header bg-white d-flex justify-content-end align-items-center flex-wrap gap-2">
      <button class="btn btn-outline-primary btn-sm" type="button" @click="downloadExcel('PPE')">Download PPE Excel</button>
      <button class="btn btn-outline-primary btn-sm" type="button" @click="downloadExcel('Semi-Expendable')">Download Semi-Expendable Excel</button>
    </div>
    <div class="card-body">
      <div class="row g-2 align-items-end mb-3">
        <div class="col-md-8">
          <label class="form-label">Add Existing Unserviceable Properties</label>
          <div class="form-text mb-2">Check the properties you want to add to the inspection list.</div>
          <div class="inspection-property-checklist border rounded p-2">
            <label v-for="item in availableItems" :key="item.id" class="inspection-property-option d-flex align-items-start gap-2 p-2 mb-1 rounded">
              <input v-model="selectedItemIds" class="form-check-input mt-1" type="checkbox" :value="String(item.id)">
              <span>{{ item.property_number || 'No property number' }} — {{ item.description || item.article || 'Property' }}</span>
            </label>
            <div v-if="!availableItems.length" class="text-muted small p-2">No returned unserviceable properties available.</div>
          </div>
        </div>
        <div class="col-md-4">
          <button class="btn btn-success w-100" type="button"  :disabled="!selectedItemIds.length || saving" @click="addProperties">
            Add Selected Properties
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
import ExcelJS from 'exceljs'

export default {
  name: 'PropertyInspectionPanel',
  data() {
    return {
      records: [],
      availableItems: [],
      selectedItemIds: [],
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
    async addProperties() {
      this.saving = true
      try {
        const response = await fetch('/api/property-inspections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_ids: this.selectedItemIds }) })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Unable to add selected properties.')
        this.selectedItemIds = []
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
    async downloadExcel(group) {
      const isPpe = group === 'PPE'
      const rows = []
      const seenItemIds = new Set()
      this.records.forEach(record => {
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
.inspection-property-checklist {
  max-height: 230px;
  overflow-y: auto;
  background: #fff;
}

.inspection-property-option {
  cursor: pointer;
  user-select: none;
}

.inspection-property-option:hover {
  background: #f5f7fa;
}

.inspection-property-option .form-check-input {
  flex: 0 0 auto;
}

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
