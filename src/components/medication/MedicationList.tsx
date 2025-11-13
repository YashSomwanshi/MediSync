import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { supabase } from '@/integrations/supabase/client'
import { Pill, Edit, Trash2, Clock, Calendar } from 'lucide-react'
import AddMedicationForm from './AddMedicationForm'

interface Medication {
  id: string
  name: string
  dosage: string
  unit: string
  instructions: string | null
  prescriber: string | null
  created_at: string
  medication_schedules?: {
    id: string
    time_of_day: string
    frequency: string
    days_of_week: number[]
    start_date: string
    end_date: string | null
    is_active: boolean
  }[]
}

interface MedicationListProps {
  medications: Medication[]
  userId: string
  onMedicationsChange: () => void
}

export default function MedicationList({ medications, userId, onMedicationsChange }: MedicationListProps) {
  const [showAddForm, setShowAddForm] = useState(false)
  const [editTarget, setEditTarget] = useState<Medication | null>(null)
  const [deleteDialog, setDeleteDialog] = useState<{ open: boolean; medication: Medication | null }>({
    open: false,
    medication: null
  })
  const [deleting, setDeleting] = useState(false)
  const { toast } = useToast()

  const handleDelete = async () => {
    if (!deleteDialog.medication) return

    setDeleting(true)
    try {
      // Delete medication (cascades to schedules and logs)
      const { error } = await supabase
        .from('medications')
        .delete()
        .eq('id', deleteDialog.medication.id)

      if (error) throw error

      toast({
        title: 'Success',
        description: 'Medication deleted successfully'
      })

      setDeleteDialog({ open: false, medication: null })
      onMedicationsChange()

    } catch (error: any) {
      console.error('Error deleting medication:', error)
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'Failed to delete medication'
      })
    } finally {
      setDeleting(false)
    }
  }

  const formatTime = (timeString: string) => {
    const [hours, minutes] = timeString.split(':')
    const hour = parseInt(hours)
    const ampm = hour >= 12 ? 'PM' : 'AM'
    const displayHour = hour % 12 || 12
    return `${displayHour}:${minutes} ${ampm}`
  }

  const getDaysText = (days: number[]) => {
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    const dayMap = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6 }
    
    if (days.length === 7) return 'Daily'
    if (days.length === 5 && !days.includes(6) && !days.includes(7)) return 'Weekdays'
    if (days.length === 2 && days.includes(6) && days.includes(7)) return 'Weekends'
    
    return days.map(day => dayNames[dayMap[day as keyof typeof dayMap]]).join(', ')
  }

  return (
    <>
      <Card className="shadow-soft">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Pill className="w-5 h-5" />
                Your Medications
              </CardTitle>
              <CardDescription>
                Manage your current prescriptions and schedules
              </CardDescription>
            </div>
            <Button onClick={() => setShowAddForm(true)} className="shadow-medium">
              <Pill className="w-4 h-4 mr-2" />
              Add Medication
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {medications.length === 0 ? (
            <div className="text-center py-8">
              <Pill className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">No medications yet</h3>
              <p className="text-muted-foreground mb-4">
                Start by adding your first medication to track your doses and schedules.
              </p>
              <Button onClick={() => setShowAddForm(true)}>
                <Pill className="w-4 h-4 mr-2" />
                Add Your First Medication
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {medications.map((medication) => (
                <div
                  key={medication.id}
                  className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <h4 className="font-semibold text-foreground">{medication.name}</h4>
                        <Badge variant="outline">Active</Badge>
                      </div>
                      
                      <p className="text-sm text-muted-foreground mb-2">
                        {medication.dosage} {medication.unit}
                        {medication.prescriber && ` • Prescribed by ${medication.prescriber}`}
                      </p>
                      
                      {medication.instructions && (
                        <p className="text-sm text-muted-foreground mb-3">
                          {medication.instructions}
                        </p>
                      )}

                      {/* Schedule Information */}
                      {medication.medication_schedules && medication.medication_schedules.length > 0 && (
                        <div className="space-y-2">
                          {medication.medication_schedules.map((schedule) => (
                            <div key={schedule.id} className="flex items-center gap-4 text-sm">
                              <div className="flex items-center gap-1">
                                <Clock className="w-4 h-4 text-muted-foreground" />
                                <span className="font-medium">{formatTime(schedule.time_of_day)}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <Calendar className="w-4 h-4 text-muted-foreground" />
                                <span>{getDaysText(schedule.days_of_week)}</span>
                              </div>
                              <Badge variant="secondary" className="text-xs">
                                {schedule.frequency}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-2 ml-4">
                      <Button variant="ghost" size="sm" onClick={() => setEditTarget(medication)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={() => setDeleteDialog({ open: true, medication })}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Medication Form */}
      <AddMedicationForm
        open={showAddForm || !!editTarget}
        onOpenChange={(open) => { if (!open) { setShowAddForm(false); setEditTarget(null) } else { setShowAddForm(true) } }}
        onSuccess={onMedicationsChange}
        userId={userId}
        medication={editTarget || undefined}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialog.open} onOpenChange={(open) => setDeleteDialog({ open, medication: null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Medication</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{deleteDialog.medication?.name}"? This action cannot be undone and will also delete all associated schedules and logs.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setDeleteDialog({ open: false, medication: null })}
            >
              Cancel
            </Button>
            <Button 
              variant="destructive" 
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
