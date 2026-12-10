
const express = require('express')
const router = express.Router()
const supabase = require('../supabase')
const createAuditLog = require('../middleware/auditLog')

// ==========================================
// PENDING ISSUANCE COUNT
// Counts approved requests that do not yet have
// a linked property receipt.
// ==========================================
router.get('/pending-issuance-count', async (req, res) => {
  try {
    // Newly assigned properties that still need their first receipt.
    const { data: items, error: itemError } = await supabase
      .from('items')
      .select('id')
      .eq('status', 'Issued')
      .not('accountable_employee', 'is', null)
      .neq('accountable_employee', '')

    if (itemError) {
      console.error('Pending acquisition property lookup failed:', itemError)
      return res.status(500).json({ error: itemError.message })
    }

    const { data: receipts, error: receiptError } = await supabase
      .from('property_receipts')
      .select('item_id')

    if (receiptError) {
      console.error('Pending acquisition receipt lookup failed:', receiptError)
      return res.status(500).json({ error: receiptError.message })
    }

    const receiptedItemIds = new Set(
      (receipts || [])
        .filter(receipt => receipt.item_id)
        .map(receipt => String(receipt.item_id))
    )

    const pendingAcquisitionCount = (items || []).filter(item =>
      !receiptedItemIds.has(String(item.id))
    ).length

    res.json({
      count: pendingAcquisitionCount,
      acquisition_count: pendingAcquisitionCount
    })
  } catch (error) {
    console.error('Pending issuance count failed:', error)
    res.status(500).json({ error: 'Failed to load pending issuance count' })
  }
})

// ==========================================
// GET ALL RECEIPTS
// ==========================================
router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('property_receipts')
      .select(`
        *,
        items (
          id, property_number, article, description, model_number, serial_number,
          cost, acquisition_date, quantity, condition, status,
          accountable_employee, responsibility_center, fund_cluster, unit
        ),
        users (id, full_name)
      `)
      .order('created_at', { ascending: false })

    if (error) {
      return res.status(500).json({ error: error.message })
    }

    res.json(data || [])
  } catch (error) {
    console.log(error)
    res.status(500).json({ error: 'Failed to load receipts' })
  }
})

// ==========================================
// GET ONE RECEIPT
// ==========================================
router.get('/:id', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('property_receipts')
      .select(`
        *,
        items (
          id, property_number, article, description, model_number, serial_number,
          cost, acquisition_date, quantity, condition, status,
          accountable_employee, responsibility_center, fund_cluster, unit
        ),
        users (id, full_name, office_id)
      `)
      .eq('id', req.params.id)
      .single()

    if (error || !data) {
      return res.status(404).json({ error: 'Receipt not found' })
    }

    res.json(data)
  } catch (error) {
    console.log(error)
    res.status(500).json({ error: 'Failed to load receipt' })
  }
})

// ==========================================
// CREATE RECEIPT - ONE UNIT PER APPROVED REQUEST OR ASSIGNED PROPERTY
// ==========================================
router.post('/', async (req, res) => {
  try {
    const {
      item_ids,
      item_id,
      transaction_type = 'Acquisition',
      receipt_type,
      receipt_number,
      date_issued,
      remarks
    } = req.body

    const selectedIds = [...new Set((Array.isArray(item_ids) ? item_ids : item_id ? [item_id] : []).map(String))]
    if (transaction_type !== 'Acquisition' || !selectedIds.length) {
      return res.status(400).json({ error: 'Select at least one property for an acquisition receipt.' })
    }
    if (!['PAR', 'ICS'].includes(receipt_type)) {
      return res.status(400).json({ error: 'Receipt type must be PAR or ICS' })
    }

    const { data: items, error: itemError } = await supabase
      .from('items')
      .select('id, description, property_number, quantity, status, accountable_employee, cost, condition')
      .in('id', selectedIds)
    if (itemError) return res.status(500).json({ error: itemError.message })
    if (!items || items.length !== selectedIds.length) {
      return res.status(404).json({ error: 'One or more selected properties were not found.' })
    }

    // A property can have only one currently active issuance receipt.
    // Previous receipts remain in history after a transfer because their
    // status is changed to "Transferred".
    const { data: activeReceipts, error: activeReceiptError } = await supabase
      .from('property_receipts')
      .select('item_id')
      .in('item_id', selectedIds)
      .eq('status', 'Issued')

    if (activeReceiptError) {
      return res.status(500).json({ error: activeReceiptError.message })
    }

    if (activeReceipts && activeReceipts.length > 0) {
      const duplicateItemIds = new Set(activeReceipts.map(receipt => String(receipt.item_id)))
      const duplicateItems = items
        .filter(item => duplicateItemIds.has(String(item.id)))
        .map(item => item.property_number || item.description || String(item.id))

      return res.status(409).json({
        error: 'A receipt already exists for one or more selected properties that are currently issued. Refresh the list and check the existing receipt before creating another.',
        duplicate_items: duplicateItems
      })
    }

    const employeeNames = [...new Set(items.map(item => String(item.accountable_employee || '').trim()))]
    if (employeeNames.length !== 1 || !employeeNames[0]) {
      return res.status(400).json({ error: 'Select properties assigned to the same employee.' })
    }
    for (const item of items) {
      if (String(item.status || '').trim().toLowerCase() !== 'issued' ||
          String(item.condition || '').trim().toLowerCase() === 'unserviceable') {
        return res.status(400).json({ error: 'Only issued, serviceable properties can receive an acquisition receipt.' })
      }
    }
    const expectedReceiptType = Number(items[0].cost || 0) >= 50000 ? 'PAR' : 'ICS'
    if (receipt_type !== expectedReceiptType || items.some(item =>
      (Number(item.cost || 0) >= 50000 ? 'PAR' : 'ICS') !== expectedReceiptType
    )) {
      return res.status(400).json({ error: 'Select properties of the same receipt type (PAR or ICS).' })
    }

    const { data: recipients, error: recipientError } = await supabase
      .from('users')
      .select('id, full_name')
      .eq('full_name', employeeNames[0])
      .limit(2)
    if (recipientError) return res.status(500).json({ error: recipientError.message })
    if (recipients?.length !== 1) {
      return res.status(400).json({ error: 'The accountable employee must match exactly one registered user.' })
    }

    let finalReceiptNumber = String(receipt_number || '').trim()
    if (!finalReceiptNumber) {
      const { data: existingReceipts, error: numberError } = await supabase
        .from('property_receipts')
        .select('receipt_number')
      if (numberError) return res.status(500).json({ error: 'Unable to generate receipt number' })
      let highestNumber = -1
      for (const row of existingReceipts || []) {
        const match = String(row.receipt_number || '').match(/^(\d{5})-(\d{4})$/)
        if (match) highestNumber = Math.max(highestNumber, Number(match[1]) * 10000 + Number(match[2]))
      }
      const next = highestNumber + 1
      finalReceiptNumber = String(Math.floor(next / 10000)).padStart(5, '0') + '-' + String(next % 10000).padStart(4, '0')
    }

    const recipient = recipients[0]
    const rows = items.map(item => ({
      item_id: item.id,
      transaction_type: 'Acquisition',
      receipt_type,
      receipt_number: finalReceiptNumber,
      issued_to: recipient.id,
      quantity: 1,
      date_issued: date_issued || new Date().toISOString().split('T')[0],
      remarks: remarks || null,
      status: 'Issued'
    }))
    const { data: created, error: createError } = await supabase
      .from('property_receipts')
      .insert(rows)
      .select()
    if (createError) return res.status(500).json({ error: createError.message })

    for (const receipt of created || []) {
      const item = items.find(row => String(row.id) === String(receipt.item_id))
      try {
        await createAuditLog(
          'Issued',
          receipt.item_id,
          JSON.stringify({ description: item?.description, property_number: item?.property_number, status: item?.status, accountable_employee: item?.accountable_employee }),
          JSON.stringify({ description: item?.description, property_number: item?.property_number, receipt_number: finalReceiptNumber, receipt_type, accountable_employee: recipient.full_name, from_employee: 'Property Office', to_employee: recipient.full_name, quantity: 1, old_quantity: item?.quantity, new_quantity: item?.quantity, status: item?.status }),
          `Created ${receipt_type} receipt ${finalReceiptNumber} for ${item?.description}`,
          req.profile?.id
        )
      } catch (auditError) {
        console.log('Audit log error:', auditError)
      }
    }

    res.status(201).json({ message: 'Receipt created successfully', receipt_number: finalReceiptNumber, receipts: created || [] })
  } catch (error) {
    console.log(error)
    res.status(500).json({ error: 'Failed to create receipt' })
  }
})

// ==========================================
// UPDATE RECEIPT DETAILS
// ==========================================
router.put('/:id', async (req, res) => {
  try {
    const {
      receipt_type,
      receipt_number,
      date_issued,
      remarks,
      status
    } = req.body

    if (!['PAR', 'ICS'].includes(receipt_type)) {
      return res.status(400).json({
        error: 'Receipt type must be PAR or ICS'
      })
    }

    if (!receipt_number || !String(receipt_number).trim()) {
      return res.status(400).json({
        error: 'Receipt number is required'
      })
    }

    const {
      data: existingReceipt,
      error: findError
    } = await supabase
      .from('property_receipts')
      .select('*')
      .eq('id', req.params.id)
      .single()

    if (findError || !existingReceipt) {
      return res.status(404).json({
        error: 'Receipt not found'
      })
    }

    const updates = {
      receipt_type,
      receipt_number: String(receipt_number).trim(),
      date_issued: date_issued || null,
      remarks: remarks || null
    }

    if (status !== undefined) {
      updates.status = status
    }

    const {
      data: updatedReceipt,
      error: updateError
    } = await supabase
      .from('property_receipts')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single()

    if (updateError) {
      return res.status(500).json({
        error: updateError.message
      })
    }

    try {
      await createAuditLog(
        'Updated',
        existingReceipt.item_id,
        JSON.stringify({
          receipt_number: existingReceipt.receipt_number,
          receipt_type: existingReceipt.receipt_type,
          date_issued: existingReceipt.date_issued,
          remarks: existingReceipt.remarks,
          status: existingReceipt.status
        }),
        JSON.stringify({
          receipt_number: updatedReceipt.receipt_number,
          receipt_type: updatedReceipt.receipt_type,
          date_issued: updatedReceipt.date_issued,
          remarks: updatedReceipt.remarks,
          status: updatedReceipt.status
        }),
        `Updated receipt ${updatedReceipt.receipt_number}`,
        req.profile?.id
      )
    } catch (auditError) {
      console.log('Audit log error:', auditError)
    }

    res.json({
      message: 'Receipt updated successfully',
      receipt: updatedReceipt
    })
  } catch (error) {
    console.log(error)
    res.status(500).json({
      error: 'Failed to update receipt'
    })
  }
})

// ==========================================
// DELETE RECEIPT AND RESTORE STOCK
// ==========================================
router.delete('/:id', async (req, res) => {
  try {
    const {
      data: receipt,
      error: receiptError
    } = await supabase
      .from('property_receipts')
      .select('*')
      .eq('id', req.params.id)
      .single()

    if (receiptError || !receipt) {
      return res.status(404).json({
        error: 'Receipt not found'
      })
    }

    // Keep receipt history intact. A receipt linked to a return,
    // a return request, or a transfer must not be deleted.
    const linkedChecks = [
      { table: 'item_returns', label: 'a recorded property return' },
      { table: 'return_requests', label: 'a property return request' },
      { table: 'item_transfers', label: 'a property transfer' }
    ]

    const blockingRecords = []

    for (const check of linkedChecks) {
      const { data: linkedRows, error: linkedError } = await supabase
        .from(check.table)
        .select('id')
        .eq('property_receipt_id', receipt.id)
        .limit(1)

      if (linkedError) {
        console.error(`Receipt deletion reference check failed for ${check.table}:`, linkedError)
        return res.status(500).json({
          error: `Unable to verify whether this receipt has ${check.label}. Receipt was not deleted.`,
          details: linkedError.message
        })
      }

      if (linkedRows && linkedRows.length > 0) {
        blockingRecords.push(check.label)
      }
    }

    if (blockingRecords.length > 0) {
      return res.status(409).json({
        error: `This receipt cannot be deleted because it has ${blockingRecords.join(', ')}. Keep the receipt to preserve its history.`,
        blocked_by: blockingRecords
      })
    }

    let item = null

    if (receipt.item_id) {
      const { data, error } = await supabase
        .from('items')
        .select('id, description, property_number, quantity, status, accountable_employee')
        .eq('id', receipt.item_id)
        .maybeSingle()

      if (error) {
        return res.status(500).json({
          error: 'Could not load the property linked to this receipt.'
        })
      }

      item = data || null
    }

    const { error: deleteError } = await supabase
      .from('property_receipts')
      .delete()
      .eq('id', req.params.id)

    if (deleteError) {
      console.error('Receipt deletion failed:', deleteError)
      return res.status(500).json({
        error: 'The receipt could not be deleted. Inventory changes were rolled back where possible.',
        details: deleteError.message,
        code: deleteError.code
      })
    }

    try {
      await createAuditLog(
        'Deleted',
        receipt.item_id,
        JSON.stringify({
          description: receipt.item_id ? item?.description : null,
          property_number: item?.property_number,
          receipt_number: receipt.receipt_number,
          receipt_type: receipt.receipt_type,
          quantity: receipt.quantity,
          date_issued: receipt.date_issued,
          status: receipt.status,
          accountable_employee: item?.accountable_employee,
        }),
        JSON.stringify({
          description: item?.description,
          property_number: item?.property_number,
          accountable_employee: item ? null : undefined,
        }),
        `Deleted receipt ${receipt.receipt_number}`,
        req.profile?.id
      )
    } catch (auditError) {
      console.log('Audit log error:', auditError)
    }

    res.json({
      message: 'Receipt deleted and stock restored successfully'
    })
  } catch (error) {
    console.log(error)
    res.status(500).json({
      error: 'Failed to delete receipt'
    })
  }
})

module.exports = router
