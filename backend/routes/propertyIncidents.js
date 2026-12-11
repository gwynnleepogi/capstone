const express = require('express')
const router = express.Router()
const supabase = require('../supabase')
const createAuditLog = require('../middleware/auditLog')

const TYPES = ['Lost', 'Stolen', 'Damaged', 'Destroyed']
const STAFF = ['Teacher', 'Non-Teaching Staff']

router.get('/', async (req, res) => {
  try {
    let q = supabase.from('property_incident_reports').select('*').order('created_at', { ascending: false })
    if (STAFF.includes(req.role)) q = q.eq('reported_by', req.profile.id)
    const { data, error } = await q
    if (error) return res.status(500).json({ error: error.message })
    const ids = [...new Set((data || []).map(x => x.item_id))]
    const receiptIds = [...new Set((data || []).map(x => x.property_receipt_id).filter(Boolean))]
    const people = [...new Set((data || []).flatMap(x => [x.reported_by, x.reviewed_by]).filter(Boolean))]
    const [ir, ur, rr] = await Promise.all([
      ids.length ? supabase.from('items').select('id, property_number, article, description, cost, condition, status, office_name, fund_cluster').in('id', ids) : { data: [], error: null },
      people.length ? supabase.from('users').select('id, full_name, job_title, office_id').in('id', people) : { data: [], error: null },
      receiptIds.length ? supabase.from('property_receipts').select('id, receipt_type, receipt_number, date_issued, status').in('id', receiptIds) : { data: [], error: null }
    ])
    if (ir.error || ur.error || rr.error) return res.status(500).json({ error: ir.error?.message || ur.error?.message || rr.error?.message })
    const items = Object.fromEntries((ir.data || []).map(x => [x.id, x]))
    const users = Object.fromEntries((ur.data || []).map(x => [x.id, x]))
    const receipts = Object.fromEntries((rr.data || []).map(x => [x.id, x]))
    res.json((data || []).map(x => ({ ...x, item: items[x.item_id] || null, receipt: receipts[x.property_receipt_id] || null, reporter: users[x.reported_by] || null, reviewer: users[x.reviewed_by] || null })))
  } catch (e) { res.status(500).json({ error: e.message }) }
})

router.post('/', async (req, res) => {
  try {
    const isAdmin = req.role === 'Administrator'
    if (!isAdmin && !STAFF.includes(req.role)) return res.status(403).json({ error: 'You are not allowed to submit incident reports.' })
    const { item_id, incident_type, incident_date, police_notified, police_station, police_date, circumstances } = req.body
    if (!item_id || !TYPES.includes(incident_type) || !incident_date || !String(circumstances || '').trim()) return res.status(400).json({ error: 'Complete the property, incident type, incident date, and circumstances.' })
    if (police_notified && (!police_station || !police_date)) return res.status(400).json({ error: 'Police station and notification date are required when police were notified.' })

    const { data: item, error: itemError } = await supabase.from('items').select('id, property_number, status').eq('id', item_id).single()
    if (itemError || !item) return res.status(404).json({ error: 'Property not found.' })
    if (['Lost', 'Returned'].includes(item.status)) return res.status(409).json({ error: 'This property is already marked Lost or Returned.' })

    const { data: receipts, error: receiptError } = await supabase.from('property_receipts')
      .select('id, item_id, receipt_number, receipt_type, date_issued, status, issued_to')
      .eq('item_id', item_id).order('date_issued', { ascending: false })
    if (receiptError) return res.status(500).json({ error: receiptError.message })
    const receipt = (receipts || []).find(x => x.status === 'Issued')
    if (!receipt) return res.status(409).json({ error: 'Only properties with an active Issued receipt can be reported. This property has no active issued receipt.' })
    if (!isAdmin && String(receipt.issued_to) !== String(req.profile.id)) return res.status(403).json({ error: 'This property is not currently assigned to your account.' })

    // Only a pending report blocks another submission. Approved reports remain as
    // history, but a recovered property can be reported again if a new incident occurs.
    const { data: duplicate, error: duplicateError } = await supabase.from('property_incident_reports').select('id')
      .eq('item_id', item_id).eq('report_status', 'Pending').maybeSingle()
    if (duplicateError) return res.status(500).json({ error: duplicateError.message })
    if (duplicate) return res.status(409).json({ error: 'An active incident report already exists for this property.' })

    const reporterId = isAdmin ? (receipt.issued_to || req.profile.id) : req.profile.id
    const reportNumber = 'RLSDDSP-' + new Date().getFullYear() + '-' + Date.now().toString().slice(-8)
    const { data: report, error } = await supabase.from('property_incident_reports').insert({
      report_number: reportNumber, item_id, property_receipt_id: receipt.id, reported_by: reporterId,
      incident_type, incident_date, police_notified: Boolean(police_notified),
      police_station: police_notified ? police_station : null, police_date: police_notified ? police_date : null,
      circumstances: String(circumstances).trim(),
      ics_number: receipt.receipt_type === 'ICS' ? receipt.receipt_number : null,
      ics_date: receipt.receipt_type === 'ICS' ? receipt.date_issued : null,
      report_status: isAdmin ? 'Approved' : 'Pending',
      reviewed_by: isAdmin ? req.profile.id : null,
      reviewed_at: isAdmin ? new Date().toISOString() : null,
      review_remarks: isAdmin ? 'Automatically approved because the report was created by an Administrator.' : null
    }).select().single()
    if (error) return res.status(500).json({ error: error.message })

    if (isAdmin) {
      if (incident_type === 'Lost' || incident_type === 'Stolen') {
        const { error: updateError } = await supabase.from('items').update({ status: 'Lost', accountable_employee: null }).eq('id', item_id)
        if (updateError) return res.status(500).json({ error: updateError.message })
        const { error: receiptUpdateError } = await supabase.from('property_receipts').update({ status: 'Lost' }).eq('id', receipt.id)
        if (receiptUpdateError) return res.status(500).json({ error: receiptUpdateError.message })
      } else {
        const { data: accountable, error: userError } = await supabase.from('users').select('office_id').eq('id', reporterId).maybeSingle()
        if (userError) return res.status(500).json({ error: userError.message })
        const { error: returnError } = await supabase.from('item_returns').insert({
          item_id, property_receipt_id: receipt.id, returned_by: reporterId,
          office_id: accountable?.office_id || null, return_date: incident_date,
          condition_after_return: 'Unserviceable', return_reason: incident_type + ' property incident',
          remarks: circumstances
        })
        if (returnError) return res.status(500).json({ error: returnError.message })
        const { error: updateError } = await supabase.from('items').update({ condition: 'Unserviceable', status: 'Returned', accountable_employee: null }).eq('id', item_id)
        if (updateError) return res.status(500).json({ error: updateError.message })
        const { error: receiptUpdateError } = await supabase.from('property_receipts').update({ status: 'Returned' }).eq('id', receipt.id)
        if (receiptUpdateError) return res.status(500).json({ error: receiptUpdateError.message })
        await supabase.from('property_receipts').update({ status: 'Returned' }).eq('item_id', item_id).eq('transaction_type', 'Acquisition')
      }
    }
    await createAuditLog('Created', item_id, null, JSON.stringify(report), (isAdmin ? 'Administrator directly recorded and approved ' : 'Submitted ') + incident_type + ' property incident report ' + reportNumber, req.profile.id)
    res.status(201).json(report)
  } catch (e) { res.status(500).json({ error: e.message }) }
})

router.put('/:id/review', async (req, res) => {
  try {
    if (req.role !== 'Administrator') return res.status(403).json({ error: 'Administrator access required.' })
    const { decision, review_remarks } = req.body
    if (!['Approved', 'Rejected'].includes(decision)) return res.status(400).json({ error: 'Invalid review decision.' })
    const { data: report, error: re } = await supabase.from('property_incident_reports').select('*').eq('id', req.params.id).single()
    if (re || !report) return res.status(404).json({ error: 'Incident report not found.' })
    if (report.report_status !== 'Pending') return res.status(409).json({ error: 'This report has already been reviewed.' })

    if (decision === 'Approved') {
      if (report.incident_type === 'Lost' || report.incident_type === 'Stolen') {
        const { error } = await supabase.from('items').update({ status: 'Lost', accountable_employee: null }).eq('id', report.item_id)
        if (error) return res.status(500).json({ error: error.message })
        const { error: receiptError } = await supabase.from('property_receipts').update({ status: 'Lost' }).eq('id', report.property_receipt_id)
        if (receiptError) return res.status(500).json({ error: receiptError.message })
      } else {
        const { data: reporter, error: userError } = await supabase.from('users').select('office_id').eq('id', report.reported_by).single()
        if (userError) return res.status(500).json({ error: userError.message })
        const { data: prior, error: priorError } = await supabase.from('item_returns').select('id').eq('property_receipt_id', report.property_receipt_id).maybeSingle()
        if (priorError) return res.status(500).json({ error: priorError.message })
        if (!prior) {
          const { error } = await supabase.from('item_returns').insert({
            item_id: report.item_id, property_receipt_id: report.property_receipt_id, returned_by: report.reported_by,
            office_id: reporter.office_id || null, return_date: report.incident_date,
            condition_after_return: 'Unserviceable', return_reason: report.incident_type + ' property incident', remarks: report.circumstances
          })
          if (error) return res.status(500).json({ error: error.message })
        }
        const { error } = await supabase.from('items').update({ condition: 'Unserviceable', status: 'Returned', accountable_employee: null }).eq('id', report.item_id)
        if (error) return res.status(500).json({ error: error.message })
        const { error: receiptError } = await supabase.from('property_receipts').update({ status: 'Returned' }).eq('id', report.property_receipt_id)
        if (receiptError) return res.status(500).json({ error: receiptError.message })
        await supabase.from('property_receipts').update({ status: 'Returned' }).eq('item_id', report.item_id).eq('transaction_type', 'Acquisition')
      }
    }
    const { data, error } = await supabase.from('property_incident_reports').update({
      report_status: decision, reviewed_by: req.profile.id, reviewed_at: new Date().toISOString(),
      review_remarks: String(review_remarks || '').trim() || null
    }).eq('id', report.id).eq('report_status', 'Pending').select().single()
    if (error) return res.status(500).json({ error: error.message })
    await createAuditLog('Updated', report.item_id, JSON.stringify(report), JSON.stringify(data), decision + ' incident report ' + report.report_number, req.profile.id)
    res.json(data)
  } catch (e) { res.status(500).json({ error: e.message }) }
})


router.put('/:id/recover', async (req, res) => {
  try {
    if (req.role !== 'Administrator') return res.status(403).json({ error: 'Administrator access required.' })
    const { recovery_date, condition, remarks } = req.body
    if (!recovery_date || !['Serviceable', 'Unserviceable'].includes(condition)) {
      return res.status(400).json({ error: 'Recovery date and a valid property condition are required.' })
    }
    const { data: report, error: reportError } = await supabase.from('property_incident_reports').select('*').eq('id', req.params.id).single()
    if (reportError || !report) return res.status(404).json({ error: 'Incident report not found.' })
    if (report.report_status !== 'Approved' || !['Lost', 'Stolen'].includes(report.incident_type)) {
      return res.status(409).json({ error: 'Only approved Lost or Stolen reports can be recovered.' })
    }
    const { data: item, error: itemError } = await supabase.from('items').select('id, property_number, status').eq('id', report.item_id).single()
    if (itemError || !item) return res.status(404).json({ error: 'Property not found.' })
    if (item.status !== 'Lost') return res.status(409).json({ error: 'This property is no longer marked Lost. Refresh and check its current status.' })

    const { data: receipt, error: receiptError } = await supabase.from('property_receipts')
      .select('id, issued_to').eq('id', report.property_receipt_id).single()
    if (receiptError || !receipt) return res.status(404).json({ error: 'Original property receipt was not found.' })

    let accountableEmployee = null
    if (condition === 'Serviceable') {
      if (!receipt.issued_to) return res.status(409).json({ error: 'The original receipt has no assigned employee. Update the accountable employee before restoring this property.' })
      const { data: employee, error: employeeError } = await supabase.from('users')
        .select('id, full_name').eq('id', receipt.issued_to).single()
      if (employeeError || !employee) return res.status(404).json({ error: 'The original accountable employee could not be found.' })
      accountableEmployee = employee.full_name
    }

    const nextStatus = condition === 'Serviceable' ? 'Issued' : 'Returned'
    const { data: updated, error: updateError } = await supabase.from('items')
      .update({ status: nextStatus, condition, accountable_employee: accountableEmployee })
      .eq('id', item.id).eq('status', 'Lost').select().single()
    if (updateError || !updated) return res.status(500).json({ error: updateError?.message || 'Unable to update the recovered property.' })

    if (condition === 'Serviceable') {
      const { error: receiptUpdateError } = await supabase.from('property_receipts')
        .update({ status: 'Issued' }).eq('id', receipt.id)
      if (receiptUpdateError) return res.status(500).json({ error: receiptUpdateError.message })
    }

    await createAuditLog('Updated', item.id, JSON.stringify(item), JSON.stringify({ status: nextStatus, condition, accountable_employee: accountableEmployee, recovery_date, remarks: String(remarks || '').trim() || null }),
      'Recovered property ' + (item.property_number || item.id) + ' from incident report ' + report.report_number + ' on ' + recovery_date + '. Condition: ' + condition + (accountableEmployee ? '. Restored accountable employee: ' + accountableEmployee : '') + (remarks ? '. Remarks: ' + String(remarks).trim() : ''), req.profile.id)
    res.json({ message: 'Property recovery recorded.', status: nextStatus, condition, accountable_employee: accountableEmployee })
  } catch (e) { res.status(500).json({ error: e.message }) }
})

module.exports = router
