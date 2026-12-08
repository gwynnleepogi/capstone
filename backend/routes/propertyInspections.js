const express = require('express')
const router = express.Router()
const supabase = require('../supabase')
const createAuditLog = require('../middleware/auditLog')

const METHODS = ['Sale', 'Transfer to Another Agency', 'Destruction', 'Others']
const STATUSES = ['For Inspection', 'For Disposal', 'Disposed']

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

    const { data, error } = await supabase.from('property_inspections').select('*').order('created_at', { ascending: false })
    if (error) return res.status(500).json({ error: error.message })
    res.json(await attachDetails(data || []))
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

// Add an existing inventory record directly; no duplicate item or return record is created.
router.post('/', async (req, res) => {
  try {
    const { item_id } = req.body
    if (!item_id) return res.status(400).json({ error: 'Select an inventory property.' })

    const { data: item, error: itemError } = await supabase.from('items')
      .select('id, condition, status')
      .eq('id', item_id).single()
    if (itemError || !item) return res.status(404).json({ error: 'Inventory property not found.' })
    if (item.condition !== 'Unserviceable') return res.status(400).json({ error: 'Only unserviceable properties can be added for inspection and disposal.' })

    const { data, error } = await supabase.from('property_inspections')
      .insert({ item_id, source: 'Administrator', status: 'For Inspection' })
      .select().single()
    if (error) return res.status(error.code === '23505' ? 409 : 500).json({ error: error.code === '23505' ? 'This property is already in the inspection list.' : error.message })

    await createAuditLog('Created', item_id, null, JSON.stringify(data), 'Added existing inventory property to inspection and disposal list', req.profile?.id)
    res.status(201).json(data)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

router.put('/:id', async (req, res) => {
  try {
    const { disposal_method, other_details, inspection_date, disposal_date, status, remarks } = req.body
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid inspection status.' })
    if (status !== 'For Inspection' && !METHODS.includes(disposal_method)) return res.status(400).json({ error: 'Select a disposal method.' })
    if (disposal_method === 'Others' && !String(other_details || '').trim()) return res.status(400).json({ error: 'Specify the other disposal method.' })
    if (status === 'Disposed' && !disposal_date) return res.status(400).json({ error: 'Enter the disposal date.' })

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
