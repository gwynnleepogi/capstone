const express = require('express')
const router = express.Router()

const supabase = require('../supabase')
const createAuditLog = require('../middleware/auditLog')

// Teacher / Non-Teaching Staff submit a return request for property issued to them.
// Administrator then Accept (stock is restored) or Reject it (nothing changes).

const STAFF_ROLES = ['Administrator']
const CONDITIONS = ['Serviceable', 'Unserviceable']

function isStaff(req) {
  return STAFF_ROLES.includes(req.role)
}

function staffOnly(req, res, next) {
  if (!isStaff(req)) {
    return res.status(403).json({ error: 'Only Administrator can do this.' })
  }

  next()
}

async function lookup(table, ids, columns) {
  const unique = [...new Set((ids || []).filter(Boolean))]
  if (unique.length === 0) return {}

  const { data, error } = await supabase.from(table).select(columns).in('id', unique)
  if (error) throw new Error(error.message)

  return Object.fromEntries((data || []).map(row => [row.id, row]))
}

async function withDetails(rows) {
  const items = await lookup(
    'items',
    rows.map(r => r.item_id),
    'id, description, property_number, serial_number, condition, status, quantity, unit'
  )
  const receipts = await lookup(
    'property_receipts',
    rows.map(r => r.property_receipt_id),
    'id, receipt_number, quantity, date_issued, status'
  )
  const users = await lookup(
    'users',
    rows.flatMap(r => [r.requested_by, r.reviewed_by]),
    'id, full_name'
  )
  const offices = await lookup('offices', rows.map(r => r.office_id), 'id, office_name')

  return rows.map(r => ({
    ...r,
    items: items[r.item_id] || null,
    property_receipts: receipts[r.property_receipt_id] || null,
    requester: users[r.requested_by] || null,
    reviewer: users[r.reviewed_by] || null,
    offices: offices[r.office_id] || null
  }))
}

// Has this receipt already been returned (by any route)?
async function findExistingReturn(receipt) {
  const { data: existing, error } = await supabase
    .from('item_returns')
    .select('id')
    .eq('property_receipt_id', receipt.id)
    .maybeSingle()

  if (error) return { error: error.message }
  if (existing) return { message: 'This property has already been returned.' }

  const { data: legacy, error: legacyError } = await supabase
    .from('item_returns')
    .select('id')
    .eq('item_id', receipt.item_id)
    .is('property_receipt_id', null)
    .maybeSingle()

  if (legacyError) return { error: legacyError.message }
  if (legacy) {
    return {
      message:
        'This item has an older return record without a linked receipt. Review its stock before recording another return.'
    }
  }

  return {}
}

// ---------------------------------------------------------------------------
// Issued property the logged-in user can still return
// ---------------------------------------------------------------------------
router.get('/eligible', async (req, res) => {
  try {
    const { data: receipts, error } = await supabase
      .from('property_receipts')
      .select('id, item_id, receipt_number, quantity, issued_to, date_issued, status')
      .eq('status', 'Issued')
      .eq('issued_to', req.profile.id)
      .order('created_at', { ascending: false })

    if (error) return res.status(500).json({ error: error.message })

    const { data: returns, error: returnsError } = await supabase
      .from('item_returns')
      .select('property_receipt_id, item_id')

    if (returnsError) return res.status(500).json({ error: returnsError.message })

    const { data: pending, error: pendingError } = await supabase
      .from('return_requests')
      .select('property_receipt_id')
      .eq('status', 'Pending')

    if (pendingError) return res.status(500).json({ error: pendingError.message })

    const { data: pendingTransfers, error: pendingTransfersError } = await supabase
      .from('property_transfer_requests')
      .select('property_receipt_ids')
      .in('status', ['Pending', 'Processing'])

    if (pendingTransfersError) return res.status(500).json({ error: pendingTransfersError.message })

    const pendingTransferReceiptIds = new Set((pendingTransfers || []).flatMap(row => row.property_receipt_ids || []))
    const returnedReceiptIds = new Set((returns || []).map(r => r.property_receipt_id).filter(Boolean))
    const legacyItemIds = new Set(
      (returns || []).filter(r => !r.property_receipt_id).map(r => r.item_id)
    )
    const pendingReceiptIds = new Set((pending || []).map(r => r.property_receipt_id))

    const open = (receipts || []).filter(
      r =>
        !returnedReceiptIds.has(r.id) &&
        !legacyItemIds.has(r.item_id) &&
        !pendingReceiptIds.has(r.id) &&
        !pendingTransferReceiptIds.has(r.id)
    )

    const items = await lookup(
      'items',
      open.map(r => r.item_id),
      'id, description, property_number, serial_number, condition, status, cost, responsibility_center, office_name'
    )

    // Show each physical property only once, even if duplicate receipt rows
    // exist for the same property number. Receipts are newest-first, so the
    // first eligible row is the latest one available to return.
    const seenPropertyNumbers = new Set()
    const uniqueOpen = open.filter(receipt => {
      const item = items[receipt.item_id] || null
      const propertyNumber = String(item?.property_number || '').trim()
      const key = propertyNumber || String(receipt.item_id)

      if (seenPropertyNumbers.has(key)) return false
      seenPropertyNumbers.add(key)
      return true
    })

    res.json(uniqueOpen.map(r => ({ ...r, items: items[r.item_id] || null })))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// ---------------------------------------------------------------------------
// The logged-in user's own return requests
// ---------------------------------------------------------------------------
router.get('/mine', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('return_requests')
      .select('*')
      .eq('requested_by', req.profile.id)
      .order('created_at', { ascending: false })

    if (error) return res.status(500).json({ error: error.message })

    res.json(await withDetails(data || []))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// ---------------------------------------------------------------------------
// Staff: number of pending requests (sidebar badge)
// ---------------------------------------------------------------------------
router.get('/pending-count', staffOnly, async (req, res) => {
  try {
    const { count, error } = await supabase
      .from('return_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'Pending')

    if (error) return res.status(500).json({ error: error.message })

    res.json({ count: count || 0 })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// ---------------------------------------------------------------------------
// Staff: all return requests
// ---------------------------------------------------------------------------
router.get('/', staffOnly, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('return_requests')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) return res.status(500).json({ error: error.message })

    res.json(await withDetails(data || []))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// ---------------------------------------------------------------------------
// Submit a return request
// ---------------------------------------------------------------------------
router.post('/', async (req, res) => {
  try {
    const {
      property_receipt_id,
      property_receipt_ids,
      return_date,
      return_purpose,
      return_reason
    } = req.body
    const receiptIds = [...new Set(
      (Array.isArray(property_receipt_ids) ? property_receipt_ids : [property_receipt_id])
        .filter(Boolean)
        .map(id => String(id))
    )]
    const condition_declared = 'Unserviceable'
    const reason = String(return_reason || '').trim()

    if (!receiptIds.length) {
      return res.status(400).json({ error: 'Please select at least one property to return.' })
    }

    if (!reason) {
      return res.status(400).json({ error: 'Please enter a reason for returning this property.' })
    }

    if (return_purpose && !['Repair', 'Disposal'].includes(return_purpose)) {
      return res.status(400).json({ error: 'Please select a valid property purpose.' })
    }

    const receipts = []
    for (const receiptId of receiptIds) {
      const { data: receipt, error: receiptError } = await supabase
        .from('property_receipts')
        .select('id, item_id, quantity, status, issued_to, receipt_number, items (description, property_number)')
        .eq('id', receiptId)
        .maybeSingle()

      if (receiptError || !receipt) {
        return res.status(404).json({ error: 'One of the selected issued properties could not be found.' })
      }

      if (String(receipt.issued_to) !== String(req.profile.id)) {
        return res.status(403).json({ error: 'You can only return property that was issued to you.' })
      }

      if (receipt.status !== 'Issued') {
        return res.status(400).json({ error: 'Only issued properties can be returned.' })
      }

      const existing = await findExistingReturn(receipt)
      if (existing.error) return res.status(500).json({ error: existing.error })
      if (existing.message) return res.status(409).json({ error: existing.message })

      const { data: openRequest, error: openError } = await supabase
        .from('return_requests')
        .select('id')
        .eq('property_receipt_id', receipt.id)
        .eq('status', 'Pending')
        .maybeSingle()

      if (openError) return res.status(500).json({ error: openError.message })
      if (openRequest) {
        return res.status(409).json({ error: 'A return request for one of the selected properties is already waiting for review.' })
      }

      receipts.push(receipt)
    }

    // A shared created_at value identifies all properties submitted together.
    // This groups the request without requiring a database schema change.
    const batchCreatedAt = new Date().toISOString()
    const requestRows = receipts.map(receipt => ({
      property_receipt_id: receipt.id,
      item_id: receipt.item_id,
      requested_by: req.profile.id,
      office_id: req.profile.office_id || null,
      return_date: return_date || new Date().toISOString().split('T')[0],
      return_purpose: return_purpose || null,
      condition_declared,
      return_reason: reason,
      status: 'Pending',
      created_at: batchCreatedAt
    }))

    const { data: created, error: insertError } = await supabase
      .from('return_requests')
      .insert(requestRows)
      .select()

    if (insertError) {
      if (insertError.code === '23505') {
        return res.status(409).json({ error: 'A return request for one of the selected properties is already waiting for review.' })
      }
      return res.status(500).json({ error: insertError.message })
    }

    for (const receipt of receipts) {
      await createAuditLog(
        'Requested',
        receipt.item_id,
        null,
        JSON.stringify({
          description: receipt.items?.description,
          property_number: receipt.items?.property_number,
          receipt_number: receipt.receipt_number,
          status: 'Pending',
          condition_declared,
          return_date: return_date || new Date().toISOString().split('T')[0],
          return_purpose: return_purpose || null,
          return_reason: reason
        }),
        `${req.profile.full_name || 'A user'} requested to return ${receipt.items?.description || 'property'} (receipt ${receipt.receipt_number})`,
        req.profile.id
      )
    }

    res.status(201).json({
      message: 'Return request submitted.',
      batch_created_at: batchCreatedAt,
      requests: created || []
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// ---------------------------------------------------------------------------
// Staff: ACCEPT -> record the return and put the stock back
// ---------------------------------------------------------------------------
router.patch('/:id/accept', staffOnly, async (req, res) => {
  const requestId = req.params.id

  try {
    const { condition_after_return, review_remarks } = req.body

    const { data: request, error: requestError } = await supabase
      .from('return_requests')
      .select('*')
      .eq('id', requestId)
      .maybeSingle()

    if (requestError) return res.status(500).json({ error: requestError.message })
    if (!request) return res.status(404).json({ error: 'Return request not found.' })

    if (request.status !== 'Pending') {
      return res.status(400).json({
        error: `Only pending requests can be accepted. Current status: ${request.status}`
      })
    }

    // Every accepted return is automatically classified as Unserviceable.
    // The requester's declared condition is kept for reference only.
    const finalCondition = 'Unserviceable'

    // Claim the request first so two people cannot accept it at the same time.
    const reviewFields = {
      status: 'Accepted',
      reviewed_by: req.profile.id,
      reviewed_at: new Date().toISOString(),
      review_remarks: String(review_remarks || '').trim() || null,
      condition_after_return: finalCondition
    }

    const { data: claimed, error: claimError } = await supabase
      .from('return_requests')
      .update(reviewFields)
      .eq('id', requestId)
      .eq('status', 'Pending')
      .select()
      .maybeSingle()

    if (claimError) return res.status(500).json({ error: claimError.message })
    if (!claimed) {
      return res.status(409).json({ error: 'This request was already reviewed. Refresh and try again.' })
    }

    const revert = async message => {
      await supabase
        .from('return_requests')
        .update({
          status: 'Pending',
          reviewed_by: null,
          reviewed_at: null,
          review_remarks: null,
          condition_after_return: null,
          item_return_id: null
        })
        .eq('id', requestId)

      return message
    }

    const { data: receipt, error: receiptError } = await supabase
      .from('property_receipts')
      .select('id, item_id, quantity, status, receipt_number')
      .eq('id', request.property_receipt_id)
      .single()

    if (receiptError || !receipt) {
      return res.status(404).json({ error: await revert('The issued receipt could not be found.') })
    }

    if (receipt.status !== 'Issued') {
      return res.status(400).json({ error: await revert('This property is no longer in Issued status.') })
    }

    const existing = await findExistingReturn(receipt)
    if (existing.error) return res.status(500).json({ error: await revert(existing.error) })
    if (existing.message) return res.status(409).json({ error: await revert(existing.message) })

    const receiptQuantity = Number(receipt.quantity)
    if (!Number.isInteger(receiptQuantity) || receiptQuantity < 1) {
      return res.status(400).json({ error: await revert('The issued receipt quantity is invalid.') })
    }

    const { data: item, error: itemError } = await supabase
      .from('items')
      .select('id, description, property_number, quantity, status')
      .eq('id', receipt.item_id)
      .single()

    if (itemError || !item) {
      return res.status(404).json({ error: await revert('Inventory item not found.') })
    }

    const currentQuantity = Number(item.quantity ?? 0)
    const updatedQuantity = currentQuantity + receiptQuantity

    if (!Number.isInteger(currentQuantity) || currentQuantity < 0 || !Number.isSafeInteger(updatedQuantity)) {
      return res.status(400).json({ error: await revert('The inventory quantity is invalid.') })
    }

    const { data: newReturn, error: returnError } = await supabase
      .from('item_returns')
      .insert([{
        item_id: receipt.item_id,
        property_receipt_id: receipt.id,
        returned_by: request.requested_by || null,
        office_id: request.office_id || null,
        return_date: request.return_date || new Date().toISOString().split('T')[0],
        condition_after_return: finalCondition,
        return_purpose: request.return_purpose || null,
        return_reason: request.return_reason || null,
        remarks: ['Return request accepted', request.remarks, reviewFields.review_remarks]
          .filter(Boolean)
          .join(' - ')
      }])
      .select()
      .single()

    if (returnError) {
      const message = returnError.code === '23505'
        ? 'This property has already been returned.'
        : returnError.message

      return res.status(returnError.code === '23505' ? 409 : 500).json({ error: await revert(message) })
    }

    const { data: closedReceipt, error: closeReceiptError } = await supabase
      .from('property_receipts')
      .update({ status: 'Returned' })
      .eq('id', receipt.id)
      .eq('status', 'Issued')
      .select('id')
      .maybeSingle()

    if (closeReceiptError || !closedReceipt) {
      await supabase.from('item_returns').delete().eq('id', newReturn.id)
      const message = closeReceiptError?.message || 'The receipt status changed before the return could be completed.'
      return res.status(closeReceiptError ? 500 : 409).json({ error: await revert(message) })
    }

    const { error: relatedReceiptsError } = await supabase
      .from('property_receipts')
      .update({ status: 'Returned' })
      .eq('item_id', receipt.item_id)
      .eq('transaction_type', 'Acquisition')

    if (relatedReceiptsError) {
      await supabase.from('property_receipts').update({ status: 'Issued' }).eq('id', receipt.id)
      await supabase.from('item_returns').delete().eq('id', newReturn.id)
      return res.status(500).json({
        error: await revert('Related receipt statuses could not be synchronized: ' + relatedReceiptsError.message)
      })
    }

    let itemUpdate = supabase
      .from('items')
      .update({
        condition: finalCondition,
        status: 'Returned',
        accountable_employee: null,
        quantity: updatedQuantity
      })
      .eq('id', receipt.item_id)

    // Only apply if the stock has not changed since we read it.
    if (item.quantity !== null && item.quantity !== undefined) {
      itemUpdate = itemUpdate.eq('quantity', item.quantity)
    }

    const { data: updatedItem, error: itemUpdateError } = await itemUpdate
      .select('id')
      .maybeSingle()

    if (itemUpdateError || !updatedItem) {
      await supabase.from('item_returns').delete().eq('id', newReturn.id)
      await supabase.from('property_receipts').update({ status: 'Issued' }).eq('id', receipt.id)

      const message = itemUpdateError
        ? `The item could not be updated: ${itemUpdateError.message}`
        : 'The item stock changed while accepting this return. Please try again.'

      return res.status(itemUpdateError ? 500 : 409).json({ error: await revert(message) })
    }

    const { data: finalRequest, error: finalError } = await supabase
      .from('return_requests')
      .update({ item_return_id: String(newReturn.id) })
      .eq('id', requestId)
      .select()
      .single()

    if (finalError) {
      console.log('Could not link return request to return record:', finalError.message)
    }

    await createAuditLog(
      'Accepted',
      receipt.item_id,
      JSON.stringify({
        description: item.description,
        property_number: item.property_number,
        receipt_number: receipt.receipt_number,
        status: request.status,
        condition_declared: request.condition_declared,
        return_reason: request.return_reason
      }),
      JSON.stringify({
        description: item.description,
        property_number: item.property_number,
        receipt_number: receipt.receipt_number,
        status: 'Accepted',
        condition_after_return: finalCondition,
        quantity: updatedQuantity,
        return_date: request.return_date,
        return_reason: request.return_reason,
        review_remarks: reviewFields.review_remarks
      }),
      `Accepted return request for ${item.description}; restored quantity ${receiptQuantity}; condition ${finalCondition}`,
      req.profile.id
    )

    const [detailed] = await withDetails([finalRequest || claimed])
    res.json(detailed)
  } catch (error) {
    console.log(error)
    res.status(500).json({ error: error.message })
  }
})

// ---------------------------------------------------------------------------
// Staff: REJECT -> nothing changes in stock, the property stays with the user
// ---------------------------------------------------------------------------
router.patch('/:id/reject', staffOnly, async (req, res) => {
  try {
    const reason = String(req.body.review_remarks || '').trim()

    if (!reason) {
      return res.status(400).json({ error: 'Please give a reason for rejecting this return.' })
    }

    const { data: request, error: requestError } = await supabase
      .from('return_requests')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle()

    if (requestError) return res.status(500).json({ error: requestError.message })
    if (!request) return res.status(404).json({ error: 'Return request not found.' })

    // Resolve the item separately because return_requests.item_id does not
    // have a PostgREST relationship exposed to items in this database.
    const [detailedRequest] = await withDetails([request])
    const requestItem = detailedRequest.items

    if (request.status !== 'Pending') {
      return res.status(400).json({
        error: `Only pending requests can be rejected. Current status: ${request.status}`
      })
    }

    const { data: updated, error } = await supabase
      .from('return_requests')
      .update({
        status: 'Rejected',
        reviewed_by: req.profile.id,
        reviewed_at: new Date().toISOString(),
        review_remarks: reason
      })
      .eq('id', req.params.id)
      .eq('status', 'Pending')
      .select()
      .maybeSingle()

    if (error) return res.status(500).json({ error: error.message })
    if (!updated) {
      return res.status(409).json({ error: 'This request was already reviewed. Refresh and try again.' })
    }

    await createAuditLog(
      'Rejected',
      request.item_id,
      JSON.stringify({
        description: requestItem?.description,
        property_number: requestItem?.property_number,
        status: request.status,
        condition_declared: request.condition_declared,
        return_reason: request.return_reason
      }),
      JSON.stringify({
        description: requestItem?.description,
        property_number: requestItem?.property_number,
        status: 'Rejected',
        condition_declared: request.condition_declared,
        review_remarks: reason
      }),
      `Rejected return request for ${requestItem?.description || 'property'}: ${reason}`,
      req.profile.id
    )

    const [detailed] = await withDetails([updated])
    res.json(detailed)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// ---------------------------------------------------------------------------
// Requester: cancel their own pending request
// ---------------------------------------------------------------------------
router.patch('/:id/cancel', async (req, res) => {
  try {
    const { data: request, error: requestError } = await supabase
      .from('return_requests')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle()

    if (requestError) return res.status(500).json({ error: requestError.message })
    if (!request) return res.status(404).json({ error: 'Return request not found.' })

    if (String(request.requested_by) !== String(req.profile.id)) {
      return res.status(403).json({ error: 'You can only cancel your own return requests.' })
    }

    if (request.status !== 'Pending') {
      return res.status(400).json({ error: `Only pending requests can be cancelled. Current status: ${request.status}` })
    }

    const { data: updated, error } = await supabase
      .from('return_requests')
      .update({ status: 'Cancelled' })
      .eq('id', req.params.id)
      .eq('status', 'Pending')
      .select()
      .maybeSingle()

    if (error) return res.status(500).json({ error: error.message })
    if (!updated) {
      return res.status(409).json({ error: 'This request was already reviewed.' })
    }

    const itemMap = await lookup(
      'items',
      [request.item_id],
      'id, description, property_number'
    )
    const item = itemMap[request.item_id] || null

    await createAuditLog(
      'Cancelled',
      request.item_id,
      JSON.stringify({
        description: item?.description,
        property_number: item?.property_number,
        status: request.status,
        condition_declared: request.condition_declared,
        return_reason: request.return_reason
      }),
      JSON.stringify({
        description: item?.description,
        property_number: item?.property_number,
        status: 'Cancelled'
      }),
      `Cancelled return request for ${item?.description || 'property'}`,
      req.profile.id
    )

    res.json(updated)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})


/* Administrator: delete a return request without deleting an accepted return record. */
router.delete('/:id', staffOnly, async (req, res) => {
  try {
    const { data: request, error: requestError } = await supabase
      .from('return_requests')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle()

    if (requestError) return res.status(500).json({ error: requestError.message })
    if (!request) return res.status(404).json({ error: 'Return request not found.' })

    // Accepted requests are part of the completed return history. Keep the
    // request linked to its return record and ARRP; do not delete it.
    if (request.status === 'Accepted' || request.item_return_id) {
      return res.status(409).json({
        error: 'This return request is linked to a completed return. Keep it to preserve the return history and ARRP.'
      })
    }

    const itemMap = await lookup('items', [request.item_id], 'id, description, property_number')
    const item = itemMap[request.item_id] || null

    const { error: deleteError } = await supabase
      .from('return_requests')
      .delete()
      .eq('id', request.id)

    if (deleteError) return res.status(500).json({ error: deleteError.message })

    try {
      await createAuditLog(
        'Deleted Return Request',
        request.item_id,
        JSON.stringify({
          description: item?.description,
          property_number: item?.property_number,
          request_status: request.status,
          return_reason: request.return_reason,
          requested_by: request.requested_by
        }),
        null,
        'Deleted ' + request.status + ' return request for ' + (item?.description || 'property') +
          (request.status === 'Accepted' ? '. The recorded return was kept.' : '.'),
        req.profile.id
      )
    } catch (auditError) {
      console.log('Return request deletion audit log error:', auditError)
    }

    return res.json({
      message: request.status === 'Accepted'
        ? 'Return request deleted. The accepted return record and inventory changes were kept.'
        : 'Return request deleted.',
      kept_return_record: request.status === 'Accepted'
    })
  } catch (error) {
    return res.status(500).json({ error: error.message })
  }
})

module.exports = router
