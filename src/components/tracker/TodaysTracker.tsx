import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { CheckCircle, Clock, XCircle, AlertCircle, Pill } from 'lucide-react'

interface MedicationLog {
  id: string
  scheduled_time: string
  status: 'pending' | 'taken' | 'missed' | 'skipped'
  actual_time?: string
  notes?: string
  medication_schedules: {
    medications: { name: string; dosage: string; unit: string; instructions?: string }
  }
}

interface Props { userId: string }

export default function TodaysTracker({ userId }: Props) {
  const [logs, setLogs] = useState<MedicationLog[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<MedicationLog | null>(null)
  const [action, setAction] = useState<'taken' | 'missed' | 'skipped' | null>(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  const todayRange = useMemo(() => {
    const start = new Date(); start.setHours(0,0,0,0)
    const end = new Date(); end.setHours(23,59,59,999)
    return { start: start.toISOString(), end: end.toISOString() }
  }, [])

  useEffect(() => {
    if (!userId) return
    const load = async () => {
      setLoading(true)
      try {
        const { data, error } = await supabase
          .from('medication_logs')
          .select('id, scheduled_time, status, actual_time, medication_schedules ( medications ( name, dosage, unit, instructions ) )')
          .eq('patient_id', userId)
          .gte('scheduled_time', todayRange.start)
          .lte('scheduled_time', todayRange.end)
          .order('scheduled_time', { ascending: true })
        if (error) throw error
        setLogs((data || []) as unknown as MedicationLog[])
      } catch (e) {
        console.error(e)
        toast({ variant: 'destructive', title: 'Error', description: 'Failed to load today\'s trackers' })
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [userId, todayRange.start, todayRange.end, toast])

  const formatTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  const iconFor = (status: string) => {
    switch (status) {
      case 'taken': return <CheckCircle className="w-5 h-5 text-green-500" />
      case 'missed': return <XCircle className="w-5 h-5 text-red-500" />
      case 'skipped': return <AlertCircle className="w-5 h-5 text-yellow-500" />
      default: return <Clock className="w-5 h-5 text-blue-500" />
    }
  }

  const badgeFor = (status: MedicationLog['status']) => {
    const v = { taken: 'default', missed: 'destructive', skipped: 'secondary', pending: 'outline' } as const
    return <Badge variant={v[status] || 'outline'}>{status[0].toUpperCase() + status.slice(1)}</Badge>
  }

  const updateStatus = async () => {
    if (!selected || !action) return
    setSaving(true)
    try {
      const updates: any = { status: action }
      if (action === 'taken' || action === 'missed') updates.actual_time = new Date().toISOString()
      if (notes) updates.notes = notes
      const { error } = await supabase.from('medication_logs').update(updates).eq('id', selected.id)
      if (error) throw error
      toast({ title: 'Updated', description: `Marked as ${action}` })
      // refresh
      const copy = logs.map(l => l.id === selected.id ? { ...l, ...updates } : l)
      setLogs(copy)
      setSelected(null); setAction(null); setNotes('')
    } catch (e) {
      console.error(e)
      toast({ variant: 'destructive', title: 'Update failed', description: 'Please try again' })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Today's Tracker</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse space-y-4">
            {[1,2,3].map(i => <div key={i} className="h-16 bg-muted rounded" />)}
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Pill className="w-5 h-5" /> Today's Tracker</CardTitle>
        <CardDescription>Track and update today’s doses</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {logs.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">No doses scheduled for today.</div>
        ) : (
          <div className="space-y-3">
            {logs.map(log => (
              <div key={log.id} className="border rounded-lg p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {iconFor(log.status)}
                  <div>
                    <div className="font-medium">{log.medication_schedules.medications.name}</div>
                    <div className="text-sm text-muted-foreground">
                      {log.medication_schedules.medications.dosage} {log.medication_schedules.medications.unit}
                      {' • '}<span className="font-medium">{formatTime(log.scheduled_time)}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {badgeFor(log.status)}
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button size="sm" variant="outline" onClick={() => setSelected(log)}>Update</Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Update Status</DialogTitle>
                        <DialogDescription>
                          {log.medication_schedules.medications.name} at {formatTime(log.scheduled_time)}
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-2">
                        <Label>Status</Label>
                        <div className="flex gap-2">
                          <Button variant={action==='taken'?'default':'outline'} size="sm" onClick={() => setAction('taken')}>Taken</Button>
                          <Button variant={action==='missed'?'default':'outline'} size="sm" onClick={() => setAction('missed')}>Missed</Button>
                          <Button variant={action==='skipped'?'default':'outline'} size="sm" onClick={() => setAction('skipped')}>Skipped</Button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="notes">Notes (optional)</Label>
                        <Textarea id="notes" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Add any notes..." />
                      </div>
                      <DialogFooter>
                        <Button onClick={updateStatus} disabled={!action || saving}>{saving ? 'Saving...' : 'Save'}</Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}


