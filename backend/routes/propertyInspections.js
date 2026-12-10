const express = require('express')
const router = express.Router()
const supabase = require('../supabase')
const createAuditLog = require('../middleware/auditLog')

const METHODS = ['Sale', 'Transfer to Another Agency', 'Destruction', 'Others']

function classification(item) {
  return Number(item.cost || 0) >= 50000 ? 'PPE' : 'Semi-Expendable'
}

async function attachDetails(rows) {
  const ids = [...new Set(rows.map(row => row.item_id).filter(Boolean))]
  if (!ids.length) return rows.map(row => ({ ...row, items: null }))
  const { data: items, error } = await supabase.from('items')
    .select('id, property_number, article, description, serial_number, cost, quantity, unit, condition, status, classification, fund_cluster, office_name, responsibility_center, accountable_employee')
    .in('id', ids)
  if (error) throw new Error(error.message)
  const byId = Object.fromEntries((items || []).map(item => [String(item.id), item]))
  return rows.map(row => ({ ...row, items: byId[String(row.item_id)] || null, property_classification: byId[String(row.item_id)] ? classification(byId[String(row.item_id)]) : null }))
}

// The queue includes accepted returns and administrator-added inventory items.
router.get('/', async (req, res) => {
  try {
    const { data: returns, error: returnError } = await supabase.from('item_returns')
      .select('id, item_id, return_date, return_reason, returned_by')
    if (returnError) return res.status(500).json({ error: returnError.message })

    const existing = await supabase.from('property_inspections').select('*')
    if (existing.error) return res.status(500).json({ error: existing.error.message })

    const known = new Set((existing.data || []).map(row => String(row.item_id)))
    const missing = (returns || []).filter(row => !known.has(String(row.item_id)))
    if (missing.length) {
      const { error } = await supabase.from('property_inspections').insert(
        missing.map(row => ({ item_id: row.item_id, item_return_id: row.id, source: 'Return', status: 'For Inspection' }))
      )
      if (error && error.code !== '23505') return res.status(500).json({ error: error.message })
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1)
    const pageSize = Math.min(100, Math.max(10, Number.parseInt(req.query.pageSize, 10) || 25))
    const search = String(req.query.search || '').trim()
    let matchingItemIds = null

    if (search) {
      const escaped = search.replace(/[,%()]/g, ' ')
      const { data: matchingItems, error: searchError } = await supabase.from('items')
        .select('id')
        .or('property_number.ilike.%' + escaped + '%,article.ilike.%' + escaped + '%,description.ilike.%' + escaped + '%')
      if (searchError) return res.status(500).json({ error: searchError.message })
      matchingItemIds = (matchingItems || []).map(item => item.id)
      if (!matchingItemIds.length) {
        const [{ count: totalProperties }, { count: forInspection }, { count: disposed }] = await Promise.all([
          supabase.from('property_inspections').select('*', { count: 'exact', head: true }),
          supabase.from('property_inspections').select('*', { count: 'exact', head: true }).is('disposal_method', null),
          supabase.from('property_inspections').select('*', { count: 'exact', head: true }).not('disposal_method', 'is', null)
        ])
        return res.json({ records: [], total: 0, totalProperties: totalProperties || 0, forInspection: forInspection || 0, disposed: disposed || 0, page, pageSize })
      }
    }

    let recordsQuery = supabase.from('property_inspections').select('*', { count: 'exact' }).order('created_at', { ascending: false })
    if (matchingItemIds) recordsQuery = recordsQuery.in('item_id', matchingItemIds)
    const from = (page - 1) * pageSize
    const { data, error, count } = await recordsQuery.range(from, from + pageSize - 1)
    if (error) return res.status(500).json({ error: error.message })

    const [totalResult, inspectionResult, disposedResult] = await Promise.all([
      supabase.from('property_inspections').select('*', { count: 'exact', head: true }),
      supabase.from('property_inspections').select('*', { count: 'exact', head: true }).is('disposal_method', null),
      supabase.from('property_inspections').select('*', { count: 'exact', head: true }).not('disposal_method', 'is', null)
    ])
    const normalized = (data || []).map(row => ({ ...row, status: row.disposal_method ? 'Disposed' : 'For Inspection' }))
    res.json({
      records: await attachDetails(normalized),
      total: count || 0,
      totalProperties: totalResult.count || 0,
      forInspection: inspectionResult.count || 0,
      disposed: disposedResult.count || 0,
      page,
      pageSize
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

router.get('/available', async (req, res) => {
  try {
    const { data: items, error } = await supabase.from('items')
      .select('id, property_number, article, description, serial_number, cost, quantity, unit, condition, status, classification, fund_cluster, office_name, responsibility_center')
      .eq('condition', 'Unserviceable')
      .order('property_number', { ascending: true })
    if (error) return res.status(500).json({ error: error.message })
    const { data: queued, error: queueError } = await supabase.from('property_inspections').select('item_id')
    if (queueError) return res.status(500).json({ error: queueError.message })
    const queuedIds = new Set((queued || []).map(row => String(row.item_id)))
    res.json((items || []).filter(item => !queuedIds.has(String(item.id))))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// Add one or more existing returned unserviceable inventory records; no duplicate items or returns are created.
router.post('/', async (req, res) => {
  try {
    const requestedIds = Array.isArray(req.body.item_ids)
      ? req.body.item_ids
      : req.body.item_id ? [req.body.item_id] : []
    const itemIds = [...new Set(requestedIds.map(id => String(id).trim()).filter(Boolean))]
    if (!itemIds.length) return res.status(400).json({ error: 'Select at least one inventory property.' })

    const { data: items, error: itemError } = await supabase.from('items')
      .select('id, condition, status')
      .in('id', itemIds)
    if (itemError) return res.status(500).json({ error: itemError.message })
    if ((items || []).length !== itemIds.length) return res.status(404).json({ error: 'One or more selected inventory properties could not be found.' })
    const notUnserviceable = (items || []).filter(item => item.condition !== 'Unserviceable')
    if (notUnserviceable.length) return res.status(400).json({ error: 'Only returned properties marked Unserviceable can be added to inspection and disposal.' })

    const { data: queued, error: queueError } = await supabase.from('property_inspections')
      .select('item_id').in('item_id', itemIds)
    if (queueError) return res.status(500).json({ error: queueError.message })
    const queuedIds = new Set((queued || []).map(row => String(row.item_id)))
    const newIds = itemIds.filter(id => !queuedIds.has(id))
    if (!newIds.length) return res.status(409).json({ error: 'All selected properties are already in the inspection list.' })

    const { data, error } = await supabase.from('property_inspections')
      .insert(newIds.map(item_id => ({ item_id, source: 'Administrator', status: 'For Inspection' })))
      .select()
    if (error) return res.status(error.code === '23505' ? 409 : 500).json({ error: error.code === '23505' ? 'One or more properties were already added to the inspection list. Refresh and try again.' : error.message })

    for (const row of data || []) {
      await createAuditLog('Created', row.item_id, null, JSON.stringify(row), 'Added existing inventory property to inspection and disposal list', req.profile?.id)
    }
    res.status(201).json({ added: (data || []).length, records: data || [], skipped: itemIds.length - newIds.length })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

router.put('/:id', async (req, res) => {
  try {
    const { disposal_method, other_details, inspection_date, disposal_date, remarks } = req.body
    const status = disposal_method ? 'Disposed' : 'For Inspection'
    if (disposal_method && !METHODS.includes(disposal_method)) return res.status(400).json({ error: 'Select a valid disposal method.' })
    if (disposal_method === 'Others' && !String(other_details || '').trim()) return res.status(400).json({ error: 'Specify the other disposal method.' })
    if (disposal_method && !disposal_date) return res.status(400).json({ error: 'Enter the disposal date.' })

    const { data: oldRow, error: oldError } = await supabase.from('property_inspections').select('*').eq('id', req.params.id).single()
    if (oldError || !oldRow) return res.status(404).json({ error: 'Inspection record not found.' })

    const updates = {
      disposal_method: disposal_method || null,
      other_details: disposal_method === 'Others' ? String(other_details || '').trim() : null,
      inspection_date: inspection_date || null,
      disposal_date: status === 'Disposed' ? disposal_date : null,
      status,
      remarks: remarks || null,
      inspected_by: req.profile?.id || null,
      updated_at: new Date().toISOString()
    }
    const { data, error } = await supabase.from('property_inspections').update(updates).eq('id', req.params.id).select().single()
    if (error) return res.status(500).json({ error: error.message })

    if (status === 'Disposed') {
      const { error: itemUpdateError } = await supabase.from('items')
        .update({ status: 'Disposed', condition: 'Unserviceable', accountable_employee: null })
        .eq('id', oldRow.item_id)
      if (itemUpdateError) return res.status(500).json({ error: 'Inspection saved, but inventory status could not be updated: ' + itemUpdateError.message })
    }

    await createAuditLog('Updated', oldRow.item_id, JSON.stringify(oldRow), JSON.stringify(data), 'Updated property inspection and disposal decision', req.profile?.id)
    res.json(data)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

module.exports = router
