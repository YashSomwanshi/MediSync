import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface MedicationLogRow {
  id: string
  scheduled_time: string
  status: 'pending' | 'taken' | 'missed' | 'skipped'
  medication_schedules: {
    medications: {
      name: string
      dosage: string
      unit: string
    }
  }
}

interface ReminderSchedulerProps {
  userId: string
}

export default function ReminderScheduler({ userId }: ReminderSchedulerProps) {
  const [activeLog, setActiveLog] = useState<MedicationLogRow | null>(null)
  const [popupType, setPopupType] = useState<'due' | 'missed' | null>(null)

  const timersRef = useRef<number[]>([])

  const todayRange = useMemo(() => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date()
    end.setHours(23, 59, 59, 999)
    return { start: start.toISOString(), end: end.toISOString() }
  }, [])

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    const clearTimers = () => {
      timersRef.current.forEach((id) => window.clearTimeout(id))
      timersRef.current = []
    }

    const openPopup = (log: MedicationLogRow, type: 'due' | 'missed') => {
      setActiveLog(log)
      setPopupType(type)
    }

    const scheduleFromLogs = (logs: MedicationLogRow[]) => {
      clearTimers()
      const now = Date.now()

      logs.forEach((log) => {
        if (log.status !== 'pending') return
        const dueAt = new Date(log.scheduled_time).getTime()
        const msUntilDue = dueAt - now
        const msUntilMissed = dueAt + 5 * 60 * 1000 - now

        // If already due when we load, open appropriate popup immediately
        if (msUntilDue <= 0) {
          if (msUntilMissed > 0) {
            openPopup(log, 'due')
          } else {
            openPopup(log, 'missed')
          }
          return
        }

        // Schedule due popup
        const t1 = window.setTimeout(() => openPopup(log, 'due'), msUntilDue)
        timersRef.current.push(t1)

        // Schedule missed check 5 minutes after due
        const t2 = window.setTimeout(async () => {
          const { data } = await supabase
            .from('medication_logs')
            .select('id, scheduled_time, status, medication_schedules ( medications ( name, dosage, unit ) )')
            .eq('id', log.id)
            .single()
          if (data && data.status === 'pending') {
            openPopup(data as unknown as MedicationLogRow, 'missed')
          }
        }, msUntilMissed)
        timersRef.current.push(t2)
      })
    }

    const loadAndSchedule = async () => {
      // try full join for labels
      const { data, error } = await supabase
        .from('medication_logs')
        .select(`id, scheduled_time, status, medication_schedules ( medications ( name, dosage, unit ) )`)
        .eq('patient_id', userId)
        .gte('scheduled_time', todayRange.start)
        .lte('scheduled_time', todayRange.end)
        .order('scheduled_time', { ascending: true })

      if (cancelled) return

      if (error) {
        // Fallback without joins
        const { data: plain } = await supabase
          .from('medication_logs')
          .select('id, scheduled_time, status')
          .eq('patient_id', userId)
          .gte('scheduled_time', todayRange.start)
          .lte('scheduled_time', todayRange.end)
          .order('scheduled_time', { ascending: true })
        console.debug('[ReminderScheduler] fallback logs count:', (plain || []).length)
        scheduleFromLogs((plain || []) as unknown as MedicationLogRow[])
        return
      }

      console.debug('[ReminderScheduler] loaded logs count:', (data || []).length)
      scheduleFromLogs((data || []) as unknown as MedicationLogRow[])
    }

    // initial
    loadAndSchedule()

    // refresh every 5 minutes to capture newly generated logs/changes
    const refreshId = window.setInterval(loadAndSchedule, 5 * 60 * 1000)

    return () => {
      cancelled = true
      window.clearInterval(refreshId)
      clearTimers()
    }
  }, [userId, todayRange.start, todayRange.end])

  const closePopup = () => {
    setActiveLog(null)
    setPopupType(null)
  }

  const markTaken = async () => {
    if (!activeLog) return
    await supabase
      .from('medication_logs')
      .update({ status: 'taken', actual_time: new Date().toISOString() })
      .eq('id', activeLog.id)
    closePopup()
  }

  const markMissed = async () => {
    if (!activeLog) return
    await supabase
      .from('medication_logs')
      .update({ status: 'missed', actual_time: new Date().toISOString() })
      .eq('id', activeLog.id)
    closePopup()
  }

  const snoozeFive = () => {
    if (!activeLog) return
    const t = window.setTimeout(() => {
      setPopupType('due')
    }, 5 * 60 * 1000)
    timersRef.current.push(t)
    closePopup()
  }

  const medLabel = activeLog
    ? `${activeLog.medication_schedules?.medications?.name || 'Medication'} — ${activeLog.medication_schedules?.medications?.dosage || ''} ${activeLog.medication_schedules?.medications?.unit || ''}`
    : ''

  return (
    <Dialog open={!!activeLog} onOpenChange={(open) => !open && closePopup()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{popupType === 'missed' ? 'Missed Dose' : 'Time to take your medication'}</DialogTitle>
          <DialogDescription>
            {medLabel}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex gap-2 justify-end">
          {popupType === 'missed' ? (
            <>
              <Button variant="secondary" onClick={closePopup}>Close</Button>
              <Button variant="default" onClick={markTaken}>I took it</Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={snoozeFive}>Snooze 5 min</Button>
              <Button variant="destructive" onClick={markMissed}>Mark Missed</Button>
              <Button variant="default" onClick={markTaken}>Mark Taken</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
