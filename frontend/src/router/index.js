import { createRouter, createWebHistory } from 'vue-router'

const Login = () => import('@/views/Login.vue')
const Dashboard = () => import('@/views/Dashboard.vue')
const Items = () => import('@/views/Items.vue')
const Offices = () => import('@/views/Offices.vue')
const Personnel = () => import('@/views/Personnel.vue')
const PropertyReceipts = () => import('@/views/PropertyReceipts.vue')
const Returns = () => import('@/views/Returns.vue')
const Transfers = () => import('@/views/Transfers.vue')
const ReturnProperty = () => import('@/views/ReturnProperty.vue')
const MyProperties = () => import('@/views/MyProperties.vue')
const ItemDetails = () => import('@/views/ItemDetails.vue')
const AuditLogs = () => import('@/views/AuditLogs.vue')
const InventoryMovementHistory = () => import('@/views/InventoryMovementHistory.vue')
const AccountRequests = () => import('@/views/AccountRequests.vue')
const PasswordResetRequests = () => import('@/views/PasswordResetRequests.vue')
const BackupRestore = () => import('@/views/BackupRestore.vue')
const PropertyIncidents = () => import('@/views/PropertyIncidents.vue')


const router = createRouter({
  history: createWebHistory(),
  
  routes: [
    {
      path: '/login',
      name: 'Login',
      component: Login
    },
    {
      path: '/public-item/:id',
      name: 'PublicItemDetails',
      redirect: to => ({
        name: 'Items',
        query: { item: to.params.id }
      })
    },
    {
      path: '/',
      name: 'Dashboard',
      component: Dashboard,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/items',
      name: 'Items',
      component: Items,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/offices',
      name: 'Offices',
      component: Offices,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/inventory-movement',
      name: 'InventoryMovementHistory',
      component: InventoryMovementHistory,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/personnel',
      name: 'Personnel',
      component: Personnel,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/account-requests',
      name: 'AccountRequests',
      component: AccountRequests,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/password-reset-requests',
      name: 'PasswordResetRequests',
      component: PasswordResetRequests,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/receipts',
      name: 'PropertyReceipts',
      component: PropertyReceipts,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/property-incidents',
      name: 'PropertyIncidents',
      component: PropertyIncidents,
      meta: { roles: ['Administrator', 'Teacher', 'Non-Teaching Staff'] }
    },
    {
      path: '/my-returns',
      name: 'ReturnProperty',
      component: ReturnProperty,
      meta: { roles: ['Teacher', 'Non-Teaching Staff'] }
    },
    {
      path: '/my-properties',
      name: 'MyProperties',
      component: MyProperties,
      meta: { roles: ['Teacher', 'Non-Teaching Staff'] }
    },
    {
      path: '/my-transfer-request',
      name: 'MyTransferRequest',
      component: () => import('@/views/MyTransferRequest.vue'),
      meta: { roles: ['Teacher', 'Non-Teaching Staff'] }
    },
    {
      path: '/item-details/:id',
      name: 'ItemDetails',
      component: ItemDetails,
      meta: { roles: ['Administrator', 'Teacher', 'Non-Teaching Staff'] }
    },
    {
      path: '/returns',
      name: 'Returns',
      component: Returns,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/transfers',
      name: 'Transfers',
      component: Transfers,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/returns-incidents',
      name: 'ReturnIncidents',
      redirect: { name: 'Returns' },
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/backup-restore',
      name: 'BackupRestore',
      component: BackupRestore,
      meta: { roles: ['Administrator'] }
    },
    {
      path: '/audit-logs',
      name: 'AuditSLogs',
      component: AuditLogs,
      meta: { roles: ['Administrator', 'Teacher', 'Non-Teaching Staff'] }
    }
  ]
})

router.beforeEach((to) => {
  if (to.meta.public) {
    return true
  }

  const token = localStorage.getItem('accessToken')
  const user = JSON.parse(localStorage.getItem('user') || 'null')
  const mustChangePassword =
    localStorage.getItem('mustChangePassword') === 'true'

  if (token && mustChangePassword) {
    if (to.name === 'Login') {
      return true
    }

    return { name: 'Login', query: { redirect: to.fullPath } }
  }

  if (to.name !== 'Login' && !token) {
    return { name: 'Login', query: { redirect: to.fullPath } }
  }

  if (to.name === 'Login' && token) {
    if (
      typeof to.query.redirect === 'string' &&
      to.query.redirect.startsWith('/') &&
      !to.query.redirect.startsWith('//')
    ) {
      return to.query.redirect
    }

    return user?.role === 'Teacher' || user?.role === 'Non-Teaching Staff'
      ? { name: 'MyProperties' }
      : { name: 'Dashboard' }
  }

  // Scanned item links point to /items?item=ID, but only Administrators
  // can open the Items page. Teaching staff get the read-only details page.
  if (
    to.name === 'Items' &&
    typeof to.query.item === 'string' &&
    to.query.item &&
    (user?.role === 'Teacher' || user?.role === 'Non-Teaching Staff')
  ) {
    return { name: 'ItemDetails', params: { id: to.query.item } }
  }

  if (to.meta.roles && !to.meta.roles.includes(user?.role)) {
    return user?.role === 'Teacher' || user?.role === 'Non-Teaching Staff'
      ? { name: 'MyProperties' }
      : { name: 'Dashboard' }
  }
})

export default router