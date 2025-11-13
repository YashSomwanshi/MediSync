import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { supabase } from '@/integrations/supabase/client'
import { Plus, X } from 'lucide-react'

interface AddMedicationFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  userId: string
  medication?: any // optional, when provided we edit
}

interface MedicationData {
  name: string
  dosage: string
  unit: string
  instructions: string
  prescriber: string
}

interface ScheduleData {
  time_of_day: string
  frequency: string
  days_of_week: number[]
  start_date: string
  end_date?: string
}

export default function AddMedicationForm({ open, onOpenChange, onSuccess, userId, medication }: AddMedicationFormProps) {
  const [medicationData, setMedicationData] = useState<MedicationData>({
    name: '',
    dosage: '',
    unit: 'mg',
    instructions: '',
    prescriber: ''
  })

  const [scheduleData, setScheduleData] = useState<ScheduleData>({
    time_of_day: '',
    frequency: 'daily',
    days_of_week: [1, 2, 3, 4, 5, 6, 7], // All days by default
    start_date: new Date().toISOString().split('T')[0]
  })

  useEffect(() => {
    if (!medication) return
    // Initialize state from existing medication
    setMedicationData({
      name: medication.name || '',
      dosage: medication.dosage || '',
      unit: medication.unit || 'mg',
      instructions: medication.instructions || '',
      prescriber: medication.prescriber || ''
    })
    const sched = ((medication as any).medication_schedules && (medication as any).medication_schedules[0]) || null
    if (sched) {
      setScheduleData({
        time_of_day: sched.time_of_day || '',
        frequency: sched.frequency || 'daily',
        days_of_week: sched.days_of_week || [1,2,3,4,5,6,7],
        start_date: (sched.start_date || new Date().toISOString().split('T')[0])
      })
    }
  }, [medication])

  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  const handleMedicationChange = (field: keyof MedicationData, value: string) => {
    setMedicationData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleScheduleChange = (field: keyof ScheduleData, value: any) => {
    setScheduleData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleDaysChange = (day: number, checked: boolean) => {
    setScheduleData(prev => ({
      ...prev,
      days_of_week: checked 
        ? [...prev.days_of_week, day]
        : prev.days_of_week.filter(d => d !== day)
    }))
  }

  const handleSubmit = async () => {
    if (!medicationData.name || !medicationData.dosage || !scheduleData.time_of_day) {
      toast({
        variant: 'destructive',
        title: 'Missing Information',
        description: 'Please fill in medication name, dosage, and scheduled time.'
      })
      return
    }

    if (scheduleData.days_of_week.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Invalid Schedule',
        description: 'Please select at least one day of the week.'
      })
      return
    }

    setSaving(true)
    try {
      if (medication && medication.id) {
        // EDIT: update medication and its (first) schedule
        const { error: medUpdateError } = await supabase
          .from('medications')
          .update({
            name: medicationData.name,
            dosage: medicationData.dosage,
            unit: medicationData.unit,
            instructions: medicationData.instructions || null,
            prescriber: medicationData.prescriber || null
          })
          .eq('id', medication.id)
        if (medUpdateError) throw medUpdateError

        // Update first schedule for this medication if exists
        const firstSchedule = (medication.medication_schedules && medication.medication_schedules[0]) || null
        if (firstSchedule) {
          const { error: schedUpdateError } = await supabase
            .from('medication_schedules')
            .update({
              time_of_day: scheduleData.time_of_day,
              frequency: scheduleData.frequency,
              days_of_week: scheduleData.days_of_week,
              start_date: scheduleData.start_date,
              end_date: scheduleData.end_date || null
            })
            .eq('id', firstSchedule.id)
          if (schedUpdateError) throw schedUpdateError
        }

        toast({ title: 'Updated', description: 'Medication updated successfully' })
        onOpenChange(false)
        onSuccess()
        return
      }

      // CREATE: existing logic
      // Create medication
      const { data: createdMedication, error: medError } = await supabase
        .from('medications')
        .insert({
          patient_id: userId,
          name: medicationData.name,
          dosage: medicationData.dosage,
          unit: medicationData.unit,
          instructions: medicationData.instructions || null,
          prescriber: medicationData.prescriber || null
        })
        .select()
        .single()

      if (medError) throw medError

      // Create schedule
      const { error: scheduleError } = await supabase
        .from('medication_schedules')
        .insert({
          medication_id: createdMedication.id,
          time_of_day: scheduleData.time_of_day,
          frequency: scheduleData.frequency,
          days_of_week: scheduleData.days_of_week,
          start_date: scheduleData.start_date,
          end_date: scheduleData.end_date || null
        })

      if (scheduleError) throw scheduleError

      // Generate medication logs for the next 30 days
      await generateMedicationLogs(createdMedication.id, scheduleData)

      toast({
        title: 'Success',
        description: 'Medication and schedule added successfully!'
      })

      // Reset form
      setMedicationData({
        name: '',
        dosage: '',
        unit: 'mg',
        instructions: '',
        prescriber: ''
      })
      setScheduleData({
        time_of_day: '',
        frequency: 'daily',
        days_of_week: [1, 2, 3, 4, 5, 6, 7],
        start_date: new Date().toISOString().split('T')[0]
      })

      onOpenChange(false)
      onSuccess()

    } catch (error: any) {
      console.error('Error adding medication:', error)
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'Failed to add medication'
      })
    } finally {
      setSaving(false)
    }
  }

  const generateMedicationLogs = async (medicationId: string, schedule: ScheduleData) => {
    const logs = []
    const startDate = new Date(schedule.start_date)
    const endDate = new Date()
    endDate.setDate(endDate.getDate() + 30) // Generate logs for next 30 days

    for (let date = new Date(startDate); date <= endDate; date.setDate(date.getDate() + 1)) {
      const dayOfWeek = date.getDay() === 0 ? 7 : date.getDay() // Convert Sunday (0) to 7
      
      if (schedule.days_of_week.includes(dayOfWeek)) {
        const scheduledTime = new Date(date)
        const [hours, minutes] = schedule.time_of_day.split(':')
        scheduledTime.setHours(parseInt(hours), parseInt(minutes), 0, 0)

        logs.push({
          schedule_id: null, // Will be set after schedule creation
          patient_id: userId,
          scheduled_time: scheduledTime.toISOString(),
          status: 'pending'
        })
      }
    }

    // Get the schedule ID
    const { data: scheduleData } = await supabase
      .from('medication_schedules')
      .select('id')
      .eq('medication_id', medicationId)
      .single()

    if (scheduleData) {
      // Update logs with schedule ID and insert
      const logsWithScheduleId = logs.map(log => ({
        ...log,
        schedule_id: scheduleData.id
      }))

      const { error } = await supabase
        .from('medication_logs')
        .insert(logsWithScheduleId)

      if (error) {
        console.error('Error generating medication logs:', error)
      }
    }
  }

  const dayNames = [
    { value: 1, label: 'Monday' },
    { value: 2, label: 'Tuesday' },
    { value: 3, label: 'Wednesday' },
    { value: 4, label: 'Thursday' },
    { value: 5, label: 'Friday' },
    { value: 6, label: 'Saturday' },
    { value: 7, label: 'Sunday' }
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="w-5 h-5" />
            {medication ? 'Edit Medication' : 'Add New Medication'}
          </DialogTitle>
          <DialogDescription>
            {medication ? 'Update your medication and schedule details' : 'Add a new medication with its dosage and schedule information'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Medication Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium">Medication Details</h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Medication Name *</Label>
                <Input
                  id="name"
                  value={medicationData.name}
                  onChange={(e) => handleMedicationChange('name', e.target.value)}
                  placeholder="e.g., Metformin"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="prescriber">Prescribed By</Label>
                <Input
                  id="prescriber"
                  value={medicationData.prescriber}
                  onChange={(e) => handleMedicationChange('prescriber', e.target.value)}
                  placeholder="e.g., Dr. Smith"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="dosage">Dosage *</Label>
                <Input
                  id="dosage"
                  value={medicationData.dosage}
                  onChange={(e) => handleMedicationChange('dosage', e.target.value)}
                  placeholder="e.g., 500"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="unit">Unit</Label>
                <Select value={medicationData.unit} onValueChange={(value) => handleMedicationChange('unit', value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mg">mg</SelectItem>
                    <SelectItem value="g">g</SelectItem>
                    <SelectItem value="ml">ml</SelectItem>
                    <SelectItem value="tablet">tablet</SelectItem>
                    <SelectItem value="capsule">capsule</SelectItem>
                    <SelectItem value="drops">drops</SelectItem>
                    <SelectItem value="units">units</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="frequency">Frequency</Label>
                <Select value={scheduleData.frequency} onValueChange={(value) => handleScheduleChange('frequency', value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="as_needed">As Needed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="instructions">Instructions</Label>
              <Textarea
                id="instructions"
                value={medicationData.instructions}
                onChange={(e) => handleMedicationChange('instructions', e.target.value)}
                placeholder="e.g., Take with food, avoid alcohol"
                rows={3}
              />
            </div>
          </div>

          {/* Schedule Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium">Schedule Details</h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="time">Time of Day *</Label>
                <Input
                  id="time"
                  type="time"
                  value={scheduleData.time_of_day}
                  onChange={(e) => handleScheduleChange('time_of_day', e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="start_date">Start Date</Label>
                <Input
                  id="start_date"
                  type="date"
                  value={scheduleData.start_date}
                  onChange={(e) => handleScheduleChange('start_date', e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Days of Week</Label>
              <div className="grid grid-cols-7 gap-2">
                {dayNames.map((day) => (
                  <label key={day.value} className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      checked={scheduleData.days_of_week.includes(day.value)}
                      onChange={(e) => handleDaysChange(day.value, e.target.checked)}
                      className="rounded"
                    />
                    <span className="text-sm">{day.label.substring(0, 3)}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="end_date">End Date (Optional)</Label>
              <Input
                id="end_date"
                type="date"
                value={scheduleData.end_date || ''}
                onChange={(e) => handleScheduleChange('end_date', e.target.value || undefined)}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? 'Adding...' : 'Add Medication'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
