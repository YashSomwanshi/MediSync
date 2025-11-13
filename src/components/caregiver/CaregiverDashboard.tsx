import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { supabase } from '@/integrations/supabase/client';
import { CaregiverService } from '@/services/caregiverService';
import { 
  Users, 
  Pill, 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  Calendar,
  Heart,
  Bell
} from 'lucide-react';

interface Patient {
  id: string;
  full_name: string;
  email: string;
  relationship_type: string;
  can_view_medications: boolean;
  can_receive_alerts: boolean;
  medications?: any[];
  missed_doses?: number;
  adherence_rate?: number;
}

interface CaregiverDashboardProps {
  userId: string;
}

export default function CaregiverDashboard({ userId }: CaregiverDashboardProps) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  useEffect(() => {
    loadPatients();
  }, [userId]);

  const loadPatients = async () => {
    try {
      setLoading(true);
      
      // First, check for pending invitations and process them
      const { data: user } = await supabase.auth.getUser();
      if (user?.user?.email) {
        const { data: pendingInvitations } = await supabase
          .from('caregiver_invitations')
          .select('*')
          .eq('caregiver_email', user.user.email)
          .eq('status', 'pending');
        
        if (pendingInvitations && pendingInvitations.length > 0) {
          await CaregiverService.processPendingInvitations(userId, user.user.email);
        }
      }
      
      // Get all patients this caregiver is linked to
      const { data: relationships, error } = await supabase
        .from('caregiver_relationships')
        .select(`
          *,
          profiles:patient_id (
            user_id,
            full_name,
            email
          )
        `)
        .eq('caregiver_id', userId)
        .eq('is_active', true);

      if (error) throw error;

      // Get all patient IDs for batch queries
      const patientIds = (relationships || [])
        .map(rel => rel.profiles?.user_id)
        .filter(Boolean);

      // Batch fetch all medications for all patients
      const { data: allMedications } = await supabase
        .from('medications')
        .select(`
          *,
          medication_schedules (
            id,
            time_of_day,
            frequency,
            days_of_week,
            start_date,
            end_date,
            is_active
          )
        `)
        .in('patient_id', patientIds);

      // Batch fetch all adherence stats for all patients
      const { data: allAdherenceStats } = await supabase
        .from('medication_logs')
        .select('patient_id, status')
        .in('patient_id', patientIds)
        .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString());

      // Process each relationship to get patient data
      const patientsWithData = (relationships || []).map(rel => {
        const patient = rel.profiles;
        if (!patient) return null;

        // Get medications for this patient
        const medications = rel.can_view_medications 
          ? (allMedications || []).filter(med => med.patient_id === patient.user_id)
          : [];

        // Get adherence stats for this patient
        const patientAdherenceStats = (allAdherenceStats || [])
          .filter(stat => stat.patient_id === patient.user_id);
        
        const totalDoses = patientAdherenceStats.length;
        const takenDoses = patientAdherenceStats.filter(log => log.status === 'taken').length;
        const missedDoses = patientAdherenceStats.filter(log => log.status === 'missed').length;
        const adherenceRate = totalDoses > 0 ? Math.round((takenDoses / totalDoses) * 100) : 0;

        return {
          id: patient.user_id,
          full_name: patient.full_name,
          email: patient.email,
          relationship_type: rel.relationship_type,
          can_view_medications: rel.can_view_medications,
          can_receive_alerts: rel.can_receive_alerts,
          medications,
          missed_doses: missedDoses,
          adherence_rate: adherenceRate
        };
      });

      const filteredPatients = patientsWithData.filter(Boolean);
      setPatients(filteredPatients as Patient[]);

      // If a patient was selected, refresh its reference from new list
      if (selectedPatient) {
        const refreshed = (filteredPatients as Patient[]).find(p => p.id === selectedPatient.id) || null;
        setSelectedPatient(refreshed);
      }
    } catch (error) {
      console.error('Error loading patients:', error);
    } finally {
      setLoading(false);
    }
  };


  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }


  return (
    <div className="space-y-6">
      {/* Quick Stats */}
      <div className="grid md:grid-cols-4 gap-6">
        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Patients</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{patients.length}</div>
            <p className="text-xs text-muted-foreground">Under your care</p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Missed Doses</CardTitle>
            <AlertTriangle className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {patients.reduce((sum, p) => sum + (p.missed_doses || 0), 0)}
            </div>
            <p className="text-xs text-muted-foreground">This week</p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg. Adherence</CardTitle>
            <CheckCircle className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {patients.length > 0 
                ? Math.round(patients.reduce((sum, p) => sum + (p.adherence_rate || 0), 0) / patients.length)
                : 0}%
            </div>
            <p className="text-xs text-muted-foreground">Last 7 days</p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Medications</CardTitle>
            <Pill className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {patients.reduce((sum, p) => sum + (p.medications?.length || 0), 0)}
            </div>
            <p className="text-xs text-muted-foreground">Across all patients</p>
          </CardContent>
        </Card>
      </div>

      {/* Patients List */}
      <Card className="shadow-soft">
        <CardHeader>
          <div>
            <CardTitle>Your Patients</CardTitle>
            <CardDescription>
              Manage and monitor your patients' medication adherence
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {!loading && patients.length === 0 ? (
            <div className="text-center py-8">
              <Heart className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No Patients Yet</h3>
              <p className="text-muted-foreground mb-4">
                Patients need to add you as their caregiver to appear here.
              </p>
              <p className="text-sm text-muted-foreground mb-4">
                Ask your patients to go to their Caregivers tab and add your email address.
              </p>
            </div>
          ) : !loading && patients.length > 0 ? (
            <div className="space-y-4">
              {patients.map((patient) => {
                return (
                <div key={patient.id} className="border rounded-lg p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <h3 className="text-lg font-semibold">{patient.full_name || 'No Name'}</h3>
                        <Badge variant="outline" className="capitalize">
                          {patient.relationship_type}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{patient.email || 'No Email'}</p>
                      <div className="flex items-center gap-4 text-sm">
                        <div className="flex items-center gap-1">
                          <CheckCircle className="w-4 h-4 text-success" />
                          <span>{patient.adherence_rate}% adherence</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <AlertTriangle className="w-4 h-4 text-warning" />
                          <span>{patient.missed_doses} missed doses</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Pill className="w-4 h-4 text-primary" />
                          <span>{patient.medications?.length || 0} medications</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedPatient(patient)}
                      >
                        View Details
                      </Button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
              <p className="mt-2 text-muted-foreground">Loading patients...</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Patient Details Modal/View */}
      {selectedPatient && (
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>{selectedPatient.full_name}'s Medications</span>
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => setSelectedPatient(null)}
              >
                Close
              </Button>
            </CardTitle>
            <CardDescription>
              {selectedPatient.can_view_medications 
                ? "Medication details and adherence information"
                : "You don't have permission to view this patient's medications"
              }
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selectedPatient.can_view_medications ? (
              <div className="space-y-4">
                {selectedPatient.medications?.length === 0 ? (
                  <p className="text-muted-foreground">No medications found for this patient.</p>
                ) : (
                  selectedPatient.medications?.map((med) => (
                    <div key={med.id} className="border rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-semibold">{med.name}</h4>
                        <Badge variant="outline">{med.dosage} {med.unit}</Badge>
                      </div>
                      {med.instructions && (
                        <p className="text-sm text-muted-foreground mb-2">{med.instructions}</p>
                      )}
                      {med.prescriber && (
                        <p className="text-sm text-muted-foreground">Prescribed by: {med.prescriber}</p>
                      )}
                      <div className="mt-2">
                        <p className="text-sm font-medium">Schedules:</p>
                        {med.medication_schedules?.map((schedule) => (
                          <div key={schedule.id} className="text-sm text-muted-foreground ml-2">
                            • {schedule.time_of_day} - {schedule.frequency}
                            {schedule.days_of_week && (
                              <span> ({schedule.days_of_week.length} days/week)</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  You don't have permission to view this patient's medications. 
                  Ask the patient to grant you medication viewing permissions.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}