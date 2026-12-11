<template>
  <div>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h2>Acquisitions and Issuance</h2>
        <p class="text-muted">Manage Acquisitions and Issuance</p>
      </div>
      <button class="btn btn-warning" @click="openAddModal">
        <i class="bi bi-plus-lg"></i>
        Add Receipt
      </button>
    </div>
    
    <div class="card">
      <div class="card-header bg-white">
        <div class="row g-2 align-items-center">
          <div class="col-12 col-md">
            <input
              v-model.trim="receiptSearch"
              type="search"
              class="form-control"
              placeholder="Search receipt number, item, issued to..."
              aria-label="Search receipts"
            >
          </div>
          <div class="col-6 col-md-3">
            <select v-model="receiptTypeFilter" class="form-select" aria-label="Filter by receipt type">
              <option value="">All Types</option>
              <option value="PAR">PAR</option>
              <option value="ICS">ICS</option>
            </select>
          </div>
          <div class="col-6 col-md-3">
            <select v-model="receiptStatusFilter" class="form-select" aria-label="Filter by status">
              <option value="">All Statuses</option>
              <option value="Issued">Issued</option>
              <option value="Transferred">Transferred</option>
              <option value="Returned">Returned</option>
            </select>
          </div>
        </div>
      </div>
      <div class="card-body">
        <div class="table-responsive">
          <table class="table table-hover align-middle receipt-list-table">
            <colgroup>
              <col class="receipt-col-number">
              <col class="receipt-col-type">
              <col class="receipt-col-transaction">
              <col class="receipt-col-article">
              <col class="receipt-col-description">
              <col class="receipt-col-issued">
              <col class="receipt-col-date">
              <col class="receipt-col-status">
              <col class="receipt-col-actions">
            </colgroup>
            <thead class="receipt-table-header">
              <tr>
                <th class="sortable" @click="sortReceiptsBy('receipt_number')">
                  <span class="sort-header-content">Receipt Number <i :class="receiptSortIcon('receipt_number')"></i></span>
                </th>
                <th class="sortable" @click="sortReceiptsBy('receipt_type')">
                  <span class="sort-header-content">Type <i :class="receiptSortIcon('receipt_type')"></i></span>
                </th>
                <th>Transaction Type</th>
                <th class="sortable" @click="sortReceiptsBy('article')">
                  <span class="sort-header-content">Article <i :class="receiptSortIcon('article')"></i></span>
                </th>
                <th class="sortable" @click="sortReceiptsBy('description')">
                  <span class="sort-header-content">Description <i :class="receiptSortIcon('description')"></i></span>
                </th>
                <th class="sortable" @click="sortReceiptsBy('issued_to')">
                  <span class="sort-header-content">Issued To <i :class="receiptSortIcon('issued_to')"></i></span>
                </th>
                <th class="sortable" @click="sortReceiptsBy('date_issued')">
                  <span class="sort-header-content">Date Issued <i :class="receiptSortIcon('date_issued')"></i></span>
                </th>
                <th class="sortable" @click="sortReceiptsBy('status')">
                  <span class="sort-header-content">Current Status <i :class="receiptSortIcon('status')"></i></span>
                </th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="receipt in paginatedReceipts" :key="receipt.id">
                <td>{{ receipt.receipt_number || '-' }}</td>
                <td>
                  <span class="badge bg-secondary">{{ receipt.receipt_type || '-' }}</span>
                </td>
                <td><span class="badge bg-success">{{ receipt.transaction_type || 'Acquisition' }}</span></td>
                <td>{{ receipt.batchItemArticles || getReceiptItem(receipt).article || '-' }}</td>
                <td>{{ receipt.batchItemDescriptions || getReceiptItem(receipt).description || '-' }}</td>
                <td>{{ getIssuedToName(receipt) }}</td>
                <td>{{ receipt.date_issued || '-' }}</td>
                <td>
                  <span class="badge" :class="receipt.status === 'Returned' ? 'bg-secondary' : receipt.status === 'Transferred' ? 'bg-warning text-dark' : 'bg-success'">
                    {{ receipt.status || '-' }}
                  </span>
                </td>
                <td>
                  <button class="btn btn-sm btn-outline-success" @click="viewReceiptDetails(receipt)" title="View receipt details">
                    <i class="bi bi-eye me-1"></i> Details
                  </button>
                </td>
              </tr>
              <tr v-if="filteredReceipts.length === 0">
                <td colspan="9" class="text-center text-muted py-4">
                  {{ receipts.length ? 'No receipts match your search or filters.' : 'No receipts found.' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="d-flex flex-column flex-sm-row justify-content-between align-items-center gap-3 mt-3">
          <small class="text-muted">
            Showing {{ paginationStart }} to {{ paginationEnd }} of {{ filteredReceipts.length }} receipts
          </small>
          <nav aria-label="Acquisitions and issuance pagination">
            <ul class="pagination pagination-sm mb-0">
              <li class="page-item" :class="{ disabled: currentPage === 1 }">
                <button type="button" class="page-link" :disabled="currentPage === 1" @click="currentPage--">Previous</button>
              </li>
              <li v-for="page in totalPages" :key="page" class="page-item" :class="{ active: currentPage === page }">
                <button type="button" class="page-link" @click="currentPage = page">{{ page }}</button>
              </li>
              <li class="page-item" :class="{ disabled: currentPage === totalPages }">
                <button type="button" class="page-link" :disabled="currentPage === totalPages" @click="currentPage++">Next</button>
              </li>
            </ul>
          </nav>
        </div>
      </div>
    </div>

    <!-- ADD / EDIT MODAL -->
    <div class="modal fade" id="receiptModal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog modal-lg">
        <div class="modal-content">
          <div class="modal-header bg-success text-white">
            <h5 class="modal-title">{{ editing ? 'Edit Receipt' : 'Add Receipt' }}</h5>
            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
          </div>
          <form @submit.prevent="saveReceipt">
            <div class="modal-body">
              <div v-if="!editing" class="mb-3">
                <label class="form-label">Transaction Type</label>
                <div class="form-control bg-light" aria-readonly="true">Acquisition</div>
                <small class="text-muted">Transfer receipts are generated from approved Property Transfer Requests. Returned properties remain Unserviceable and cannot be reissued.</small>
              </div>
              <!-- EMPLOYEE FIRST -->
              <div v-if="!editing && form.transaction_type === 'Acquisition'" class="mb-3">
                <label class="form-label">Employee</label>
                <div class="position-relative">
                  <input class="form-control" type="search" v-model="employeeSearch" placeholder="Search employee name..." autocomplete="off" required @focus="showEmployeeOptions = true" @input="onReceiptEmployeeSearch" @keydown.esc="showEmployeeOptions = false">
                  <div v-if="showEmployeeOptions" class="list-group position-absolute w-100 shadow" style="z-index:1080;max-height:220px;overflow-y:auto;">
                    <button v-for="name in filteredAssignedEmployeeNames" :key="name" type="button" class="list-group-item list-group-item-action text-start" @mousedown.prevent="selectReceiptEmployee(name)">{{ name }}</button>
                    <div v-if="!filteredAssignedEmployeeNames.length" class="list-group-item text-muted">No matching employees.</div>
                  </div>
                </div>
                <small v-if="form.employee_name" class="text-muted">Selected: {{ form.employee_name }}</small>
              </div>

              <!-- RECEIPT TYPE SECOND -->
              <div v-if="!editing && form.transaction_type === 'Acquisition'" class="mb-3">
                <label class="form-label">Receipt Type</label>
                <select class="form-select" v-model="form.receipt_type" @change="form.item_ids = []" required>
                  <option value="">Select receipt type</option>
                  <option value="PAR">PAR</option>
                  <option value="ICS">ICS</option>
                </select>
                <small class="text-muted">Choose the receipt type before selecting properties. PAR is for items costing ₱50,000 or more; ICS is for items below ₱50,000.</small>
              </div>
              <div v-else-if="editing" class="mb-3">
                <label class="form-label">Receipt Type</label>
                <div class="form-control bg-light" aria-readonly="true">{{ form.receipt_type }}</div>
              </div>

              <!-- ONE RECEIPT NUMBER -->
              <div class="mb-3">
                <label class="form-label">Receipt Creation</label>
                <div v-if="!editing" class="form-text mb-2">One receipt for all selected properties</div>
                <label class="form-label">Receipt Number</label>
                <div class="form-control bg-light" aria-readonly="true">
                  {{ editing ? form.receipt_number : nextReceiptNumber }}
                </div>
              </div>

              <!-- SELECT ITEMS AFTER EMPLOYEE AND TYPE -->
              <div v-if="!editing && form.transaction_type === 'Acquisition'" class="mb-3">
                <label class="form-label">Select Properties to Include</label>
                <input v-model.trim="propertySearch" type="search" class="form-control mb-2" placeholder="Search property number or description..." aria-label="Search properties">
                <div class="border rounded p-2" style="max-height:260px;overflow-y:auto">
                  <label v-for="item in filteredReceiptTypeItems" :key="item.id" class="d-flex gap-2 align-items-start p-2 border-bottom">
                    <input class="form-check-input mt-1" type="checkbox" :value="String(item.id)" v-model="form.item_ids">
                    <span><strong>{{ item.property_number || 'No property number' }}</strong> — {{ item.description || 'Unnamed property' }}<small class="d-block text-muted">₱{{ formatAmount(item.cost) }}</small></span>
                  </label>
                  <div v-if="!form.employee_name || !form.receipt_type || !receiptTypeItems.length" class="text-muted p-2">Choose an employee and receipt type to view eligible properties.</div>
                </div>
                <small class="text-muted d-block mt-2">Selected properties will share one receipt number and print as multiple rows. Each property remains individually trackable for transfers and returns.</small>
                <button type="button" class="btn btn-link btn-sm p-0 mt-1" @click="getItems">Refresh list</button>
              </div>

              <!-- EDIT ITEM DETAILS -->
              <div v-if="editing" class="alert alert-light border">
                <h6 class="fw-bold text-success">Receipt Item</h6>
                <p class="mb-1"><strong>Item:</strong> {{ editingItem.description || '-' }}</p>
                <p class="mb-1"><strong>Property Number:</strong> {{ editingItem.property_number || '-' }}</p>
                <p class="mb-0"><strong>Issued To:</strong> {{ editingIssuedTo || '-' }}</p>
              </div>

              <!-- DATE ISSUED -->
              <div class="mb-3">
                <label class="form-label">Date Issued</label>
                <input type="date" class="form-control" v-model="form.date_issued">
              </div>
              <!-- REMARKS -->
              <div class="mb-3">
                <label class="form-label">Remarks</label>
                <textarea class="form-control" rows="3" v-model="form.remarks"></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="submit" class="btn btn-success" :disabled="saving">
                {{ saving ? 'Saving...' : 'Save Receipt' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>

    <!-- PAR / ICS PRINT DETAILS MODAL -->
    <div class="modal fade" id="receiptPrintDetailsModal" tabindex="-1" aria-labelledby="receiptPrintDetailsModalLabel" aria-hidden="true">
      <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div class="modal-content">
          <form class="receipt-print-details-form" @submit.prevent="confirmPrintReceipt">
            <div class="modal-header">
              <h5 class="modal-title" id="receiptPrintDetailsModalLabel">Complete PAR / ICS Print Details</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
              <p class="text-muted small">Complete the details below before printing. The item information will be filled in automatically.</p>
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label">Fund Cluster</label>
                  <select class="form-select" v-model="receiptPrintForm.fundCluster">
                    <option value="">Select Fund Cluster</option>
                    <option v-if="receiptPrintForm.fundCluster && !fundClusterOptions.includes(receiptPrintForm.fundCluster)" :value="receiptPrintForm.fundCluster">{{ receiptPrintForm.fundCluster }}</option>
                    <option v-for="fc in fundClusterOptions" :key="fc" :value="fc">{{ fc }}</option>
                  </select>
                </div>
                <div class="col-md-6"><label class="form-label">Purpose</label><input class="form-control" v-model.trim="receiptPrintForm.purpose"></div>
                <div class="col-md-6"><label class="form-label">Unit / Office</label><input class="form-control" v-model.trim="receiptPrintForm.unitOffice" placeholder="Defaults to the property record"></div>
                <div class="col-md-6"><label class="form-label">PO No.</label><input class="form-control" v-model.trim="receiptPrintForm.poNumber"></div>
                <div class="col-md-6"><label class="form-label">UACS</label><input class="form-control" v-model.trim="receiptPrintForm.uacs"></div>
                <div class="col-md-6"><label class="form-label">BUR No.</label><input class="form-control" v-model.trim="receiptPrintForm.burNumber"></div>
                <div class="col-md-6"><label class="form-label">IAR No.</label><input class="form-control" v-model.trim="receiptPrintForm.iarNumber"></div>
                
                <div class="col-12"><strong>Received By</strong></div>
                <div class="col-md-6">
                  <label class="form-label">Received By Name <span class="text-danger">*</span></label>
                  <div class="personnel-search">
                    <input v-model="personnelSearch.receiptReceivedBy" class="form-control" type="text" placeholder="Search name" autocomplete="off" required role="combobox" aria-autocomplete="list" :aria-expanded="showPersonnelOptions.receiptReceivedBy" @focus="openPersonnelOptions('receiptReceivedBy', receiptPrintForm.receivedBy)" @input="onPersonnelSearch(receiptPrintForm, 'receiptReceivedBy', 'receivedBy', 'receivedByDesignation')" @keydown.esc="closePersonnelOptions('receiptReceivedBy')" @blur="hidePersonnelOptions('receiptReceivedBy')">
                    <div v-if="showPersonnelOptions.receiptReceivedBy" class="personnel-options" role="listbox">
                      <button v-if="receiptPrintForm.receivedBy && !printablePersonnel.some(person => person.full_name === receiptPrintForm.receivedBy)" type="button" role="option" @mousedown.prevent="selectPersonnel(receiptPrintForm, 'receiptReceivedBy', 'receivedBy', 'receivedByDesignation', receiptPrintForm.receivedBy)">{{ receiptPrintForm.receivedBy }}</button>
                      <button v-for="person in filteredPersonnel('receiptReceivedBy')" :key="person.id" type="button" role="option" @mousedown.prevent="selectPersonnel(receiptPrintForm, 'receiptReceivedBy', 'receivedBy', 'receivedByDesignation', person.full_name)">{{ person.full_name }}</button>
                      <div v-if="!filteredPersonnel('receiptReceivedBy').length && !receiptPrintForm.receivedBy" class="personnel-empty">No matching names.</div>
                    </div>
                  </div>
                </div>
                <div class="col-md-6"><label class="form-label">Title</label><input class="form-control" v-model.trim="receiptPrintForm.receivedByDesignation" :readonly="Boolean(getPersonnelTitle(receiptPrintForm.receivedBy))"></div>
                
                <div class="col-12"><strong>Received From</strong></div>
                <div class="col-md-6">
                  <label class="form-label">Received From Name</label>
                  <div class="personnel-search">
                    <input v-model="personnelSearch.receiptReceivedFrom" class="form-control" type="text" placeholder="Search name" autocomplete="off" role="combobox" aria-autocomplete="list" :aria-expanded="showPersonnelOptions.receiptReceivedFrom" @focus="openPersonnelOptions('receiptReceivedFrom', receiptPrintForm.receivedFrom)" @input="onPersonnelSearch(receiptPrintForm, 'receiptReceivedFrom', 'receivedFrom', 'receivedFromDesignation')" @keydown.esc="closePersonnelOptions('receiptReceivedFrom')" @blur="hidePersonnelOptions('receiptReceivedFrom')">
                    <div v-if="showPersonnelOptions.receiptReceivedFrom" class="personnel-options" role="listbox">
                      <button v-if="receiptPrintForm.receivedFrom && !printablePersonnel.some(person => person.full_name === receiptPrintForm.receivedFrom)" type="button" role="option" @mousedown.prevent="selectPersonnel(receiptPrintForm, 'receiptReceivedFrom', 'receivedFrom', 'receivedFromDesignation', receiptPrintForm.receivedFrom)">{{ receiptPrintForm.receivedFrom }}</button>
                      <button v-for="person in filteredPersonnel('receiptReceivedFrom')" :key="person.id" type="button" role="option" @mousedown.prevent="selectPersonnel(receiptPrintForm, 'receiptReceivedFrom', 'receivedFrom', 'receivedFromDesignation', person.full_name)">{{ person.full_name }}</button>
                      <div v-if="!filteredPersonnel('receiptReceivedFrom').length && !receiptPrintForm.receivedFrom" class="personnel-empty">No matching names.</div>
                    </div>
                  </div>
                </div>
                <div class="col-md-6"><label class="form-label">Title</label><input class="form-control" v-model.trim="receiptPrintForm.receivedFromDesignation" :readonly="Boolean(getPersonnelTitle(receiptPrintForm.receivedFrom))"></div>
                
                <div class="col-md-6">
                  <label class="form-label">Import Signature for Received By</label>
                  <input class="form-control" type="file" accept="image/png,image/jpeg,image/webp" @change="handlePrintSignatureChange($event, 'receivedBy')">
                  <img v-if="signatureImages.receivedBy" :src="signatureImages.receivedBy" alt="Received By signature preview" style="display:block;max-width:220px;max-height:70px;object-fit:contain;margin-top:8px;">
                  <label class="form-label mt-2">Date (optional)</label>
                  <input class="form-control" type="date" v-model="signatureDates.receivedBy">
                </div>
                <div class="col-md-6">
                  <label class="form-label">Import Signature for Received From</label>
                  <input class="form-control" type="file" accept="image/png,image/jpeg,image/webp" @change="handlePrintSignatureChange($event, 'receivedFrom')">
                  <img v-if="signatureImages.receivedFrom" :src="signatureImages.receivedFrom" alt="Received From signature preview" style="display:block;max-width:220px;max-height:70px;object-fit:contain;margin-top:8px;">
                  <label class="form-label mt-2">Date (optional)</label>
                  <input class="form-control" type="date" v-model="signatureDates.receivedFrom">
                </div>
                <div class="col-md-6">
                  <label class="form-label">Paper Size</label>
                  <select class="form-select" v-model="receiptPrintForm.paperSize">
                    <option value="short">Letter / Short (8.5 × 11 in)</option>
                    <option value="long">Long (8.5 × 13 in)</option>
                    <option value="legal">Legal (8.5 × 14 in)</option>
                    <option value="a4">A4 (8.27 × 11.69 in)</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <template v-if="receiptPrintForm.paperSize === 'custom'">
                  <div class="col-md-3"><label class="form-label">Paper Width (in)</label><input class="form-control" type="number" min="1" step="0.1" v-model.number="receiptPrintForm.paperWidth" required></div>
                  <div class="col-md-3"><label class="form-label">Paper Height (in)</label><input class="form-control" type="number" min="1" step="0.1" v-model.number="receiptPrintForm.paperHeight" required></div>
                </template>
              </div>
              <p class="text-muted small mt-3 mb-0">Choose the same paper size in your printer settings.</p>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="submit" class="btn btn-success">Continue to Print</button>
            </div>
          </form>
        </div>
      </div>
    </div>

    <!-- RIS DETAILS MODAL -->
    <div class="modal fade" id="risDetailsModal" tabindex="-1" aria-labelledby="risDetailsModalLabel" aria-hidden="true">
      <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div class="modal-content">
          <form class="receipt-print-details-form" @submit.prevent="confirmPrintRIS">
            <div class="modal-header">
              <h5 class="modal-title" id="risDetailsModalLabel">Complete RIS Details</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
              <p class="text-muted small">Property and employee details will be filled in automatically. Complete the required fields before printing.</p>
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label">Fund Cluster <span class="text-danger">*</span></label>
                  <select class="form-select" v-model="risForm.fundCluster" required>
                    <option value="" disabled>Select Fund Cluster</option>
                    <option v-if="risForm.fundCluster && !fundClusterOptions.includes(risForm.fundCluster)" :value="risForm.fundCluster">{{ risForm.fundCluster }}</option>
                    <option v-for="fc in fundClusterOptions" :key="fc" :value="fc">{{ fc }}</option>
                  </select>
                </div>
                <div class="col-md-6"><label class="form-label">Division</label><input class="form-control" v-model.trim="risForm.division"></div>
                <div class="col-md-6"><label class="form-label">Responsibility Center</label><input class="form-control" v-model.trim="risForm.responsibilityCenter" placeholder="Defaults to the property record"></div>
                <div class="col-12"><label class="form-label">Purpose</label><textarea class="form-control" v-model.trim="risForm.purpose" rows="2"></textarea></div>
                
                <div class="col-md-6">
                  <label class="form-label">Requested By <span class="text-danger">*</span></label>
                  <div class="personnel-search">
                    <input v-model="personnelSearch.risRequestedBy" class="form-control" type="text" placeholder="Search or enter name" autocomplete="off" required role="combobox" aria-autocomplete="list" :aria-expanded="showPersonnelOptions.risRequestedBy" @focus="openPersonnelOptions('risRequestedBy', risForm.requestedBy)" @input="onPersonnelSearch(risForm, 'risRequestedBy', 'requestedBy', 'requestedDesignation')" @keydown.esc="closePersonnelOptions('risRequestedBy')" @blur="hidePersonnelOptions('risRequestedBy')">
                    <div v-if="showPersonnelOptions.risRequestedBy" class="personnel-options" role="listbox">
                      <button v-if="risForm.requestedBy && !printablePersonnel.some(person => person.full_name === risForm.requestedBy)" type="button" role="option" @mousedown.prevent="selectPersonnel(risForm, 'risRequestedBy', 'requestedBy', 'requestedDesignation', risForm.requestedBy)">{{ risForm.requestedBy }}</button>
                      <button v-for="person in filteredPersonnel('risRequestedBy')" :key="person.id" type="button" role="option" @mousedown.prevent="selectPersonnel(risForm, 'risRequestedBy', 'requestedBy', 'requestedDesignation', person.full_name)">{{ person.full_name }}</button>
                      <div v-if="!filteredPersonnel('risRequestedBy').length && !risForm.requestedBy" class="personnel-empty">No matching names.</div>
                    </div>
                  </div>
                </div>
                <div class="col-md-6"><label class="form-label">Requested By Title <span class="text-danger">*</span></label><input class="form-control" v-model.trim="risForm.requestedDesignation" @input="risForm.receivedDesignation = risForm.requestedDesignation" required :readonly="Boolean(getPersonnelTitle(risForm.requestedBy))"></div>
                
                <div class="col-md-6">
                  <label class="form-label">Approved By <span class="text-danger">*</span></label>
                  <div class="personnel-search">
                    <input v-model="personnelSearch.risApprovedBy" class="form-control" type="text" placeholder="Search or enter name" autocomplete="off" required role="combobox" aria-autocomplete="list" :aria-expanded="showPersonnelOptions.risApprovedBy" @focus="openPersonnelOptions('risApprovedBy', risForm.approvedBy)" @input="onPersonnelSearch(risForm, 'risApprovedBy', 'approvedBy', 'approvedDesignation')" @keydown.esc="closePersonnelOptions('risApprovedBy')" @blur="hidePersonnelOptions('risApprovedBy')">
                    <div v-if="showPersonnelOptions.risApprovedBy" class="personnel-options" role="listbox">
                      <button v-if="risForm.approvedBy && !printablePersonnel.some(person => person.full_name === risForm.approvedBy)" type="button" role="option" @mousedown.prevent="selectPersonnel(risForm, 'risApprovedBy', 'approvedBy', 'approvedDesignation', risForm.approvedBy)">{{ risForm.approvedBy }}</button>
                      <button v-for="person in filteredPersonnel('risApprovedBy')" :key="person.id" type="button" role="option" @mousedown.prevent="selectPersonnel(risForm, 'risApprovedBy', 'approvedBy', 'approvedDesignation', person.full_name)">{{ person.full_name }}</button>
                      <div v-if="!filteredPersonnel('risApprovedBy').length && !risForm.approvedBy" class="personnel-empty">No matching names.</div>
                    </div>
                  </div>
                </div>
                <div class="col-md-6"><label class="form-label">Approved By Title <span class="text-danger">*</span></label><input class="form-control" v-model.trim="risForm.approvedDesignation" required :readonly="Boolean(getPersonnelTitle(risForm.approvedBy))"></div>
                
                <div class="col-md-6">
                  <label class="form-label">Issued By <span class="text-danger">*</span></label>
                  <div class="personnel-search">
                    <input v-model="personnelSearch.risIssuedBy" class="form-control" type="text" placeholder="Search or enter name" autocomplete="off" required role="combobox" aria-autocomplete="list" :aria-expanded="showPersonnelOptions.risIssuedBy" @focus="openPersonnelOptions('risIssuedBy', risForm.issuedBy)" @input="onPersonnelSearch(risForm, 'risIssuedBy', 'issuedBy', 'issuedDesignation')" @keydown.esc="closePersonnelOptions('risIssuedBy')" @blur="hidePersonnelOptions('risIssuedBy')">
                    <div v-if="showPersonnelOptions.risIssuedBy" class="personnel-options" role="listbox">
                      <button v-if="risForm.issuedBy && !printablePersonnel.some(person => person.full_name === risForm.issuedBy)" type="button" role="option" @mousedown.prevent="selectPersonnel(risForm, 'risIssuedBy', 'issuedBy', 'issuedDesignation', risForm.issuedBy)">{{ risForm.issuedBy }}</button>
                      <button v-for="person in filteredPersonnel('risIssuedBy')" :key="person.id" type="button" role="option" @mousedown.prevent="selectPersonnel(risForm, 'risIssuedBy', 'issuedBy', 'issuedDesignation', person.full_name)">{{ person.full_name }}</button>
                      <div v-if="!filteredPersonnel('risIssuedBy').length && !risForm.issuedBy" class="personnel-empty">No matching names.</div>
                    </div>
                  </div>
                </div>
                <div class="col-md-6"><label class="form-label">Issued By Title <span class="text-danger">*</span></label><input class="form-control" v-model.trim="risForm.issuedDesignation" required :readonly="Boolean(getPersonnelTitle(risForm.issuedBy))"></div>
                
                <div class="col-md-6">
                  <label class="form-label">Received By <span class="text-danger">*</span></label>
                  <div class="personnel-search">
                    <input v-model="personnelSearch.risReceivedBy" class="form-control" type="text" placeholder="Search or enter name" autocomplete="off" required role="combobox" aria-autocomplete="list" :aria-expanded="showPersonnelOptions.risReceivedBy" @focus="openPersonnelOptions('risReceivedBy', risForm.receivedBy)" @input="onPersonnelSearch(risForm, 'risReceivedBy', 'receivedBy', 'receivedDesignation')" @keydown.esc="closePersonnelOptions('risReceivedBy')" @blur="hidePersonnelOptions('risReceivedBy')">
                    <div v-if="showPersonnelOptions.risReceivedBy" class="personnel-options" role="listbox">
                      <button v-if="risForm.receivedBy && !printablePersonnel.some(person => person.full_name === risForm.receivedBy)" type="button" role="option" @mousedown.prevent="selectPersonnel(risForm, 'risReceivedBy', 'receivedBy', 'receivedDesignation', risForm.receivedBy)">{{ risForm.receivedBy }}</button>
                      <button v-for="person in filteredPersonnel('risReceivedBy')" :key="person.id" type="button" role="option" @mousedown.prevent="selectPersonnel(risForm, 'risReceivedBy', 'receivedBy', 'receivedDesignation', person.full_name)">{{ person.full_name }}</button>
                      <div v-if="!filteredPersonnel('risReceivedBy').length && !risForm.receivedBy" class="personnel-empty">No matching names.</div>
                    </div>
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label">Received By Title <span class="text-danger">*</span></label>
                  <input class="form-control" :value="risForm.requestedDesignation" readonly>
                </div>
                
                <div class="col-md-6">
                  <label class="form-label">Import Signature for Requested By</label>
                  <input class="form-control" type="file" accept="image/png,image/jpeg,image/webp" @change="handlePrintSignatureChange($event, 'requestedBy')">
                  <img v-if="signatureImages.requestedBy" :src="signatureImages.requestedBy" alt="Requested By signature preview" style="display:block;max-width:220px;max-height:70px;object-fit:contain;margin-top:8px;">
                  <label class="form-label mt-2">Date (optional)</label>
                  <input class="form-control" type="date" v-model="signatureDates.requestedBy">
                </div>
                <div class="col-md-6">
                  <label class="form-label">Import Signature for Approved By</label>
                  <input class="form-control" type="file" accept="image/png,image/jpeg,image/webp" @change="handlePrintSignatureChange($event, 'approvedBy')">
                  <img v-if="signatureImages.approvedBy" :src="signatureImages.approvedBy" alt="Approved By signature preview" style="display:block;max-width:220px;max-height:70px;object-fit:contain;margin-top:8px;">
                  <label class="form-label mt-2">Date (optional)</label>
                  <input class="form-control" type="date" v-model="signatureDates.approvedBy">
                </div>
                <div class="col-md-6">
                  <label class="form-label">Import Signature for Issued By</label>
                  <input class="form-control" type="file" accept="image/png,image/jpeg,image/webp" @change="handlePrintSignatureChange($event, 'issuedBy')">
                  <img v-if="signatureImages.issuedBy" :src="signatureImages.issuedBy" alt="Issued By signature preview" style="display:block;max-width:220px;max-height:70px;object-fit:contain;margin-top:8px;">
                  <label class="form-label mt-2">Date (optional)</label>
                  <input class="form-control" type="date" v-model="signatureDates.issuedBy">
                </div>
                <div class="col-md-6">
                  <label class="form-label">Import Signature for Received By</label>
                  <input class="form-control" type="file" accept="image/png,image/jpeg,image/webp" @change="handlePrintSignatureChange($event, 'receivedByRIS')">
                  <img v-if="signatureImages.receivedByRIS" :src="signatureImages.receivedByRIS" alt="Received By signature preview" style="display:block;max-width:220px;max-height:70px;object-fit:contain;margin-top:8px;">
                  <label class="form-label mt-2">Date (optional)</label>
                  <input class="form-control" type="date" v-model="signatureDates.receivedByRIS">
                </div>
                <div class="col-md-6">
                  <label class="form-label">Paper Size</label>
                  <select class="form-select" v-model="risForm.paperSize">
                    <option value="short">Short (8.5 × 11 in)</option>
                    <option value="long">Long (8.5 × 13 in)</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <template v-if="risForm.paperSize === 'custom'">
                  <div class="col-md-3"><label class="form-label">Paper Width (in)</label><input class="form-control" type="number" min="1" step="0.1" v-model.number="risForm.paperWidth" required></div>
                  <div class="col-md-3"><label class="form-label">Paper Height (in)</label><input class="form-control" type="number" min="1" step="0.1" v-model.number="risForm.paperHeight" required></div>
                </template>
              </div>
              <p class="text-muted small mt-3 mb-0">Choose the same paper size in your printer settings.</p>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="submit" class="btn btn-success">Continue to Print</button>
            </div>
          </form>
        </div>
      </div>
    </div>

    <!-- RECEIPT DETAILS MODAL -->
    <div class="modal fade" id="receiptDetailsModal" tabindex="-1" aria-labelledby="receiptDetailsModalLabel" aria-hidden="true">
      <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div class="modal-content">
          <div class="modal-header">
            <h5 id="receiptDetailsModalLabel" class="modal-title">Receipt Details</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div v-if="selectedDetailsReceipt" class="modal-body">
            <dl class="row mb-0">
              <dt class="col-sm-4">Receipt Number</dt><dd class="col-sm-8">{{ selectedDetailsReceipt.receipt_number || '-' }}</dd>
              <dt class="col-sm-4">Type</dt><dd class="col-sm-8">{{ selectedDetailsReceipt.receipt_type || '-' }}</dd>
              <dt class="col-sm-4">Properties Included</dt>
              <dd class="col-sm-8">
                <ol class="mb-0 ps-3">
                  <li v-for="row in (selectedDetailsReceipt.batchItems || [selectedDetailsReceipt])" :key="row.id">
                    {{ getReceiptItem(row).property_number || '-' }} — {{ getReceiptItem(row).description || '-' }}
                  </li>
                </ol>
              </dd>
              <dt class="col-sm-4">Quantity Issued</dt><dd class="col-sm-8">{{ getQuantityIssued(selectedDetailsReceipt) || '-' }}</dd>
              <dt class="col-sm-4">Unit of Measure</dt><dd class="col-sm-8">{{ getReceiptItem(selectedDetailsReceipt).unit || 'PC' }}</dd>
              <dt class="col-sm-4">Issued To</dt><dd class="col-sm-8">{{ getIssuedToName(selectedDetailsReceipt) }}</dd>
              <dt class="col-sm-4">Date Issued</dt><dd class="col-sm-8">{{ selectedDetailsReceipt.date_issued || '-' }}</dd>
              <dt class="col-sm-4">Status</dt><dd class="col-sm-8">{{ selectedDetailsReceipt.status || '-' }}</dd>
              <dt class="col-sm-4">Remarks</dt><dd class="col-sm-8 text-break" style="white-space: pre-wrap;">{{ getReceiptRemarks(selectedDetailsReceipt, '') }}</dd>
            </dl>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
            <button type="button" class="btn btn-outline-warning" @click="editSelectedReceipt"><i class="bi bi-pencil me-1"></i> Edit</button>
            <button type="button" class="btn btn-outline-danger" @click="deleteSelectedReceipt"><i class="bi bi-trash me-1"></i> Delete</button>
            <button v-if="!isReturnedReceipt(selectedDetailsReceipt)" type="button" class="btn btn-outline-success" @click="printSelectedReceipt"><i class="bi bi-printer me-1"></i> {{ selectedDetailsReceipt?.receipt_type === 'ICS' ? 'Print Inventory Custodian Slip' : 'Print Property Acknowledgement Receipt' }}</button>
            <button v-if="!isReturnedReceipt(selectedDetailsReceipt)" type="button" class="btn btn-outline-dark" @click="printSelectedRIS"><i class="bi bi-file-earmark-text me-1"></i> Print Issuance Receipt</button>
            <span v-else class="text-muted small me-auto">Returned receipts cannot be printed.</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { Modal } from 'bootstrap'

export default {
  name: 'PropertyReceipts',
  data() {
    return {
      receipts: [],
      receiptSearch: '',
      employeeSearch: '',
      showEmployeeOptions: false,
      propertySearch: '',
      receiptTypeFilter: '',
      receiptStatusFilter: '',
      receiptSortKey: 'date_issued',
      receiptSortDirection: 'desc',
      currentPage: 1,
      pageSize: 10,
      items: [],
      offices: [],      personnel: [],

      fundClusterOptions: [
        'AF-1', 'AF-2', 'AF-3', 'AF-DBM PS/BID',
        'GF-1', 'GF -2', 'GF-3', 'GF-DBM PS/BID',
        'RF-1', 'RF-2', 'RF-DBM PS/BID',
        'STF-1', 'STF-2', 'STF-3', 'STF-DBM PS/BID',
        'TF-1', 'TF-2', 'TF-3', 'TF-DBM PS/BID',
        'TR-1', 'TR-2', 'TR-DBM PS/BID' 
      ],

      editing: false,
      saving: false,
      signatureImages: { receivedBy: '', receivedFrom: '', requestedBy: '', approvedBy: '', issuedBy: '', receivedByRIS: '' },
      signatureDates: { receivedBy: '', receivedFrom: '', requestedBy: '', approvedBy: '', issuedBy: '', receivedByRIS: '' },
      personnelSearch: {
        receiptReceivedBy: '',
        receiptReceivedFrom: '',
        risRequestedBy: '',
        risApprovedBy: '',
        risIssuedBy: '',
        risReceivedBy: ''
      },
      showPersonnelOptions: {
        receiptReceivedBy: false,
        receiptReceivedFrom: false,
        risRequestedBy: false,
        risApprovedBy: false,
        risIssuedBy: false,
        risReceivedBy: false
      },
      selectedRISReceipt: null,
      selectedPrintReceipt: null,
      selectedDetailsReceipt: null,

      receiptPrintForm: {
        fundCluster: 'TF-2',
        appendix: '71',
        purpose: '',
        unitOffice: '',
        poNumber: '',
        uacs: '',
        burNumber: '',
        iarNumber: '',
        receivedBy: '',
        receivedByDesignation: '',
        receivedFrom: '',
        receivedFromDesignation: '',
        paperSize: 'short',
        paperWidth: 8.5,
        paperHeight: 11
      },

      risForm: {
        fundCluster: '',
        responsibilityCenter: '',
        requestedBy: '',
        requestedDesignation: '',
        approvedBy: '',
        approvedDesignation: '',
        issuedBy: '',
        issuedDesignation: '',
        receivedBy: '',
        receivedDesignation: '',
        paperSize: 'long',
        paperWidth: 8.5,
        paperHeight: 13
      },

      form: {
        id: null,
        item_id: '',
        item_ids: [],
        creation_mode: 'combined',
        employee_name: '',
        transaction_type: 'Acquisition',
        receipt_type: '',
        receipt_number: '',
        date_issued: '',
        remarks: ''
      }
    }
  },

  computed: {
    nextReceiptNumber() {
      let highestNumber = -1

      for (const receipt of this.receipts || []) {
        const match = String(receipt.receipt_number || '').match(/^(\d{5})-(\d{4})$/)
        if (match) {
          const numericValue = Number(match[1]) * 10000 + Number(match[2])
          if (numericValue > highestNumber) highestNumber = numericValue
        }
      }

      const nextNumber = highestNumber + 1
      return String(Math.floor(nextNumber / 10000)).padStart(5, '0') +
        '-' +
        String(nextNumber % 10000).padStart(4, '0')
    },

    currentReceiptRows() {
      const latestByItem = new Map()
      const rowsWithoutItem = []

      const receiptRank = receipt => {
        const date = String(receipt.date_issued || receipt.created_at || '')
        const number = String(receipt.receipt_number || '').match(/^(\d+)-(\d+)$/)
        const sequence = number ? Number(number[1]) * 10000 + Number(number[2]) : Number(receipt.id) || 0
        return { date, sequence }
      }

      for (const receipt of this.receipts || []) {
        const item = this.getReceiptItem(receipt)
        const itemId = receipt.item_id ?? item.id

        if (itemId === null || itemId === undefined || itemId === '') {
          rowsWithoutItem.push(receipt)
          continue
        }

        const key = String(itemId)
        const existing = latestByItem.get(key)
        if (!existing) {
          latestByItem.set(key, receipt)
          continue
        }

        const nextRank = receiptRank(receipt)
        const existingRank = receiptRank(existing)
        if (nextRank.date > existingRank.date ||
          (nextRank.date === existingRank.date && nextRank.sequence > existingRank.sequence)) {
          latestByItem.set(key, receipt)
        }
      }

      return [...latestByItem.values(), ...rowsWithoutItem]
    },

    groupedReceipts() {
      const groups = new Map()

      for (const receipt of this.currentReceiptRows) {
        const key = [
          receipt.receipt_number || receipt.id,
          receipt.receipt_type || '',
          receipt.transaction_type || 'Acquisition',
          this.getIssuedToName(receipt)
        ].join('|')

        if (!groups.has(key)) {
          groups.set(key, { ...receipt, batchItems: [] })
        }
        groups.get(key).batchItems.push(receipt)
      }

      return Array.from(groups.values()).map(group => {
        const statuses = [...new Set(group.batchItems.map(row => row.status || '-'))]
        return {
          ...group,
          status: statuses.length === 1 ? statuses[0] : 'Mixed',
          batchItemArticles: group.batchItems.map(row => this.getReceiptItem(row).article || '-').join('; '),
          batchItemDescriptions: group.batchItems.map(row => this.getReceiptItem(row).description || '-').join('; ')
        }
      })
    },

    filteredReceipts() {
      const search = this.receiptSearch.toLocaleLowerCase()

      return this.groupedReceipts
        .filter(receipt => {
          const rows = receipt.batchItems || [receipt]
          const matchesSearch = !search || [
            receipt.receipt_number,
            receipt.receipt_type,
            receipt.batchItemArticles,
            receipt.batchItemDescriptions,
            this.getIssuedToName(receipt),
            receipt.date_issued,
            ...rows.map(row => row.status || '-'),
            ...rows.map(row => this.getReceiptRemarks(row))
          ].some(value => String(value || '').toLocaleLowerCase().includes(search))
          const matchesType = !this.receiptTypeFilter || receipt.receipt_type === this.receiptTypeFilter
          const matchesStatus = !this.receiptStatusFilter || rows.some(row => (row.status || '-') === this.receiptStatusFilter)

          return matchesSearch && matchesType && matchesStatus
        })
        .slice()
        .sort((first, second) => {
          const firstValue = this.getReceiptSortValue(first, this.receiptSortKey)
          const secondValue = this.getReceiptSortValue(second, this.receiptSortKey)
          const comparison = this.receiptSortKey === 'date_issued'
            ? String(firstValue).localeCompare(String(secondValue))
            : String(firstValue).localeCompare(String(secondValue), undefined, {
                numeric: true,
                sensitivity: 'base'
              })

          return this.receiptSortDirection === 'asc' ? comparison : -comparison
        })
    },

    paginatedReceipts() {
      const start = (this.currentPage - 1) * this.pageSize
      return this.filteredReceipts.slice(start, start + this.pageSize)
    },

    totalPages() {
      return Math.max(1, Math.ceil(this.filteredReceipts.length / this.pageSize))
    },

    paginationStart() {
      return this.filteredReceipts.length ? (this.currentPage - 1) * this.pageSize + 1 : 0
    },

    paginationEnd() {
      return Math.min(this.currentPage * this.pageSize, this.filteredReceipts.length)
    },

    risOfficeOptions() {
      const officeNames = [...new Set(
        (this.offices || [])
          .map(office => String(office.office_name || '').trim())
          .filter(Boolean)
      )]
      return officeNames
        .sort((first, second) => first.localeCompare(second, undefined, { sensitivity: 'base' }))
        .map(officeName => ({ value: officeName, label: officeName }))
    },

    printablePersonnel() {
      return [...this.personnel]
        .filter(person => person.full_name)
        .sort((first, second) =>
          first.full_name.localeCompare(second.full_name, undefined, {
            sensitivity: 'base'
          })
        )
    },

    assignedEmployeeNames() {
      return [...new Set(this.items.filter(item =>
        String(item.status || '').trim().toLowerCase() === 'issued' &&
        String(item.condition || '').trim().toLowerCase() !== 'unserviceable' &&
        String(item.accountable_employee || '').trim()
      ).map(item => String(item.accountable_employee).trim()))].sort((a, b) => a.localeCompare(b))
    },

    assignedReceiptItems() {
      return this.items.filter(item =>
        String(item.status || '').trim().toLowerCase() === 'issued' &&
        String(item.condition || '').trim().toLowerCase() !== 'unserviceable' &&
        String(item.accountable_employee || '').trim() === this.form.employee_name
      )
    },

    receiptTypeItems() {
      if (!this.form.employee_name || !this.form.receipt_type) return []
      return this.assignedReceiptItems.filter(item =>
        this.getReceiptTypeForItem(item) === this.form.receipt_type
      )
    },

    filteredAssignedEmployeeNames() {
      const search = this.employeeSearch.trim().toLowerCase()
      return this.assignedEmployeeNames.filter(name => name.toLowerCase().includes(search))
    },

    filteredReceiptTypeItems() {
      const search = this.propertySearch.trim().toLowerCase()
      return this.receiptTypeItems.filter(item =>
        String(item.property_number || '').toLowerCase().includes(search) ||
        String(item.description || '').toLowerCase().includes(search)
      )
    },

    assignedReceiptItemOptions() {
      return this.assignedReceiptItems.map(item => ({
        value: String(item.id),
        label: `${item.property_number || 'No property number'} - ${item.description || 'Unnamed property'} (${item.accountable_employee || 'No accountable employee'})`
      }))
    },

    selectedAssignedItem() {
      return this.assignedReceiptItems.find(item => String(item.id) === String(this.form.item_ids[0])) || null
    },

    selectedReceiptItem() {
      return this.selectedAssignedItem || {}
    },

    personnelOptions() {
      return this.printablePersonnel.map(person => ({
        value: String(person.id),
        label: person.job_title ? person.full_name + ' — ' + person.job_title : person.full_name
      }))
    },

    editingItem() {
      const receipt = this.receipts.find(receipt => receipt.id === this.form.id)
      return this.getReceiptItem(receipt || {})
    },

    editingIssuedTo() {
      const receipt = this.receipts.find(receipt => receipt.id === this.form.id)
      return this.getIssuedToName(receipt || {})
    }
  },

  mounted() {
    this.getReceipts()
    this.getItems()
    this.getOffices()
    this.getPersonnel()
  },

  beforeUnmount() {  },

  watch: {
    receiptSearch() { this.currentPage = 1 },
    receiptTypeFilter() { this.currentPage = 1 },
    receiptStatusFilter() { this.currentPage = 1 },
    filteredReceipts() {
      if (this.currentPage > this.totalPages) this.currentPage = this.totalPages
    }
  },

  methods: {
    getReceiptSortValue(receipt, key) {
      if (key === 'item') return this.getReceiptItem(receipt).description || ''
      if (key === 'issued_to') return this.getIssuedToName(receipt)
      if (key === 'status') return receipt.status || 'Delivered'
      return receipt[key] || ''
    },

    sortReceiptsBy(key) {
      if (this.receiptSortKey === key) {
        this.receiptSortDirection = this.receiptSortDirection === 'asc' ? 'desc' : 'asc'
        return
      }
      this.receiptSortKey = key
      this.receiptSortDirection = 'asc'
    },

    receiptSortIcon(key) {
      if (this.receiptSortKey !== key) return 'bi bi-arrow-down-up ms-1'
      return this.receiptSortDirection === 'asc' ? 'bi bi-arrow-up ms-1' : 'bi bi-arrow-down ms-1'
    },

    getPersonnelTitle(name) {
      if (!name) return ''
      return this.personnel.find(person => person.full_name === name)?.job_title || ''
    },

    filteredPersonnel(searchKey) {
      const search = this.personnelSearch[searchKey].trim().toLowerCase()
      if (!search) return this.printablePersonnel
      return this.printablePersonnel.filter(person => person.full_name.toLowerCase().includes(search))
    },

    openPersonnelOptions(searchKey, selectedName) {
      if (!this.personnelSearch[searchKey]) {
        this.personnelSearch[searchKey] = selectedName || ''
      }
      this.showPersonnelOptions[searchKey] = true
    },

    onPersonnelSearch(form, searchKey, nameField, titleField) {
      const fullName = this.personnelSearch[searchKey].trim()
      form[nameField] = fullName
      form[titleField] = this.getPersonnelTitle(fullName)
      this.showPersonnelOptions[searchKey] = true
    },

    selectPersonnel(form, searchKey, nameField, titleField, fullName) {
      const personnelTitle = this.getPersonnelTitle(fullName)
      if (personnelTitle) {
        form[titleField] = personnelTitle
      } else if (form[nameField] !== fullName) {
        form[titleField] = ''
      }
      form[nameField] = fullName
      this.personnelSearch[searchKey] = fullName
      this.showPersonnelOptions[searchKey] = false
    },

    closePersonnelOptions(searchKey) {
      this.showPersonnelOptions[searchKey] = false
    },

    hidePersonnelOptions(searchKey) {
      setTimeout(() => {
        this.closePersonnelOptions(searchKey)
      }, 150)
    },

    isReturnedReceipt(receipt) {
      return String(receipt?.status || '').trim().toLowerCase() === 'returned'
    },

    viewReceiptDetails(receipt) {
      this.selectedDetailsReceipt = receipt
      Modal.getOrCreateInstance(document.getElementById('receiptDetailsModal')).show()
    },

    editSelectedReceipt() {
      if (!this.selectedDetailsReceipt) return
      const receipt = this.selectedDetailsReceipt
      Modal.getInstance(document.getElementById('receiptDetailsModal'))?.hide()
      this.editReceipt(receipt)
    },

    deleteSelectedReceipt() {
      if (!this.selectedDetailsReceipt) return
      const id = this.selectedDetailsReceipt.id
      Modal.getInstance(document.getElementById('receiptDetailsModal'))?.hide()
      this.deleteReceipt(id)
    },

    handlePrintSignatureChange(event, signerKey) {
      const file = event.target.files && event.target.files[0]
      this.signatureImages[signerKey] = ''
      if (!file) return

      const allowedTypes = ['image/png', 'image/jpeg', 'image/webp']
      if (!allowedTypes.includes(file.type)) {
        this.showToast('Choose a PNG, JPG, or WEBP signature image')
        event.target.value = ''
        return
      }

      if (file.size > 5 * 1024 * 1024) {
        this.showToast('The signature image must be 5 MB or smaller')
        event.target.value = ''
        return
      }

      const reader = new FileReader()
      reader.onload = () => {
        this.signatureImages[signerKey] = typeof reader.result === 'string' ? reader.result : ''
      }
      reader.onerror = () => {
        this.showToast('Could not read the signature image')
        event.target.value = ''
      }
      reader.readAsDataURL(file)
    },

    printSelectedReceipt() {
      if (!this.selectedDetailsReceipt) return
      if (this.isReturnedReceipt(this.selectedDetailsReceipt)) {
        this.showToast('Returned receipts cannot be printed')
        return
      }
      const receipt = this.selectedDetailsReceipt
      const detailsModal = document.getElementById('receiptDetailsModal')
      const openPrintDetails = () => this.openReceiptPrintModal(receipt)

      if (detailsModal.classList.contains('show')) {
        detailsModal.addEventListener('hidden.bs.modal', openPrintDetails, { once: true })
        Modal.getOrCreateInstance(detailsModal).hide()
      } else {
        openPrintDetails()
      }
    },

    printSelectedRIS() {
      if (!this.selectedDetailsReceipt) return
      if (this.isReturnedReceipt(this.selectedDetailsReceipt)) {
        this.showToast('Returned receipts cannot be printed')
        return
      }
      const receipt = this.selectedDetailsReceipt
      const detailsModal = document.getElementById('receiptDetailsModal')
      const openRISDetails = () => this.openRISModal(receipt)

      if (detailsModal.classList.contains('show')) {
        detailsModal.addEventListener('hidden.bs.modal', openRISDetails, { once: true })
        Modal.getOrCreateInstance(detailsModal).hide()
      } else {
        openRISDetails()
      }
    },

    async getReceipts() {
      try {
        const response = await fetch('/api/receipts')
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Failed to load receipts')
        this.receipts = Array.isArray(data) ? data : data.receipts || []
      } catch (error) {
        console.log(error)
        this.showToast(error.message)
      }
    },

    async getItems() {
      try {
        const response = await fetch('/api/items')
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Failed to load items')
        this.items = Array.isArray(data) ? data : data.items || []
      } catch (error) {
        console.log(error)
      }
    },

    async getOffices() {
      try {
        const response = await fetch('/api/offices')
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Failed to load offices')
        this.offices = Array.isArray(data) ? data : data.offices || []
      } catch (error) {
        console.error('Failed to load offices:', error)
      }
    },

    async getPersonnel() {
      try {
        const response = await fetch('/api/personnel')
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Failed to load personnel')
        this.personnel = Array.isArray(data) ? data : data.personnel || []
      } catch (error) {
        console.log(error)
      }
    },

    onReceiptEmployeeSearch() {
      this.form.employee_name = ''
      this.form.item_ids = []
      this.propertySearch = ''
      this.showEmployeeOptions = true
    },

    selectReceiptEmployee(name) {
      this.form.employee_name = name
      this.form.item_ids = []
      this.propertySearch = ''
      this.employeeSearch = name
      this.showEmployeeOptions = false
    },

    openAddModal() {
      this.editing = false
      this.employeeSearch = ''
      this.showEmployeeOptions = false
      this.propertySearch = ''
      this.form = {
        id: null,
        item_id: '',
        item_ids: [],
        employee_name: '',
        transaction_type: 'Acquisition',
        receipt_type: '',
        receipt_number: '',
        date_issued: new Date().toISOString().split('T')[0],
        remarks: ''
      }
      

      const modal = Modal.getOrCreateInstance(document.getElementById('receiptModal'))
      modal.show()
    },

    editReceipt(receipt) {
      this.editing = true
      this.form = {        id: receipt.id,
        item_id: '',
        receipt_type: this.getReceiptTypeForItem(this.getReceiptItem(receipt)),
        receipt_number: receipt.receipt_number || '',
        date_issued: receipt.date_issued || '',
        remarks: this.getReceiptRemarks(receipt, '')
      }

      this.$nextTick(() => {
        const modalElement = document.getElementById('receiptModal')
        if (modalElement) {
          const modalInstance = Modal.getOrCreateInstance(modalElement)
          modalInstance.show()
        }
      })
    },

    async saveReceipt() {
      this.saving = true
      try {
        let url = '/api/receipts'
        let method = 'POST'

        const receiptItem = this.editing ? this.editingItem : this.selectedReceiptItem
        const receiptType = this.editing ? this.getReceiptTypeForItem(receiptItem) : this.form.receipt_type

        const body = {
          receipt_type: receiptType,
          ...(this.editing ? { receipt_number: this.form.receipt_number } : {}),
          date_issued: this.form.date_issued || null,
          remarks: this.form.remarks || null
        }

        if (this.editing) {
          url = `/api/receipts/${this.form.id}`
          method = 'PUT'
        } else {
          body.transaction_type = 'Acquisition'
          if (!this.form.item_ids.length) throw new Error('Please select at least one property')
          body.item_ids = this.form.item_ids
          const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          })
          const data = await response.json()
          if (!response.ok) throw new Error(data.error || 'Failed to save receipt')
        }

        window.dispatchEvent(new Event('receipts-updated'))
        const modal = Modal.getOrCreateInstance(document.getElementById('receiptModal'))
        modal.hide()

        await this.getReceipts()
        await this.getItems()

        this.showToast(this.editing ? 'Receipt updated successfully' : 'Receipt created successfully')
      } catch (error) {
        console.log(error)
        this.showToast(error.message)
      } finally {
        this.saving = false
      }
    },

    async deleteReceipt(id) {
      const confirmed = confirm('Are you sure you want to delete this receipt?')
      if (!confirmed) return

      try {
        const response = await fetch(`/api/receipts/${id}`, { method: 'DELETE' })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Failed to delete receipt')

        window.dispatchEvent(new Event('receipts-updated'))
        await this.getReceipts()
        await this.getItems()
        this.showToast('Receipt deleted successfully')
      } catch (error) {
        console.log(error)
        this.showToast(error.message)
      }
    },

    getReceiptRemarks(receipt, fallback = '-') {
      if (!receipt) return fallback
      const values = [receipt.remarks, receipt.purpose]

      for (const value of values) {
        if (value !== null && value !== undefined && String(value).trim() !== '' && String(value).trim() !== '-') {
          return String(value).trim()
        }
      }
      return fallback
    },

    getQuantityIssued(receipt) {
      if (!receipt) return 0
      const quantities = [receipt.quantity, receipt.quantity_issued]
      for (const quantity of quantities) {
        const value = Number(quantity)
        if (Number.isFinite(value) && value > 0) return value
      }
      return 0
    },

    getReceiptItem(receipt) {
      if (!receipt) return {}
      if (receipt.items) return Array.isArray(receipt.items) ? receipt.items[0] || {} : receipt.items
      if (receipt.item) return receipt.item
      if (receipt.item_id) return this.items.find(item => item.id === receipt.item_id) || {}
      return {}
    },

    getReceiptTypeForItem(item) {
      const cost = Number(item?.cost ?? item?.unit_cost ?? item?.acquisition_cost ?? item?.unit_price ?? 0)
      return cost >= 50000 ? 'PAR' : 'ICS'
    },

    updateReceiptTypeForSelectedProperty() {
      this.form.receipt_type = this.getReceiptTypeForItem(this.selectedAssignedItem)
    },

    getIssuedToName(receipt) {
      if (!receipt) return '-'
      if (receipt.users?.full_name) return receipt.users.full_name
      if (receipt.issued_to) {
        const person = this.personnel.find(person => person.id === receipt.issued_to)
        return person?.full_name || '-'
      }
      return '-'
    },

    formatAmount(value) {
      const amount = Number(value)
      if (!Number.isFinite(amount)) return '0.00'
      return amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },

    escapeHtml(value) {
      return String(value ?? '-').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character])
    },

    showToast(message) {
      window.dispatchEvent(new CustomEvent('show-toast', { detail: message }))
    },

    openReceiptPrintModal(receipt) {
      this.signatureImages = { receivedBy: '', receivedFrom: '', requestedBy: '', approvedBy: '', issuedBy: '', receivedByRIS: '' }
      this.signatureDates = { receivedBy: '', receivedFrom: '', requestedBy: '', approvedBy: '', issuedBy: '', receivedByRIS: '' }
      const item = this.getReceiptItem(receipt)
      receipt.receipt_type = this.getReceiptTypeForItem(item)
      this.selectedPrintReceipt = { ...receipt, batchItems: this.receipts.filter(row => row.receipt_number === receipt.receipt_number && row.receipt_type === receipt.receipt_type) }

      this.receiptPrintForm = {
        fundCluster: item.fund_cluster || '',
        appendix: receipt.appendix || '71',
        purpose: receipt.remarks || '',
        unitOffice: '',
        poNumber: receipt.po_number || '',
        uacs: receipt.uacs || '',
        burNumber: receipt.bur_number || '',
        iarNumber: receipt.iar_number || '',
        receivedBy: this.getIssuedToName(receipt) === '-' ? '' : this.getIssuedToName(receipt),
        receivedByDesignation: this.getPersonnelTitle(this.getIssuedToName(receipt)) || receipt.received_by_designation || '',
        receivedFrom: receipt.received_from_name || '',
        receivedFromDesignation: this.getPersonnelTitle(receipt.received_from_name) || receipt.received_from_designation || 'Administrative Officer V',
        paperSize: 'short',
        paperWidth: 8.5,
        paperHeight: 11
      }
      this.personnelSearch.receiptReceivedBy = this.receiptPrintForm.receivedBy
      this.personnelSearch.receiptReceivedFrom = this.receiptPrintForm.receivedFrom
      this.showPersonnelOptions.receiptReceivedBy = false
      this.showPersonnelOptions.receiptReceivedFrom = false

      const modal = Modal.getOrCreateInstance(document.getElementById('receiptPrintDetailsModal'))
      modal.show()
    },

    confirmPrintReceipt() {
      if (!this.selectedPrintReceipt) return
      if (!this.receiptPrintForm.receivedBy) {
        this.showToast('Select a name for Received By.')
        return
      }
      if (!this.getPrintPageSize(this.receiptPrintForm)) return

      const printWindow = window.open('', '_blank', 'popup=yes,width=1100,height=900,resizable=yes,scrollbars=yes')
      if (!printWindow) {
        this.showToast('Please allow pop-ups to print the receipt')
        return
      }

      const modalElement = document.getElementById('receiptPrintDetailsModal')
      const print = () => this.printReceipt(this.selectedPrintReceipt, {
        ...this.receiptPrintForm,
        signatureImages: { ...this.signatureImages },
        signatureDates: { ...this.signatureDates }
      }, printWindow)

      modalElement.addEventListener('hidden.bs.modal', print, { once: true })
      Modal.getOrCreateInstance(modalElement).hide()
    },

    openRISModal(receipt) {
      this.signatureImages = { receivedBy: '', receivedFrom: '', requestedBy: '', approvedBy: '', issuedBy: '', receivedByRIS: '' }
      this.signatureDates = { receivedBy: '', receivedFrom: '', requestedBy: '', approvedBy: '', issuedBy: '', receivedByRIS: '' }

      const item = this.getReceiptItem(receipt)
      const assignedPerson = item.accountable_employee || ''
      const requestedBy = assignedPerson || receipt.requested_by_name || ''
      const receivedBy = assignedPerson || requestedBy
      const requestedDesignation = this.getPersonnelTitle(requestedBy) || receipt.requested_by_designation || ''
      const receivedDesignation = this.getPersonnelTitle(receivedBy) || requestedDesignation
      this.selectedRISReceipt = receipt

      this.risForm = {
        fundCluster: item.fund_cluster || '',
        division: receipt.division || '',
        responsibilityCenter: this.getReceiptItem(receipt).responsibility_center || receipt.responsibility_center || '',
        purpose: receipt.purpose || receipt.remarks || '',
        requestedBy,
        requestedDesignation,
        approvedBy: receipt.approved_by_name || '',
        approvedDesignation: this.getPersonnelTitle(receipt.approved_by_name) || receipt.approved_by_designation || '',
        issuedBy: receipt.issued_by_name || '',
        issuedDesignation: this.getPersonnelTitle(receipt.issued_by_name) || receipt.issued_by_designation || '',
        receivedBy,
        receivedDesignation,
        paperSize: 'long',
        paperWidth: 8.5,
        paperHeight: 13
      }
      this.personnelSearch.risRequestedBy = this.risForm.requestedBy
      this.personnelSearch.risApprovedBy = this.risForm.approvedBy
      this.personnelSearch.risIssuedBy = this.risForm.issuedBy
      this.personnelSearch.risReceivedBy = this.risForm.receivedBy
      this.showPersonnelOptions.risRequestedBy = false
      this.showPersonnelOptions.risApprovedBy = false
      this.showPersonnelOptions.risIssuedBy = false
      this.showPersonnelOptions.risReceivedBy = false

      const modal = Modal.getOrCreateInstance(document.getElementById('risDetailsModal'))
      modal.show()
    },

    confirmPrintRIS() {
      if (!this.selectedRISReceipt) return
      if (!this.risForm.requestedBy || !this.risForm.approvedBy || !this.risForm.issuedBy || !this.risForm.receivedBy) {
        this.showToast('Select a name for each RIS signer.')
        return
      }
      if (!this.getPrintPageSize(this.risForm)) return

      const printWindow = window.open('', '_blank', 'popup=yes,width=1100,height=900,resizable=yes,scrollbars=yes')
      if (!printWindow) {
        this.showToast('Please allow pop-ups to print the RIS')
        return
      }

      const modalElement = document.getElementById('risDetailsModal')
      const print = () => this.printRIS(this.selectedRISReceipt, {
        ...this.risForm,
        signatureImages: { ...this.signatureImages },
        signatureDates: { ...this.signatureDates }
      }, printWindow)

      modalElement.addEventListener('hidden.bs.modal', print, { once: true })
      Modal.getOrCreateInstance(modalElement).hide()
    },

    getPrintPageSize(details) {
      if (details.paperSize === 'short') return { width: 8.5, height: 11 }
      if (details.paperSize === 'a4') return { width: 8.27, height: 11.69 }
      if (details.paperSize === 'long') return { width: 8.5, height: 13 }
      if (details.paperSize === 'legal') return { width: 8.5, height: 14 }
      if (details.paperSize !== 'custom') return { width: 8.5, height: 11 }

      const width = Number(details.paperWidth)
      const height = Number(details.paperHeight)
      if (!Number.isFinite(width) || width < 1 || !Number.isFinite(height) || height < 1) {
        this.showToast('Enter a valid custom paper width and height of at least 1 inch.')
        return null
      }
      return { width, height }
    },

    printReceipt(receipt, details = {}, targetWindow = null) {
      const pageSize = this.getPrintPageSize(details)
      if (!pageSize) return

      const item = this.getReceiptItem(receipt)
      const printItems = (receipt.batchItems || [receipt]).map(row => ({
        receipt: row,
        item: this.getReceiptItem(row)
      }))
      const logoUrl = new URL('../assets/LOGO.png', import.meta.url).href

      const receiptType = this.escapeHtml(receipt.receipt_type || 'PAR')
      const receiptNumber = this.escapeHtml(receipt.receipt_number || '-')
      const personnelName = this.escapeHtml(details.receivedBy || this.getIssuedToName(receipt))
      const dateIssued = this.escapeHtml(receipt.date_issued || '-')
      const signatureImageMarkup = key =>
        details.signatureImages?.[key] ? `<img class="receipt-signature-image" src="${this.escapeHtml(details.signatureImages[key])}" alt="Signature">` : ''
      const amount = this.formatAmount(printItems.reduce((sum, row) => sum + Number(row.item.cost || 0) * Number(row.receipt.quantity ?? 1), 0))
      const receiptRowsMarkup = printItems.map((row, index) => {
        const rowItem = row.item
        const rowReceipt = row.receipt
        return `<tr>
          <td class="sn">${this.escapeHtml(rowItem.serial_number || '-')}</td><td class="qty">${this.escapeHtml(rowReceipt.quantity ?? 1)}</td>${receipt.receipt_type === 'ICS' ? `<td class="unit">${this.escapeHtml(rowItem.unit || '-')}</td>` : ''}<td class="article">${this.escapeHtml(rowItem.description || '-')}</td>
          <td class="property">${this.escapeHtml(rowItem.property_number || '-')}</td><td class="model">${this.escapeHtml(rowItem.model_number || '-')}</td>
          <td class="date">${this.escapeHtml(rowItem.acquisition_date || rowItem.date_acquired || '-')}</td><td class="amount">${this.formatAmount(Number(rowItem.cost || 0) * Number(rowReceipt.quantity ?? 1))}</td>
        </tr>`
      }).join('')
      const remarks = this.escapeHtml(details.purpose || receipt.remarks || '-')

      const printWindow = targetWindow || window.open('', '_blank', 'popup=yes,width=1100,height=900,resizable=yes,scrollbars=yes')
      if (!printWindow) {
        this.showToast('Please allow pop-ups to print the receipt')
        return
      }

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>${receiptType} - ${receiptNumber}</title>
          <style>
            @page { size: ${pageSize.width}in ${pageSize.height}in portrait; margin: 0; }
            * { box-sizing: border-box; }
            html, body { width: 100%; height: 100%; margin: 0; padding: 0; }
            body { color: #000; font-family: Arial, Helvetica, sans-serif; font-size: 10px; }
            .page { position: relative; width: ${pageSize.width}in; height: ${pageSize.height}in; min-height: 0; padding: 8mm 13mm; margin: 0; display: block; overflow: hidden; }
            .main-table, .lower-details { flex: 0 0 auto; }
            .print-footer { position: fixed; left: 13mm; right: 13mm; bottom: 8mm; width: auto; margin: 0; padding: 0; page-break-inside: avoid; break-inside: avoid; }
            .signature { page-break-inside: avoid; break-inside: avoid; }
            @media print {
              html, body { width: 100%; height: 100%; margin: 0; padding: 0; }
              .page { position: relative; width: ${pageSize.width}in; height: ${pageSize.height}in; min-height: 0; page-break-after: avoid; break-after: avoid; }\n              .print-footer { position: fixed !important; left: 13mm !important; right: 13mm !important; bottom: 8mm !important; }
              body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
            }
            .header { display: grid; grid-template-columns: 72px minmax(0, 1fr) 90px; align-items: center; min-height: 72px; }
            .logo-box { height: 72px; display: flex; align-items: center; justify-content: center; }
            .logo { width: 58px; height: 58px; object-fit: contain; }
            .header-text { line-height: 1.25; padding: 3px; text-align: center; }
            .header-text p { margin: 1px 0; }
            .header h1 { margin: 1px 0; font-size: 16px; color: #000; font-weight: bold; }
            .header h2 { margin: 1px 0; font-size: 12px; color: #000; font-weight: normal; }
            .header p { margin: 1px 0; font-size: 12px; }
            .appendix { align-self: start; justify-self: end; text-align: right; margin-top: 8px; font-size: 11px; font-weight: bold; white-space: nowrap; }
            .receipt-title { text-align: center; color: #000; font-size: 16px; font-weight: bold; padding: 6px 0; margin: 0; border-bottom: 0; }
            .receipt-title span { color: #000; }
            .receipt-info { display: grid; grid-template-columns: 1fr 1fr; align-items: end; margin: 8px 0 0; padding: 0 0 7px; border-bottom: 1.5px solid #000; font-size: 12px; font-weight: normal; }
            .fund-cluster, .par-number { display: flex; align-items: center; gap: 6px; padding: 4px 6px; min-height: 28px; }
            .fund-cluster span, .par-number span { display: inline-block; flex: 1; padding: 2px 4px; font-weight: normal; min-width: 0; }
            .par-number { display: flex; justify-content: flex-end; align-items: center; gap: 8px; text-align: right; }
            .par-number strong { white-space: nowrap; }
            .par-number span { flex: 0 0 auto; color: #b22222; font-weight: bold; text-align: right; min-width: 0; }
            .main-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 0; }
            .main-table th, .main-table td { border: 0; padding: 4px; vertical-align: middle; overflow-wrap: anywhere; }
            .main-table th.sn, .main-table td.sn { border-right: 0; }
            .main-table th { background: #fff; color: #000; text-align: center; font-size: 11px; font-weight: bold; border-bottom: 0.5px solid #000; }
            .main-table td { height: 35px; font-size: 11px; }
                        .sn { width: 6%; text-align: center; }
            .qty { width: 5%; text-align: center; }
            .unit { width: 7%; text-align: center; }
            .article { width: 30%; text-align: center; }
            .property { width: 15%; text-align: center; }
            .model { width: 13%; text-align: center; }
            .date { width: 14%; text-align: center; }
            .amount { width: 17%; text-align: right; }
            .ics-table .unit { width: 7%; text-align: center; }
            .ics-table .article { width: 23%; }
            .ics-table .property { width: 13%; }
            .ics-table .model { width: 11%; }
            .ics-table .date { width: 13%; }
            .ics-table .amount { width: 12%; }
            .total-row td { height: 28px; font-weight: bold; border-top: 2px double #000; }
            .nothing-follows { text-align: center; font-weight: bold; font-size: 12px; padding: 5px 0 10px; }
            .total-label, .total-amount { color: #b22222; font-weight: bold; }
            .total-label { text-align: right; }
            .total-amount { text-align: right; background: #ffeb3b; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
            .lower-details { display: grid; grid-template-columns: 1fr 1fr; }
            .lower-left, .lower-right { padding: 7px; min-height: 125px; }
            .lower-details p { margin: 0 0 7px; line-height: 1.25; }
            .lower-details strong { color: #000; }
            .print-footer { width: auto; margin: 0; padding: 0; }
            .page-number { margin: 0 2px 5px; text-align: right; font-size: 10px; }
            .signature { display: grid; grid-template-columns: 38% 38%; justify-content: space-between; gap: 12px; min-height: 78px; border-top: 1px solid #000; padding: 5px 0 0; }
            .signature-box { display: flex; flex-direction: column; font-size: 11px; }
            .signature-heading { font-weight: bold; }
            .signature-name { margin-top: 18px; text-align: center; font-weight: bold; }
            .receipt-signature-image { display: block; width: 100%; height: 28px; object-fit: contain; }
            .signature-box.has-signature .signature-name { margin-top: 0; }
            .signature-label, .signature-date { text-align: center; }
            .signature-label { margin-top: 2px; }
            .signature-date { margin-top: 2px; }
            @media print { body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
          
.receipt-table-header th.sortable {
  position: relative;
  padding-right: 1.5rem;
}

.receipt-table-header th.sortable i {
  position: absolute;
  top: 50%;
  right: 0.5rem;
  transform: translateY(-50%);
  margin-left: 0 !important;
}

</style>
        </head>
        <body>
          <div class="page">
            <div class="header">
              <div class="logo-box"><img class="logo" src="${logoUrl}" alt="NVSU Logo"></div>
              <div class="header-text">
                <p>Republic of the Philippines</p>
                <h1>NUEVA VIZCAYA STATE UNIVERSITY</h1>
                <h2>3702 Bambang, Nueva Vizcaya</h2>
              </div>
              <div class="appendix">APPENDIX 71</div>
            </div>
            <div class="receipt-title">
              <span>${receipt.receipt_type === 'ICS' ? 'INVENTORY CUSTODIAN SLIP' : 'PROPERTY ACKNOWLEDGEMENT RECEIPT'}</span>
            </div>
            <div class="receipt-info">
              <div class="fund-cluster"><strong>FUND CLUSTER:</strong> <span>${this.escapeHtml(details.fundCluster || 'TF-2')}</span></div>
              <div class="par-number"><strong>${receiptType} No.</strong> <span>${receiptNumber}</span></div>
            </div>
            <table class="main-table ${receipt.receipt_type === 'ICS' ? 'ics-table' : ''}">
              <thead>
                <tr>
                  <th class="sn">SN</th><th class="qty">Qty.</th>${receipt.receipt_type === 'ICS' ? '<th class="unit">Unit</th>' : ''}<th class="article">Article and Description</th>
                  <th class="property">Property Number</th><th class="model">Model Number</th>
                  <th class="date">Date Acquired</th><th class="amount">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${receiptRowsMarkup}
                <tr class="total-row"><td colspan="${receipt.receipt_type === 'ICS' ? 7 : 6}" class="total-label">Total</td><td class="total-amount">${amount}</td></tr>
              </tbody>
            </table>
            <div class="nothing-follows">NOTHING FOLLOWS</div>
            <div class="lower-details">
              <div class="lower-left">
                <p><strong>UNIT/OFFICE:</strong> ${this.escapeHtml(details.unitOffice || '')}</p>
                <p><strong>PO NO.:</strong> ${this.escapeHtml(details.poNumber || '-')}</p>
                <p><strong>UACS:</strong> ${this.escapeHtml(details.uacs || '-')}</p>
                <p><strong>BUR NO.:</strong> ${this.escapeHtml(details.burNumber || '-')}</p>
                <p><strong>IAR NO.:</strong> ${this.escapeHtml(details.iarNumber || '-')}</p>
              </div>
              <div class="lower-right"><p><strong>PURPOSE:</strong></p><p>${remarks}</p></div>
            </div>
            <div class="print-footer">
              <div class="page-number">Page 1 of 1</div>
              <div class="signature">
                <div class="signature-box${details.signatureImages?.receivedBy ? ' has-signature' : ''}">
                  <div class="signature-heading">RECEIVED BY</div>
                  ${signatureImageMarkup('receivedBy')}
                  <div class="signature-name">${personnelName}</div>
                  <div class="signature-label">${this.escapeHtml(details.receivedByDesignation || '')}</div>
                  <div class="signature-label">Signature over Printed Name</div>
                  <div class="signature-date">${dateIssued}</div>
                </div>
                <div class="signature-box${details.signatureImages?.receivedFrom ? ' has-signature' : ''}">
                  <div class="signature-heading">RECEIVED FROM:</div>
                  ${signatureImageMarkup('receivedFrom')}
                  <div class="signature-name">${this.escapeHtml(details.receivedFrom || '-')}</div>
                  <div class="signature-label">${this.escapeHtml(details.receivedFromDesignation || '')}</div>
                  <div class="signature-label">Signature over Printed Name</div>
                  <div class="signature-date">${dateIssued}</div>
                </div>
              </div>
            </div>
          </div>
          <script>
            window.onafterprint = function () { window.close() }
            window.onload = function () {
              const logo = document.querySelector('.logo')
              if (logo && !logo.complete) {
                logo.onload = function () { window.print() }
                logo.onerror = function () { window.print() }
              } else {
                window.print()
              }
            }
          <\/script>
        </body>
        </html>
      `)
      printWindow.document.close()
    },

    printRIS(receipt, details = {}, targetWindow = null) {
      const pageSize = this.getPrintPageSize(details)
      if (!pageSize) return
      const printItems = (receipt.batchItems || [receipt]).map(row => ({
        receipt: row,
        item: this.getReceiptItem(row)
      }))
      const item = printItems[0]?.item || this.getReceiptItem(receipt)
      const office = receipt.offices || {}
      const escape = value => this.escapeHtml(value === null || value === undefined || value === '' ? '-' : value)
      const formatSignatureDate = value => {
        if (!value) return '-'
        const parts = String(value).split('T')[0].split('-')
        if (parts.length !== 3) return escape(value)
        const year = Number(parts[0])
        const month = Number(parts[1])
        const day = Number(parts[2])
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
        if (!year || month < 1 || month > 12 || day < 1 || day > 31) return escape(value)
        return escape(`${monthNames[month - 1]} ${day}, ${year}`)
      }
      const logoUrl = new URL('../assets/LOGO.png', import.meta.url).href
      const signatureImageMarkup = key =>
        details.signatureImages?.[key] ? `<img class="print-signature" src="${details.signatureImages[key]}" alt="Signature">` : ''
      
      const printWindow = targetWindow || window.open('', '_blank', 'popup=yes,width=1100,height=900,resizable=yes,scrollbars=yes')
      if (!printWindow) {
        this.showToast('Please allow pop-ups to print the RIS')
        return
      }

      const receiptNumber = escape(receipt.receipt_number)
      const division = escape(details.division || receipt.division)
      const responsibilityCenter = escape(details.responsibilityCenter || receipt.responsibility_center || item.responsibility_center || '-')
      const fundCluster = escape(details.fundCluster || receipt.fund_cluster)
      const risRowsMarkup = printItems.map(row => {
        const rowReceipt = row.receipt
        const rowItem = row.item
        const requested = Number(rowReceipt.quantity_requested ?? rowReceipt.quantity ?? 1)
        const issued = Number(this.getQuantityIssued(rowReceipt) || rowReceipt.quantity_issued || rowReceipt.quantity || 1)
        const available = Number(rowItem.quantity_available ?? rowItem.quantity ?? rowItem.stock_balance)
        const wasIssued = rowReceipt.status === 'Issued'
        const isAvailable = wasIssued || (rowItem.status === 'Available' && Number.isFinite(available) && Number.isFinite(requested) && available >= requested)
        return `<tr>
          <td class="center">${escape(rowItem.stock_number || rowItem.property_number || rowItem.stock_no)}</td>
          <td>${escape(rowItem.description || rowReceipt.description)}</td>
          <td class="center">${escape(rowReceipt.quantity_requested ?? rowReceipt.quantity ?? 1)}</td>
          <td class="center">${isAvailable ? '✓' : ''}</td>
          <td class="center">${isAvailable ? '' : '✓'}</td>
          <td class="center">${escape(issued)}</td>
          <td>${this.escapeHtml(this.getReceiptRemarks(rowReceipt, this.getReceiptRemarks(receipt, '')) || '')}</td>
        </tr>`
      }).join('')
      
      const purpose = escape(details.purpose || receipt.purpose || receipt.remarks)

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <title>RIS - ${receiptNumber}</title>
          <style>
            @page { size: ${pageSize.width}in ${pageSize.height}in portrait; margin: 8mm; }
            * { box-sizing: border-box; }
            :root { --font-xxs: 11px; --font-xs: 12px; --font-sm: 13px; --font-md: 14px; --font-lg: 15px; --font-xl: 18px; }
            body { font-family: Arial, Helvetica, sans-serif; color: #000; font-size: var(--font-md); margin: 0; }
            .header-frame { border: 0.5px solid #000; margin-bottom: 0; }
            .letterhead { display: grid; grid-template-columns: 80px 1fr; align-items: center; text-align: center; min-height: 106px; }
            .logo-box { border-right: 0.5px solid #000; height: 100%; min-height: 106px; display: flex; align-items: center; justify-content: center; }
            .logo { width: 58px; height: 58px; object-fit: contain; }
            .letterhead-text { align-self: stretch; display: flex; flex-direction: column; justify-content: center; line-height: 1.25; padding: 5px 8px 0; }
            .letterhead-text p { margin: 1px 0; }
            .school-name { font-size: var(--font-xl); font-weight: bold; }
            .document-title { text-align: center; font-size: var(--font-xl); font-weight: bold; margin: 5px -8px 0; padding: 5px 4px; border-top: 0.5px solid #000; }
            .content-frame { border-bottom: 0.5px solid #000; padding: 0; }
            table { width: 100%; border-collapse: collapse; table-layout: fixed; }
            th, td { border: 0.5px solid #000; padding: 4px 6px; vertical-align: middle; overflow-wrap: anywhere; }
            th { text-align: center; font-weight: bold; }
            .ris-number-table { width: 100%; border-collapse: collapse; border: none; }
            .ris-number-table td { height: 34px; text-align: right; padding: 4px 12px; border-top: 0.5px solid #000; border-bottom: 0.5px solid #000; border-left: none; border-right: none; font-size: var(--font-lg); }
            .meta { width: 100%; border-collapse: collapse; }
            .meta td { height: 23px; border: 0.5px solid #000; font-size: var(--font-md); }
            .items { margin-top: 0; border-collapse: collapse; }
            .items th { height: 29px; border: 0.5px solid #000; font-size: var(--font-sm); }
            .items td { height: 30px; border: 0.5px solid #000; font-size: var(--font-sm); }
            .center { text-align: center; }
            .sign-table { margin: 0; border-collapse: collapse; table-layout: fixed; }
            .sign-table td { border: 0.5px solid #000; padding: 4px 6px; vertical-align: middle; font-size: var(--font-md); }
            .sign-table .sign-label { text-align: left; font-weight: normal; font-size: var(--font-md); }
            .sign-table .purpose-row td { height: 38px; }
            .sign-table .purpose-value { text-align: left; font-size: var(--font-md); }
            .sign-table .sign-head-row td { height: 44px; vertical-align: top; text-align: left; font-size: var(--font-md); }
            .sign-table .blank-cell { border-top: 0.5px solid #000; }
            .sign-table .signature-row td { height: 40px; }
            .print-signature { display: block; max-width: 100px; max-height: 34px; object-fit: contain; margin: 0 auto; }
            .sign-table .name-row td { height: 26px; }
            .sign-table .sign-name { text-align: center; font-weight: bold; text-transform: uppercase; }
            .sign-table .title-row td { height: 26px; }
            .sign-table .sign-title { text-align: center; font-style: italic; font-size: calc(var(--font-md) - 2px); }
            .sign-table .date-row td { height: 26px; }
            .small { font-size: 13px; }
            .instructions { margin-top: 0; border-top: 0.5px solid #000; padding: 5px 6px; font-size: 11px; line-height: 1.2; }
            .instructions-title { text-align: center; font-weight: bold; text-decoration: underline; margin-bottom: 4px; }
            .instructions p { margin: 0 0 3px; }
            .instructions .copies { margin-left: 10px; }
            .form-code { margin-top: 3px; font-weight: bold; }
            .page-footer { position: fixed; right: 0; bottom: 0; padding-top: 4px; font-size: 12px; text-align: right; }
            @media print { body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
          </style>
        </head>
        <body>
          <div class="header-frame">
            <div class="letterhead">
              <div class="logo-box"><img class="logo" src="${logoUrl}" alt="NVSU Logo"></div>
              <div class="letterhead-text">
                <p>Republic of the Philippines</p>
                <p class="school-name">NUEVA VIZCAYA STATE UNIVERSITY</p>
                <p>3702 Bambang, Nueva Vizcaya</p>
                <div class="document-title">REQUISITION AND ISSUE SLIP (RIS)</div>
              </div>
            </div>
          </div>
          <div class="content-frame">
            <table class="ris-number-table">
              <tbody><tr><td><strong>RIS No.:</strong> ${receiptNumber}</td></tr></tbody>
            </table>
            <table class="meta">
              <tbody>
                <tr>
                  <td colspan="3"><strong>Fund Cluster:</strong> ${fundCluster}</td>
                  <td colspan="3"><strong>Responsibility Center Code:</strong> ${responsibilityCenter}</td>
                </tr>
                <tr>
                  <td colspan="3"><strong>Division:</strong> ${division}</td>
                </tr>
              </tbody>
            </table>
            <table class="items">
              <colgroup>
                <col style="width: 9%"><col style="width: 31%"><col style="width: 8%">
                <col style="width: 7%"><col style="width: 7%"><col style="width: 8%"><col style="width: 30%">
              </colgroup>
              <thead>
                <tr>
                  <th rowspan="2">Stock #</th><th rowspan="2">Description</th><th rowspan="2">QTY</th>
                  <th colspan="2">Stock Available?</th><th colspan="2">Issue</th>
                </tr>
                <tr><th>Yes</th><th>No</th><th>QTY</th><th>Remarks</th></tr>
              </thead>
              <tbody>
                ${risRowsMarkup}
                <tr><td colspan="7" class="center"><strong>***Nothing Follows***</strong></td></tr>
              </tbody>
            </table>
            <table class="sign-table">
              <colgroup>
                <col style="width: 20%"><col style="width: 20%"><col style="width: 20%">
                <col style="width: 20%"><col style="width: 20%">
              </colgroup>
              <tbody>
                <tr class="purpose-row">
                  <td class="sign-label">Purpose:</td>
                  <td colspan="4" class="purpose-value">${purpose}</td>
                </tr>
                <tr class="sign-head-row">
                  <td class="blank-cell"></td>
                  <td><strong>Requested by:</strong></td>
                  <td><strong>Approved by:</strong></td>
                  <td><strong>Issued by:</strong></td>
                  <td><strong>Received by:</strong></td>
                </tr>
                <tr class="signature-row">
                  <td class="sign-label">Signature:</td>
                  <td>${signatureImageMarkup('requestedBy')}</td>
                  <td>${signatureImageMarkup('approvedBy')}</td>
                  <td>${signatureImageMarkup('issuedBy')}</td>
                  <td>${signatureImageMarkup('receivedByRIS')}</td>
                </tr>
                <tr class="name-row">
                  <td class="sign-label">Printed Name:</td>
                  <td class="sign-name">${escape(details.requestedBy)}</td>
                  <td class="sign-name">${escape(details.approvedBy)}</td>
                  <td class="sign-name">${escape(details.issuedBy)}</td>
                  <td class="sign-name">${escape(details.receivedBy)}</td>
                </tr>
                <tr class="title-row">
                  <td class="sign-label">Title:</td>
                  <td class="sign-title">${escape(details.requestedDesignation)}</td>
                  <td class="sign-title">${escape(details.approvedDesignation)}</td>
                  <td class="sign-title">${escape(details.issuedDesignation)}</td>
                  <td class="sign-title">${escape(details.receivedDesignation)}</td>
                </tr>
                <tr class="date-row">
                  <td class="sign-label">Date:</td>
                  <td class="center">${formatSignatureDate(details.signatureDates?.requestedBy)}</td>
                  <td class="center">${formatSignatureDate(details.signatureDates?.approvedBy)}</td>
                  <td class="center">${formatSignatureDate(details.signatureDates?.issuedBy)}</td>
                  <td class="center">${formatSignatureDate(details.signatureDates?.receivedByRIS)}</td>
                </tr>
              </tbody>
            </table>
            <div class="instructions">
              <div class="instructions-title">INSTRUCTIONS</div>
              <p><strong>A.</strong> The RIS shall be prepared by the authorized officer or employee to request needed Property/Supply, by the Supervisor of the requesting unit to approve the request, by the Property/Supply Custodian to verify the availability of stocks and issuance of the item/s, and by the end user or authorized personnel of the requesting unit to receive the item/s as an accountable/responsible officer or employee.</p>
              <p><strong>B.</strong> For requested item/s other than the category of consumable property/supply, the approved RIS (GAM Appendix 63) shall be the basis of the SMO Staff in preparing and processing the Inventory Custodian Slip (GAM Appendix 71) for semi-expendable property and/or Property Acknowledgement Receipt (GAM Appendix 71) for non-expendable property prior to issuance if the item/s is available on stock; and</p>
              <p><strong>C.</strong> This form shall be prepared in three (3) copies and in 8.5" x 13" paper. It will be distributed as follows:</p>
              <div class="copies">Original - Accounting Office</div>
              <div class="copies">Copy 2 - Requesting Office</div>
              <div class="copies">Copy 3 - Supply Management Office</div>
              <div class="form-code">NVSU-FR-SMO-08-00 (031022)</div>
            </div>
            <div class="page-footer">Page 1 of 1</div>
          </div>
          <script>
            window.onafterprint = function () { window.close() }
            window.onload = function () {
              const logo = document.querySelector('.logo')
              if (logo && !logo.complete) {
                logo.onload = function () { window.print() }
                logo.onerror = function () { window.print() }
              } else {
                window.print()
              }
            }
          <\/script>
        </body>
        </html>
      `)
      printWindow.document.close()
    }
  }
}
</script>

<style scoped>
.personnel-search {
  position: relative;
}

.personnel-options {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  left: 0;
  z-index: 1060;
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid #dee2e6;
  border-radius: 0.375rem;
  background: #fff;
  box-shadow: 0 0.25rem 0.75rem rgba(0, 0, 0, .12);
}

.personnel-options button {
  display: block;
  width: 100%;
  padding: 0.5rem 0.75rem;
  border: 0;
  background: #fff;
  color: #212529;
  text-align: left;
}

.personnel-options button:hover,
.personnel-options button:focus {
  background: #f1f5f2;
}

.personnel-empty {
  padding: 0.5rem 0.75rem;
  color: #6c757d;
}

.receipt-print-details-form .modal-body {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.receipt-print-details-form {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
}

.receipt-list-table {
  width: 100%;
  table-layout: fixed;
}

.receipt-list-table .receipt-col-number { width: 14%; }
.receipt-list-table .receipt-col-type { width: 6%; }
.receipt-list-table .receipt-col-transaction { width: 11%; }
.receipt-list-table .receipt-col-article { width: 8%; }
.receipt-list-table .receipt-col-description { width: 16%; }
.receipt-list-table .receipt-col-issued { width: 13%; }
.receipt-list-table .receipt-col-date { width: 10%; }
.receipt-list-table .receipt-col-status { width: 12%; }
.receipt-list-table .receipt-col-actions { width: 10%; }

.receipt-list-table th {
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.25;
  padding-left: 0.4rem;
  padding-right: 0.4rem;
}

.receipt-list-table td {
  overflow-wrap: anywhere;
  word-break: normal;
}

.receipt-list-table td:last-child,
.receipt-list-table th:last-child {
  text-align: center;
}

.receipt-list-table td:last-child .btn {
  white-space: nowrap;
  padding: 0.25rem 0.4rem;
  font-size: 0.75rem;
}

.receipt-list-table th.sortable .sort-header-content {
  gap: 0.2rem;
}

.table td {
  vertical-align: middle;
}

.receipt-table-header th {
  background-color: #2f5d3a;
  color: #fff;
  white-space: nowrap;
}

.receipt-table-header th.sortable {
  cursor: pointer;
  user-select: none;
}

.receipt-table-header th.sortable .sort-header-content {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  white-space: nowrap;
}

.receipt-table-header th.sortable i {
  margin: 0 !important;
}

.receipt-table-header th.sortable i {
  position: static;
  display: inline-block;
  margin-left: 0.35rem;
  vertical-align: middle;
  transform: none;
}

.receipt-table-header th.sortable:hover {
  background-color: #244a2e;
}

.card {
  border-color: #e4e2d8;
  border-radius: 8px;
  box-shadow: none;
}

@media (max-width: 576px) {
  .modal-dialog {
    max-width: calc(100% - 1rem);
    margin: 0.5rem auto;
  }
}
</style>