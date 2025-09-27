import { useEffect, useState } from 'react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { CaregiverService } from '@/services/caregiverService'
import { supabase } from '@/integrations/supabase/client'
import { CheckCircle, Clock } from 'lucide-react'

interface CaregiverLinkProps {
  patientId: string
}

export default function CaregiverLink({ patientId }: CaregiverLinkProps) {
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [canView, setCanView] = useState(true)
  const [canAlert, setCanAlert] = useState(true)
  const [loading, setLoading] = useState(false)
  const [relationships, setRelationships] = useState<any[]>([])
  const [invitations, setInvitations] = useState<any[]>([])

  const load = async () => {
    console.log('Loading caregivers for patient:', patientId)
    const list = await CaregiverService.listCaregivers(patientId)
    console.log('Loaded caregiver relationships:', JSON.stringify(list, null, 2))
    setRelationships(list)
    
    // Load pending invitations
    const { data: pendingInvitations, error: invitationError } = await supabase
      .from('caregiver_invitations')
      .select('*')
      .eq('patient_id', patientId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
    
    setInvitations(pendingInvitations || [])
  }

  useEffect(() => {
    load()
  }, [patientId])

  const add = async () => {
    setLoading(true)
    try {
      const result = await CaregiverService.addCaregiver({
        patientId,
        caregiverEmail: email,
        canReceiveAlerts: canAlert,
        canViewMedications: canView,
      })
      
      setEmail('')
      await load()
      
      if (result.status === 'linked') {
        toast({ title: 'Caregiver linked', description: 'Caregiver can now view and receive alerts.' })
      } else {
        toast({ title: 'Invitation sent', description: 'The caregiver will be automatically linked when they sign up.' })
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message || 'Failed to add caregiver' })
    } finally {
      setLoading(false)
    }
  }

  const toggleRelationship = async (id: string, key: 'can_view_medications' | 'can_receive_alerts', value: boolean) => {
    try {
      await CaregiverService.updateCaregiverRelationship(id, { [key]: value } as any)
      await load()
    } catch (e) {
      // noop toast optional
    }
  }

  const remove = async (id: string) => {
    try {
      await CaregiverService.removeCaregiver(id)
      await load()
      toast({ title: 'Removed', description: 'Caregiver link removed.' })
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message || 'Failed to remove caregiver' })
    }
  }

  const cancelInvitation = async (id: string) => {
    try {
      await supabase
        .from('caregiver_invitations')
        .delete()
        .eq('id', id)
      
      await load()
      toast({ title: 'Invitation Cancelled', description: 'The invitation has been cancelled.' })
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to cancel invitation' })
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Caregiver Linking</CardTitle>
        <CardDescription>Invite a caregiver by email and manage permissions</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div className="space-y-2">
            <Label htmlFor="email">Caregiver Email</Label>
            <Input id="email" type="email" placeholder="caregiver@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <Label>View Medications</Label>
              <Switch checked={canView} onCheckedChange={setCanView} />
            </div>
            <div className="space-y-1">
              <Label>Receive Alerts</Label>
              <Switch checked={canAlert} onCheckedChange={setCanAlert} />
            </div>
          </div>
          <div>
            <Button onClick={add} disabled={loading || !email}> 
              {loading ? 'Sending...' : 'Send Invitation'} 
            </Button>
          </div>
        </div>

        {/* Pending Invitations */}
        {invitations.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-muted-foreground">Pending Invitations</h3>
            {invitations.map((invitation) => (
              <div key={invitation.id} className="border rounded p-3 flex items-center justify-between bg-yellow-50">
                <div className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-yellow-600" />
                  <div>
                    <div className="font-medium">{invitation.caregiver_email}</div>
                    <div className="text-sm text-muted-foreground">
                      Invited {new Date(invitation.created_at).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-yellow-600">
                    Pending
                  </Badge>
                </div>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => cancelInvitation(invitation.id)}
                >
                  Cancel
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Active Relationships */}
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">Active Caregivers</h3>
          {relationships.length === 0 ? (
            <p className="text-muted-foreground">No caregivers linked yet.</p>
          ) : (
            relationships.map((rel) => (
              <div key={rel.id} className="border rounded p-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-4 h-4 text-green-600" />
                  <div>
                    <div className="font-medium">
                      {rel.profiles?.full_name || `Caregiver (${rel.caregiver_id.slice(0, 8)}...)`}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {rel.profiles?.email || 'Email not available'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Label className="text-sm">View</Label>
                    <Switch checked={rel.can_view_medications} onCheckedChange={(v) => toggleRelationship(rel.id, 'can_view_medications', v)} />
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="text-sm">Alerts</Label>
                    <Switch checked={rel.can_receive_alerts} onCheckedChange={(v) => toggleRelationship(rel.id, 'can_receive_alerts', v)} />
                  </div>
                  <Button variant="outline" onClick={() => remove(rel.id)}>Remove</Button>
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  )
}


