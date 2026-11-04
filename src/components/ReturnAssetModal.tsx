import React, { useState, useEffect } from 'react'
import { Info } from 'lucide-react'
import Modal from './ui/Modal'
import DateInput from './ui/DateInput'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from './ui/Toast'
import { logAudit } from '../utils/auditLogger'
import { ASSET_STATUSES } from '../utils/constants'
import type { Asset, AssetStatus } from '../types'

interface Props {
  open: boolean
  onClose: () => void
  onReturned: () => void
  asset: Asset
}

const RETURN_REASONS = ['Resigned', 'Transferred', 'Defective', 'End of Assignment', 'Upgrade/Replacement', 'Other']

const ReturnAssetModal: React.FC<Props> = ({ open, onClose, onReturned, asset }) => {
  const { userProfile } = useAuth()
  const toast = useToast()

  const [returnDate, setReturnDate] = useState('')
  const [reason, setReason] = useState('')
  const [returnStatus, setReturnStatus] = useState<AssetStatus>('Available')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setReturnDate(new Date().toISOString().split('T')[0])
      setReason('')
      setReturnStatus('Available')
      setNotes('')
      setErrors({})
    }
  }, [open])

  const handleSave = async () => {
    const errs: Record<string, string> = {}
    if (!returnDate) errs.returnDate = 'Return date is required'
    if (!reason) errs.reason = 'Reason is required'
    if (Object.keys(errs).length > 0) { setErrors(errs); return }

    setSaving(true)
    const employeeName = asset.employees?.name || 'Unknown'

    // 1. Update the asset — clear assignment, set status and return notes
    const { error } = await supabase
      .from('assets')
      .update({
        issued_to_employee_id: null,
        issued_to_branch_id: null,
        date_issued: null,
        status: returnStatus,
        notes: notes || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', asset.id)

    if (error) {
      toast('error', 'Failed to return asset')
      setSaving(false)
      return
    }

    // 2. Write to asset_history
    await supabase.from('asset_history').insert({
      asset_id: asset.id,
      changed_by_name: userProfile?.full_name || userProfile?.email || 'System',
      action: 'Asset Returned',
      previous_value: asset.employees?.name || 'Unknown',
      new_value: returnStatus,
      notes: [reason, returnDate, notes].filter(Boolean).join(' · '),
    })

    // 3. Audit log
    await logAudit({
      userProfile,
      action: 'Asset returned from ' + employeeName,
      assetId: asset.asset_id,
      previousValue: employeeName,
      newValue: returnStatus,
      details: JSON.stringify({ reason, return_date: returnDate, notes }),
    })

    setSaving(false)
    onReturned()
  }

  return (
    <Modal open={open} onClose={onClose} title={`Return Asset — ${asset.asset_id}`} size="md">
      {/* Read-only info row */}
      <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 mb-4 flex items-center gap-2">
        <Info size={15} className="text-blue-500 flex-shrink-0" />
        <p className="text-sm text-blue-700">
          Returning from: <span className="font-semibold">{asset.employees?.name || 'Unknown'}</span>
        </p>
      </div>

      <div className="space-y-4">
        {/* Return Date */}
        <div>
          <label className="label">Return Date <span className="text-red-500">*</span></label>
          <DateInput value={returnDate} onChange={v => { setReturnDate(v); setErrors(e => ({ ...e, returnDate: '' })) }} />
          {errors.returnDate && <p className="text-xs text-red-500 mt-1">{errors.returnDate}</p>}
        </div>

        {/* Reason */}
        <div>
          <label className="label">Reason <span className="text-red-500">*</span></label>
          <select
            className={`input ${errors.reason ? 'border-red-400' : ''}`}
            value={reason}
            onChange={e => { setReason(e.target.value); setErrors(er => ({ ...er, reason: '' })) }}
          >
            <option value="">Select reason...</option>
            {RETURN_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
          {errors.reason && <p className="text-xs text-red-500 mt-1">{errors.reason}</p>}
        </div>

        {/* Asset Status After Return */}
        <div>
          <label className="label">Asset Status After Return</label>
          <select className="input" value={returnStatus} onChange={e => setReturnStatus(e.target.value as AssetStatus)}>
            {ASSET_STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>

        {/* Notes / Condition on Return */}
        <div>
          <label className="label">Notes / Condition on Return</label>
          <textarea
            className="input resize-none"
            rows={2}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Condition of asset on return..."
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-100">
        <button onClick={onClose} className="btn-secondary">Cancel</button>
        <button onClick={handleSave} disabled={saving} className="btn-primary">
          {saving ? 'Saving...' : 'Confirm Return'}
        </button>
      </div>
    </Modal>
  )
}

export default ReturnAssetModal
