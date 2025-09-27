import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { NotificationService } from '@/services/notificationService'
import { CheckCircle, Clock, XCircle, AlertCircle, Pill, Plus } from 'lucide-react'

interface MedicationLog {
  id: string
  scheduled_time: string
  status: 'pending' | 'taken' | 'missed' | 'skipped'
  notes?: string
  actual_time?: string
  medication_schedules: {
    medications: {
      name: string
      dosage: string
      unit: string
      instructions?: string
    }
  }
}

interface MedicationTrackerProps {
  userId: string
}

export default function MedicationTracker({ userId }: MedicationTrackerProps) {
  const [medications, setMedications] = useState<MedicationLog[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedMedication, setSelectedMedication] = useState<MedicationLog | null>(null)
  const [notes, setNotes] = useState('')
  const [action, setAction] = useState<'taken' | 'missed' | 'skipped' | null>(null)
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const notifiedRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    loadTodaysMedications()
  }, [userId])

  // In-app 5-minute pre-reminder popups for pending meds
  useEffect(() => {
    if (!medications || medications.length === 0) return

    const checkAndNotify = () => {
      const now = new Date().getTime()
      const fiveMinutesMs = 5 * 60 * 1000
      const windowMs = 60 * 1000 // notify within a 1-minute window at ~5 minutes prior

      medications
        .filter(m => m.status === 'pending')
        .forEach(m => {
          const scheduled = new Date(m.scheduled_time).getTime()
          const delta = (scheduled - now)
          const isAboutFiveMinPrior = delta <= fiveMinutesMs && delta >= (fiveMinutesMs - windowMs)
          const alreadyNotified = notifiedRef.current.has(m.id)

          if (isAboutFiveMinPrior && !alreadyNotified) {
            notifiedRef.current.add(m.id)
            toast({
              title: 'Upcoming dose in 5 minutes',
              description: `${m.medication_schedules.medications.name} • ${m.medication_schedules.medications.dosage} ${m.medication_schedules.medications.unit} at ${new Date(m.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            })
          }
        })
    }

    // Run immediately and then every 30s
    const intervalId = setInterval(checkAndNotify, 30000)
    checkAndNotify()
    return () => clearInterval(intervalId)
  }, [medications, toast])

  const loadTodaysMedications = async () => {
    try {
      const meds = await NotificationService.getTodaysMedicationSchedule(userId)
      setMedications(meds)
    } catch (error) {
      console.error('Error loading medications:', error)
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to load today\'s medications'
      })
    } finally {
      setLoading(false)
    }
  }

  const handleMedicationAction = async () => {
    if (!selectedMedication || !action) return

    setSaving(true)
    try {
      switch (action) {
        case 'taken':
          await NotificationService.markMedicationTaken(selectedMedication.id, notes)
          break
        case 'missed':
          await NotificationService.markMedicationMissed(selectedMedication.id, notes)
          break
        case 'skipped':
          await NotificationService.skipMedication(selectedMedication.id, notes)
          break
      }

      toast({
        title: 'Success',
        description: `Medication marked as ${action}`
      })

      // Reload medications
      await loadTodaysMedications()
      
      // Reset dialog state
      setSelectedMedication(null)
      setNotes('')
      setAction(null)
    } catch (error) {
      console.error('Error updating medication:', error)
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to update medication status'
      })
    } finally {
      setSaving(false)
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'taken':
        return <CheckCircle className="w-5 h-5 text-green-500" />
      case 'missed':
        return <XCircle className="w-5 h-5 text-red-500" />
      case 'skipped':
        return <AlertCircle className="w-5 h-5 text-yellow-500" />
      default:
        return <Clock className="w-5 h-5 text-blue-500" />
    }
  }

  const getStatusBadge = (status: string) => {
    const variants = {
      taken: 'default',
      missed: 'destructive',
      skipped: 'secondary',
      pending: 'outline'
    } as const

    return (
      <Badge variant={variants[status as keyof typeof variants] || 'outline'}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Badge>
    )
  }

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    })
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Today's Medications</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-muted rounded"></div>
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }

  const pendingMedications = medications.filter(med => med.status === 'pending')
  const completedMedications = medications.filter(med => med.status !== 'pending')

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Pill className="w-5 h-5" />
          Today's Medications
        </CardTitle>
        <CardDescription>
          Track your medication doses for today
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {medications.length === 0 ? (
          <div className="text-center py-8">
            <Pill className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">No medications scheduled</h3>
            <p className="text-muted-foreground mb-4">
              You don't have any medications scheduled for today.
            </p>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Add Medication
            </Button>
          </div>
        ) : (
          <>
            {/* Pending Medications */}
            {pendingMedications.length > 0 && (
              <div className="space-y-3">
                <h4 className="font-medium text-foreground">Pending</h4>
                {pendingMedications.map((medication) => (
                  <div
                    key={medication.id}
                    className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {getStatusIcon(medication.status)}
                        <div>
                          <h5 className="font-medium">{medication.medication_schedules.medications.name}</h5>
                          <p className="text-sm text-muted-foreground">
                            {medication.medication_schedules.medications.dosage} {medication.medication_schedules.medications.unit}
                            {' • '}
                            <span className="font-medium">{formatTime(medication.scheduled_time)}</span>
                          </p>
                          {medication.medication_schedules.medications.instructions && (
                            <p className="text-sm text-muted-foreground mt-1">
                              {medication.medication_schedules.medications.instructions}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {getStatusBadge(medication.status)}
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button
                              size="sm"
                              onClick={() => setSelectedMedication(medication)}
                            >
                              Mark
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Update Medication Status</DialogTitle>
                              <DialogDescription>
                                Mark your medication as taken, missed, or skipped
                              </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4">
                              <div>
                                <Label>Medication</Label>
                                <p className="text-sm font-medium">
                                  {medication.medication_schedules.medications.name} - {medication.medication_schedules.medications.dosage} {medication.medication_schedules.medications.unit}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  Scheduled: {formatTime(medication.scheduled_time)}
                                </p>
                              </div>
                              
                              <div className="space-y-2">
                                <Label>Status</Label>
                                <div className="flex gap-2">
                                  <Button
                                    variant={action === 'taken' ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => setAction('taken')}
                                  >
                                    <CheckCircle className="w-4 h-4 mr-2" />
                                    Taken
                                  </Button>
                                  <Button
                                    variant={action === 'missed' ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => setAction('missed')}
                                  >
                                    <XCircle className="w-4 h-4 mr-2" />
                                    Missed
                                  </Button>
                                  <Button
                                    variant={action === 'skipped' ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => setAction('skipped')}
                                  >
                                    <AlertCircle className="w-4 h-4 mr-2" />
                                    Skipped
                                  </Button>
                                </div>
                              </div>

                              <div className="space-y-2">
                                <Label htmlFor="notes">Notes (Optional)</Label>
                                <Textarea
                                  id="notes"
                                  placeholder="Add any notes about this dose..."
                                  value={notes}
                                  onChange={(e) => setNotes(e.target.value)}
                                />
                              </div>
                            </div>
                            <DialogFooter>
                              <Button
                                onClick={handleMedicationAction}
                                disabled={!action || saving}
                              >
                                {saving ? 'Saving...' : 'Update Status'}
                              </Button>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Completed Medications */}
            {completedMedications.length > 0 && (
              <div className="space-y-3">
                <h4 className="font-medium text-foreground">Completed</h4>
                {completedMedications.map((medication) => (
                  <div
                    key={medication.id}
                    className="border rounded-lg p-4 bg-muted/20"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {getStatusIcon(medication.status)}
                        <div>
                          <h5 className="font-medium">{medication.medication_schedules.medications.name}</h5>
                          <p className="text-sm text-muted-foreground">
                            {medication.medication_schedules.medications.dosage} {medication.medication_schedules.medications.unit}
                            {' • '}
                            <span className="font-medium">{formatTime(medication.scheduled_time)}</span>
                            {medication.actual_time && (
                              <span className="text-green-600">
                                {' • Taken at '}{formatTime(medication.actual_time)}
                              </span>
                            )}
                          </p>
                          {medication.notes && (
                            <p className="text-sm text-muted-foreground mt-1 italic">
                              "{medication.notes}"
                            </p>
                          )}
                        </div>
                      </div>
                      {getStatusBadge(medication.status)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
