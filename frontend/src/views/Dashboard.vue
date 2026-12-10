<template>
  <div class="container-fluid">

    <!-- Header -->
    <div class="mb-4">
      <h1 class="h3 mb-1">Dashboard</h1>
      <p class="text-secondary mb-0">
        Property and inventory overview
      </p>
    </div>

    <section class="action-center mb-4" aria-labelledby="action-center-title">
      <div class="action-center-heading">
        <div>
          <span class="action-center-eyebrow">ACTION CENTER</span>
          <h2 id="action-center-title" class="h5 mb-1">Needs your attention</h2>
          <p class="text-secondary mb-0">Review new requests and keep things moving.</p>
        </div>
        <i class="bi bi-bell-fill action-center-bell" aria-hidden="true"></i>
      </div>

      <div class="row g-3">
        <div class="col-12">
          <section class="card pending-card account-pending-card h-100">
            <div class="card-header bg-white d-flex justify-content-between align-items-center gap-2">
              <div class="d-flex align-items-center gap-2">
                <span class="pending-icon"><i class="bi bi-person-plus-fill"></i></span>
                <div>
                  <strong>Account Signups</strong>
                  <div class="small text-secondary">Waiting for verification</div>
                </div>
                <span v-if="pendingAccountRequests.length > 0" class="pending-count">{{ pendingAccountRequests.length }}</span>
              </div>
              <router-link class="btn btn-sm btn-success" to="/account-requests">
                Review <i class="bi bi-arrow-right ms-1"></i>
              </router-link>
            </div>
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Employee ID</th>
                    <th>Name</th>
                    <th>Office</th>
                    <th>Title</th>
                    <th>Date Requested</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-if="pendingAccountsLoading">
                    <td colspan="5" class="text-center text-secondary py-4">
                      Loading account signups...
                    </td>
                  </tr>
                  <tr v-else-if="pendingAccountsError">
                    <td colspan="5" class="text-center text-danger py-4">
                      {{ pendingAccountsError }}
                    </td>
                  </tr>
                  <tr v-else-if="pendingAccountRequests.length === 0">
                    <td colspan="5" class="text-center text-secondary py-4">
                      No pending account signups.
                    </td>
                  </tr>
                  <tr
                    v-for="request in pendingAccountRequests.slice(0, 5)"
                    :key="request.id"
                  >
                    <td>{{ request.employee_id || '-' }}</td>
                    <td>{{ request.full_name || '-' }}</td>
                    <td>{{ request.department || '-' }}</td>
                    <td>{{ request.job_title || '-' }}</td>
                    <td>{{ formatDate(request.created_at) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      <div class="row g-3 mt-1">
        <div class="col-12 col-xl-6">
          <section class="card pending-card property-pending-card h-100">
            <div class="card-header bg-white d-flex justify-content-between align-items-center gap-2">
              <div class="d-flex align-items-center gap-2">
                <span class="pending-icon"><i class="bi bi-box-arrow-in-down"></i></span>
                <div>
                  <strong>Property Return Requests</strong>
                  <div class="small text-secondary">Waiting for review</div>
                </div>
                <span v-if="pendingReturnRequests.length > 0" class="pending-count">{{ pendingReturnRequests.length }}</span>
              </div>
              <router-link class="btn btn-sm btn-success request-review-button" to="/returns">Review <span v-if="pendingReturnRequests.length > 0" class="request-notification-dot" aria-label="Pending return requests"></span><i class="bi bi-arrow-right ms-1"></i></router-link>
            </div>
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0">
                <thead><tr><th>Requested By</th><th>Property</th><th>Reason</th><th>Date Requested</th></tr></thead>
                <tbody>
                  <tr v-if="requestsLoading"><td colspan="4" class="text-center text-secondary py-4">Loading return requests...</td></tr>
                  <tr v-else-if="requestsError"><td colspan="4" class="text-center text-danger py-4">{{ requestsError }}</td></tr>
                  <tr v-else-if="pendingReturnRequests.length === 0"><td colspan="4" class="text-center text-secondary py-4">No pending return requests.</td></tr>
                  <tr v-for="request in pendingReturnRequests.slice(0, 5)" :key="request.id">
                    <td>{{ request.requester?.full_name || '-' }}</td>
                    <td>{{ request.items?.description || '-' }}</td>
                    <td>{{ request.return_reason || '-' }}</td>
                    <td>{{ formatDate(request.created_at) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div class="col-12 col-xl-6">
          <section class="card pending-card property-pending-card h-100">
            <div class="card-header bg-white d-flex justify-content-between align-items-center gap-2">
              <div class="d-flex align-items-center gap-2">
                <span class="pending-icon"><i class="bi bi-arrow-left-right"></i></span>
                <div>
                  <strong>Property Transfer Requests</strong>
                  <div class="small text-secondary">Waiting for review</div>
                </div>
                <span v-if="pendingTransferRequests.length > 0" class="pending-count">{{ pendingTransferRequests.length }}</span>
              </div>
              <router-link class="btn btn-sm btn-success request-review-button" to="/transfers">Review <i class="bi bi-arrow-right ms-1"></i></router-link>
            </div>
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0">
                <thead><tr><th>Requested By</th><th>Properties</th><th>Reason</th><th>Date Requested</th></tr></thead>
                <tbody>
                  <tr v-if="requestsLoading"><td colspan="4" class="text-center text-secondary py-4">Loading transfer requests...</td></tr>
                  <tr v-else-if="requestsError"><td colspan="4" class="text-center text-danger py-4">{{ requestsError }}</td></tr>
                  <tr v-else-if="pendingTransferRequests.length === 0"><td colspan="4" class="text-center text-secondary py-4">No pending transfer requests.</td></tr>
                  <tr v-for="request in pendingTransferRequests.slice(0, 5)" :key="request.id">
                    <td>{{ request.requester?.full_name || '-' }}</td>
                    <td>{{ (request.properties || []).length }} {{ (request.properties || []).length === 1 ? 'property' : 'properties' }}</td>
                    <td>{{ request.reason || '-' }}</td>
                    <td>{{ formatDate(request.created_at) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </section>

    <!-- Summary Cards -->
    <div class="row g-3 mb-4">

      <!-- Total Properties -->
      <div class="col-12 col-sm-6 col-lg-3">
        <div class="card summary-card">
          <div class="card-body">
            <div class="icon-box">
              <i class="bi bi-box-seam"></i>
            </div>

            <div>
              <p class="text-secondary mb-1">
                Total Properties
              </p>

              <h2 class="mb-0">
                {{ items.length }}
              </h2>
            </div>
          </div>
        </div>
      </div>

      <!-- PAR -->
      <div class="col-12 col-sm-6 col-lg-3">
        <div class="card summary-card">
          <div class="card-body">
            <div class="icon-box">
              <i class="bi bi-file-earmark-text"></i>
            </div>

            <div>
              <p class="text-secondary mb-1">
                Property Acknowledgement Receipt
              </p>

              <h2 class="mb-0">
                {{ countClassification('PAR') }}
              </h2>
            </div>
          </div>
        </div>
      </div>

      <!-- ICS High -->
      <div class="col-12 col-sm-6 col-lg-3">
        <div class="card summary-card">
          <div class="card-body">
            <div class="icon-box">
              <i class="bi bi-clipboard-check"></i>
            </div>

            <div>
              <p class="text-secondary mb-1">
                Inventory Custodian Slip - High Value
              </p>

              <h2 class="mb-0">
                {{ countClassification('ICS High') }}
              </h2>
            </div>
          </div>
        </div>
      </div>

      <!-- ICS Low -->
      <div class="col-12 col-sm-6 col-lg-3">
        <div class="card summary-card">
          <div class="card-body">
            <div class="icon-box">
              <i class="bi bi-clipboard"></i>
            </div>

            <div>
              <p class="text-secondary mb-1">
                Inventory Custodian Slip - Low Value
              </p>

              <h2 class="mb-0">
                {{ countClassification('ICS Low') }}
              </h2>
            </div>
          </div>
        </div>
      </div>

    </div>

    <!-- Analytics Charts -->
    <div class="row g-3 mb-4">

      <!-- Classification Doughnut Chart -->
      <div class="col-12 col-lg-6">
        <div class="card analytics-card h-100">

          <div class="card-header bg-white">
            <strong>Inventory Classification</strong>
          </div>

          <div class="card-body">

            <div class="chart-layout">

              <div
                class="doughnut-chart classification-chart"
                role="img"
                aria-label="Inventory classification chart"
              >
                <svg class="chart-ring" viewBox="0 0 100 100" aria-hidden="true">
                  <circle
                    class="chart-track"
                    :class="{ 'has-data': items.length > 0 }"
                    cx="50"
                    cy="50"
                    r="44"
                  />
                  <circle
                    v-for="segment in classificationChartSegments"
                    :key="segment.name"
                    class="chart-ring-segment"
                    :class="segment.className"
                    cx="50"
                    cy="50"
                    r="44"
                    :style="{
                      strokeDasharray: `${segment.length} ${chartCircumference}`,
                      strokeDashoffset: -segment.offset
                    }"
                  />
                </svg>
                <div class="chart-center">
                  <strong>{{ items.length }}</strong>
                  <span>Total Properties</span>
                </div>
              </div>

              <div class="chart-legend classification-legend">

                <div class="legend-item">
                  <span class="legend-color par-color"></span>

                  <div>
                    <p class="mb-0">
                      Property Acknowledgement Receipt
                    </p>

                    <strong>
                      {{ countClassification('PAR') }}
                    </strong>
                  </div>
                </div>

                <div class="legend-item">
                  <span class="legend-color ics-high-color"></span>

                  <div>
                    <p class="mb-0">
                      Inventory Custodian Slip - High Value
                    </p>

                    <strong>
                      {{ countClassification('ICS High') }}
                    </strong>
                  </div>
                </div>

                <div class="legend-item">
                  <span class="legend-color ics-low-color"></span>

                  <div>
                    <p class="mb-0">
                      Inventory Custodian Slip - Low Value
                    </p>

                    <strong>
                      {{ countClassification('ICS Low') }}
                    </strong>
                  </div>
                </div>

              </div>

            </div>

          </div>

        </div>
      </div>

      <!-- Status Doughnut Chart -->
      <div class="col-12 col-lg-6">
        <div class="card analytics-card h-100">

          <div class="card-header bg-white">
            <strong>Inventory Status</strong>
          </div>

          <div class="card-body">

            <div class="chart-layout">

              <div
                class="doughnut-chart status-chart"
                role="img"
                aria-label="Inventory status chart"
              >
                <svg class="chart-ring" viewBox="0 0 100 100" aria-hidden="true">
                  <circle
                    class="chart-track"
                    :class="{ 'has-data': items.length > 0 }"
                    cx="50"
                    cy="50"
                    r="44"
                  />
                  <circle
                    v-for="segment in statusChartSegments"
                    :key="segment.name"
                    class="chart-ring-segment"
                    :class="segment.className"
                    cx="50"
                    cy="50"
                    r="44"
                    :style="{
                      strokeDasharray: `${segment.length} ${chartCircumference}`,
                      strokeDashoffset: -segment.offset
                    }"
                  />
                </svg>
                <div class="chart-center">
                  <strong>{{ items.length }}</strong>
                  <span>Total Properties</span>
                </div>
              </div>

              <div class="chart-legend status-legend">

                <div class="legend-item">
                  <span class="legend-color issued-color"></span>

                  <div>
                    <p class="mb-0">Issued</p>
                    <strong>{{ countStatus('Issued') }}</strong>
                  </div>
                </div>

                <div class="legend-item">
                  <span class="legend-color returned-color"></span>

                  <div>
                    <p class="mb-0">Returned</p>
                    <strong>{{ countReturnedStatus() }}</strong>
                  </div>
                </div>

                <div class="legend-item">
                  <span class="legend-color unserviceable-color"></span>

                  <div>
                    <p class="mb-0">Unserviceable</p>
                    <strong>{{ countUnserviceable() }}</strong>
                  </div>
                </div>

                <div class="legend-item">
                  <span class="legend-color lost-color"></span>

                  <div>
                    <p class="mb-0">Lost</p>
                    <strong>{{ countStatus('Lost') }}</strong>
                  </div>
                </div>

                <div class="legend-item">
                  <span class="legend-color disposed-color"></span>

                  <div>
                    <p class="mb-0">Disposed</p>
                    <strong>{{ countStatus('Disposed') }}</strong>
                  </div>
                </div>

              </div>

            </div>

          </div>

        </div>
      </div>

    </div>


  </div>
</template>

<script>

export default {

  name: 'Dashboard',

  data() {

    return {

      items: [],


      pendingAccountRequests: [],
      pendingReturnRequests: [],
      pendingTransferRequests: [],
      requestsLoading: true,
      requestsError: '',

      pendingAccountsLoading: true,


      pendingAccountsError: '',

      loading: true,

      error: '',

      chartCircumference: 2 * Math.PI * 44,

      // White gap between segments (in ring units, circumference is ~276)
      segmentGap: 2.5

    }

  },

  computed: {

    classificationChartSegments() {
      return this.buildChartSegments([
        { name: 'PAR', className: 'par-segment', count: this.countClassification('PAR') },
        { name: 'ICS High', className: 'ics-high-segment', count: this.countClassification('ICS High') },
        { name: 'ICS Low', className: 'ics-low-segment', count: this.countClassification('ICS Low') }
      ])
    },

    statusChartSegments() {
      return this.buildChartSegments([
        { name: 'Issued', className: 'issued-segment', count: this.countStatus('Issued') },
        { name: 'Returned', className: 'returned-segment', count: this.countReturnedStatus() },
        { name: 'Unserviceable', className: 'unserviceable-segment', count: this.countUnserviceable() },
        { name: 'Lost', className: 'lost-segment', count: this.countStatus('Lost') },
        { name: 'Disposed', className: 'disposed-segment', count: this.countStatus('Disposed') }
      ])
    }

  },

  async mounted() {

    window.addEventListener('account-requests-updated', this.getPendingAccountRequests)
    window.addEventListener('return-requests-updated', this.getPendingPropertyRequests)
    window.addEventListener('transfer-requests-updated', this.getPendingPropertyRequests)

    await Promise.all([
      this.getItems(),
      this.getPendingAccountRequests(),
      this.getPendingPropertyRequests()
    ])

  },

  beforeUnmount() {
    window.removeEventListener('account-requests-updated', this.getPendingAccountRequests)
    window.removeEventListener('return-requests-updated', this.getPendingPropertyRequests)
    window.removeEventListener('transfer-requests-updated', this.getPendingPropertyRequests)
  },

  methods: {

    buildChartSegments(definitions) {
      const total = definitions.reduce(
        (sum, definition) => sum + definition.count,
        0
      )

      // Only add white gaps when more than one segment is visible
      const visibleCount = definitions.filter(
        definition => definition.count > 0
      ).length
      const gap = visibleCount > 1 ? this.segmentGap : 0

      let offset = 0

      return definitions.map(definition => {
        const fullLength = total
          ? (definition.count / total) * this.chartCircumference
          : 0
        const length = Math.max(0, fullLength - gap)
        const segment = {
          ...definition,
          length,
          offset: offset + gap / 2
        }

        offset += fullLength
        return segment
      })
    },

    async getItems() {

      try {

        const token =
          localStorage.getItem('accessToken')

        const response = await fetch(
          '/api/items',
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        )

        const data =
          await response.json()

        if (!response.ok) {

          throw new Error(
            data.error ||
            'Failed to load dashboard data'
          )

        }

        this.items = Array.isArray(data)
          ? data
          : data.items || []

      } catch (error) {

        console.log(error)

        this.error = error.message

        window.dispatchEvent(
          new CustomEvent('show-toast', {
            detail: error.message
          })
        )

      } finally {

        this.loading = false

      }

    },

    async getPendingAccountRequests() {
      this.pendingAccountsLoading = true
      this.pendingAccountsError = ''

      try {
        const response = await fetch('/api/personnel/account-requests')
        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.error || 'Failed to load pending account signups')
        }

        if (!Array.isArray(data)) {
          throw new Error('The account requests response was not a list')
        }

        this.pendingAccountRequests = data
      } catch (error) {
        console.error('Pending account signups error:', error)
        this.pendingAccountsError = error.message || 'Failed to load pending account signups'
      } finally {
        this.pendingAccountsLoading = false
      }
    },

    async getPendingPropertyRequests() {
      this.requestsLoading = true
      this.requestsError = ''
      try {
        const token = localStorage.getItem('accessToken')
        const headers = { Authorization: `Bearer ${token}` }
        const [returnsResponse, transfersResponse] = await Promise.all([
          fetch('/api/return-requests', { headers }),
          fetch('/api/property-transfer-requests', { headers })
        ])
        const [returnsData, transfersData] = await Promise.all([
          returnsResponse.json(),
          transfersResponse.json()
        ])
        if (!returnsResponse.ok) throw new Error(returnsData.error || 'Failed to load return requests')
        if (!transfersResponse.ok) throw new Error(transfersData.error || 'Failed to load transfer requests')
        this.pendingReturnRequests = (Array.isArray(returnsData) ? returnsData : []).filter(request => request.status === 'Pending')
        this.pendingTransferRequests = (Array.isArray(transfersData) ? transfersData : []).filter(request => request.status === 'Pending')
      } catch (error) {
        console.error('Pending property requests error:', error)
        this.requestsError = error.message || 'Failed to load property requests'
      } finally {
        this.requestsLoading = false
      }
    },

    formatDate(value) {
      return value ? new Date(value).toLocaleDateString() : '-'
    },

    countClassification(classification) {

      return this.items.filter(
        item => {

          if (classification === 'PAR') {

            return item.classification === 'PAR' ||
              item.classification === 'Property Acknowledgement Receipt'

          }

          if (classification === 'ICS High') {

            return item.classification === 'ICS High' ||
              item.classification === 'Inventory Custodian Slip - High Value'

          }

          if (classification === 'ICS Low') {

            return item.classification === 'ICS Low' ||
              item.classification === 'Inventory Custodian Slip - Low Value'

          }

          return item.classification === classification

        }
      ).length

    },

    countStatus(status) {

      return this.items.filter(
        item => String(item.status || '').trim().toLowerCase() === status.toLowerCase()
      ).length

    },

    countReturnedStatus() {
      return this.items.filter(item =>
        String(item.status || '').trim().toLowerCase() === 'returned' &&
        String(item.condition || '').trim().toLowerCase() !== 'unserviceable'
      ).length
    },

    countUnserviceable() {
      return this.items.filter(item =>
        String(item.condition || '').trim().toLowerCase() === 'unserviceable' ||
        String(item.status || '').trim().toLowerCase() === 'unserviceable'
      ).length
    },

    displayClassification(classification) {

      if (classification === 'PAR') {
        return 'Property Acknowledgement Receipt'
      }

      if (classification === 'ICS High') {
        return 'Inventory Custodian Slip - High Value'
      }

      if (classification === 'ICS Low') {
        return 'Inventory Custodian Slip - Low Value'
      }

      return classification || '-'

    },

    displayStatus(status) {

      return status || '-'

    }

  }

}

</script>

<style scoped>

h1 {
  color: #2F5D3A;
}

.container-fluid > .mb-4 > h1 {
  font-size: 1.5rem;
}

.summary-card {
  height: 100%;
  border: 1px solid #e5e5e5;
  border-radius: 10px;
}

.summary-card .card-body {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 74px;
  padding: 10px 12px;
}

.icon-box {
  width: 34px;
  height: 34px;
  flex-shrink: 0;

  display: flex;
  align-items: center;
  justify-content: center;

  background-color: #E8C547;

  border-radius: 10px;

  font-size: 18px;

  color: #2F5D3A;
}

.summary-card h2 {
  color: #2F5D3A;
  font-size: 1.15rem;
  line-height: 1.1;
}

.summary-card p {
  font-size: 13px;
  line-height: 1.25;
}

.card {
  border-radius: 10px;
}

.action-center {
  padding: 16px;
  border: 1px solid #dfe9df;
  border-radius: 14px;
  background: linear-gradient(135deg, #f3f8f2 0%, #fffdf5 100%);
}

.action-center-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.action-center-heading h2 {
  color: #2F5D3A;
}

.action-center-eyebrow {
  display: block;
  margin-bottom: 4px;
  color: #7d6510;
  font-size: .7rem;
  font-weight: 800;
  letter-spacing: .12em;
}

.action-center-bell {
  color: #b38a12;
  font-size: 1.5rem;
}

.pending-card {
  border: 1px solid #e5e5e5;
  border-top: 4px solid #d6ad2e;
  overflow: hidden;
  box-shadow: 0 4px 14px rgba(37, 73, 45, .07);
}

.property-pending-card {
  border-top-color: #2F5D3A;
}

.account-pending-card {
  border-top-color: #d6ad2e;
}

.pending-card .card-header {
  color: #2F5D3A;
  padding: 11px 14px;
}

.pending-icon {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  place-items: center;
  border-radius: 10px;
  background: #edf4ed;
  color: #2F5D3A;
  font-size: 1.1rem;
}

.account-pending-card .pending-icon {
  background: #fff6d9;
  color: #8a6c0b;
}

.request-review-button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.request-notification-dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  flex: 0 0 9px;
  border-radius: 50%;
  background: #a91f2b;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, .9);
}

.pending-count {
  display: inline-grid;
  min-width: 34px;
  height: 34px;
  padding: 0 8px;
  place-items: center;
  border-radius: 999px;
  background: #a91f2b;
  color: white;
  font-size: 1rem;
  font-weight: 800;
}

.account-pending-card .pending-count {
  background: #a91f2b;
  color: white;
}

.analytics-card {
  border: 1px solid #e5e5e5;
}

.analytics-card .card-header {
  color: #2F5D3A;
  padding: 11px 14px;
}

/* Both chart cards: same height, chart centered in the same spot */
.analytics-card .card-body {
  display: flex;
  align-items: center;
}

.chart-layout {
  width: 100%;
  min-height: 190px;
  display: grid;
  grid-template-columns: minmax(110px, .7fr) minmax(0, 1.3fr);
  align-items: center;
  gap: 12px;
}

.doughnut-chart {
  width: min(100%, 136px);
  aspect-ratio: 1;
  justify-self: center;

  display: flex;
  align-items: center;
  justify-content: center;

  border-radius: 50%;

  position: relative;
  flex-shrink: 0;
}

.chart-ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  transform: rotate(-90deg);
}

.chart-track,
.chart-ring-segment {
  fill: none;
  stroke-width: 17;
}

.chart-track {
  stroke: #e5e5e5;
}

/* White shows through the gaps between segments */
.chart-track.has-data {
  stroke: #fff;
}

.chart-ring-segment {
  stroke-dasharray: 0 276.46;
  transition:
    stroke-dasharray 900ms cubic-bezier(.22, 1, .36, 1),
    stroke-dashoffset 900ms cubic-bezier(.22, 1, .36, 1);
}

.par-segment,
.available-segment {
  stroke: var(--app-forest);
}

.ics-high-segment,
.issued-segment {
  stroke: var(--app-gold);
}

.ics-low-segment,
.returned-segment {
  stroke: var(--app-sage);
}

.unserviceable-segment {
  stroke: var(--app-alert-orange);
}

.lost-segment {
  stroke: var(--app-alert-red);
}

.damaged-segment {
  stroke: var(--app-alert-orange);
}

.stolen-segment {
  stroke: var(--app-deep-red);
}

.disposed-segment {
  stroke: var(--app-status-gray);
}

.doughnut-chart::before {
  content: '';

  position: absolute;

  width: 62%;
  height: 62%;

  background-color: white;

  border-radius: 50%;
}

.chart-center {
  position: relative;
  z-index: 1;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;

  text-align: center;
}

.chart-center strong {
  font-size: 20px;
  color: #2F5D3A;
}

.chart-center span {
  font-size: 12px;
  color: #6C757D;
}

.chart-legend {
  width: 100%;
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px 9px;
  align-items: start;
}

.legend-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
  margin-bottom: 0;
}

.legend-color {
  width: 9px;
  height: 9px;

  border-radius: 50%;

  flex-shrink: 0;
  margin-top: 4px;
}

.legend-item div {
  min-width: 0;
}

.legend-item p {
  font-size: 12px;
  color: #6C757D;
  line-height: 1.4;
  margin: 0;
  overflow-wrap: anywhere;
}

.legend-item strong {
  color: #2F5D3A;
}

.par-color {
  background-color: var(--app-forest);
}

.ics-high-color {
  background-color: var(--app-gold);
}

.ics-low-color {
  background-color: var(--app-sage);
}

.available-color {
  background-color: var(--app-forest);
}

.issued-color {
  background-color: var(--app-gold);
}

.returned-color {
  background-color: var(--app-sage);
}

.unserviceable-color {
  background-color: var(--app-alert-orange);
}

.lost-color {
  background-color: var(--app-alert-red);
}

.damaged-color {
  background-color: var(--app-alert-orange);
}

.stolen-color {
  background-color: var(--app-deep-red);
}

.disposed-color {
  background-color: var(--app-status-gray);
}

.table thead th {
  background-color: #2F5D3A;
  color: white;
  white-space: nowrap;
}

.table td {
  white-space: nowrap;
  vertical-align: middle;
}

@media (max-width: 992px) {

  .chart-layout {
    grid-template-columns: 1fr;
    min-height: 0;
  }

  .doughnut-chart {
    width: min(100%, 148px);
  }

}

@media (max-width: 576px) {

  .summary-card .card-body {
    min-height: 76px;
    padding: 11px;
  }

  .chart-layout {
    gap: 18px;
  }

  .doughnut-chart::before {
    width: 62%;
    height: 62%;
  }

  .chart-center strong {
    font-size: 24px;
  }

  .chart-legend {
    width: 100%;
  }

  .status-legend {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .classification-legend {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .legend-item {
    gap: 5px;
  }

  .legend-item p {
    font-size: 12px;
  }

  .table {
    min-width: 640px;
    table-layout: auto;
  }

  .table th,
  .table td {
    padding: 9px 8px;
    white-space: nowrap;
  }

}

@media (prefers-reduced-motion: reduce) {
  .chart-ring-segment {
    transition: none;
  }
}

</style>