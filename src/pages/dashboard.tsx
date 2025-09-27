import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Plus, Pill, Clock, CheckCircle, AlertCircle, LogOut, User, Bell, Settings, Users } from "lucide-react";
import { Footer } from "@/components/ui/footer";
import NotificationSettings from "@/components/notification/NotificationSettings";
import MedicationTracker from "@/components/notification/MedicationTracker";
import CaregiverLink from "@/components/notification/CaregiverLink";
import CaregiverReports from "@/components/notification/CaregiverReports";
import MedicationList from "@/components/medication/MedicationList";
import MedicationSetupHelper from "@/components/medication/MedicationSetupHelper";
import CaregiverDashboard from "@/components/caregiver/CaregiverDashboard";
import { NotificationService } from "@/services/notificationService";

interface Medication {
  id: string;
  name: string;
  dosage: string;
  unit: string;
  instructions: string | null;
  prescriber: string | null;
  created_at: string;
  medication_schedules?: {
    id: string;
    time_of_day: string;
    frequency: string;
    days_of_week: number[];
    start_date: string;
    end_date: string | null;
    is_active: boolean;
  }[];
}

interface Profile {
  full_name: string;
  role: string;
  email: string;
}

export default function Dashboard() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [adherenceStats, setAdherenceStats] = useState({ taken: 0, missed: 0, skipped: 0, total: 0, adherenceRate: 0 });
  const [loading, setLoading] = useState(true);
  const [showSetupHelper, setShowSetupHelper] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    checkUser();
  }, []);

  const loadMedications = async (userId: string) => {
    try {
      const { data: medsData, error: medsError } = await supabase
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
        .eq('patient_id', userId)
        .order('created_at', { ascending: false });

      if (medsError) throw medsError;
      setMedications(medsData || []);

      // Load adherence stats
      const stats = await NotificationService.getAdherenceStats(userId);
      setAdherenceStats(stats);

      // Check if we need to show setup helper (medications exist but no logs)
      if (medsData && medsData.length > 0) {
        const { data: logs } = await supabase
          .from('medication_logs')
          .select('id')
          .eq('patient_id', userId)
          .limit(1)
        
        setShowSetupHelper(!logs || logs.length === 0);
      }
    } catch (error) {
      console.error('Error loading medications:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to load medications'
      });
    }
  };

  const checkUser = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        navigate('/');
        return;
      }

      setUser(user);

      // Fetch profile
      const { data: profileRows, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1);

      if (profileError) throw profileError;
      let profileData = profileRows && profileRows.length > 0 ? profileRows[0] : null;
      
      // If no profile exists, create one with user's role from metadata
      if (!profileData) {
        const { data: newProfile, error: createError } = await supabase
          .from('profiles')
          .insert({
            user_id: user.id,
            full_name: user.user_metadata?.full_name || 'User',
            email: user.email || '',
            phone: user.user_metadata?.phone || null,
            role: user.user_metadata?.role || 'patient',
            date_of_birth: user.user_metadata?.date_of_birth || null,
            emergency_contact: user.user_metadata?.emergency_contact || null,
          })
          .select()
          .single();
        
        if (createError) {
          console.error('Error creating profile:', createError);
          toast({
            variant: "destructive",
            title: "Profile Creation Failed",
            description: "Unable to create user profile. Please contact support.",
          });
        } else {
          profileData = newProfile;
        }
      }
      
      setProfile(profileData);

      // Fetch medications for patients
      if (profileData?.role === 'patient') {
        await loadMedications(user.id);
      }

    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error loading dashboard",
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast({
        variant: "destructive",
        title: "Sign out failed",
        description: error.message,
      });
    } else {
      navigate('/');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Dashboard Header */}
      <div className="bg-card border-b shadow-soft">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="w-8 h-8 bg-gradient-primary rounded-lg flex items-center justify-center">
                {profile?.role === 'caregiver' ? (
                  <Users className="w-5 h-5 text-white" />
                ) : (
                  <Pill className="w-5 h-5 text-white" />
                )}
              </div>
              <h1 className="text-2xl font-bold text-foreground">
                {profile?.role === 'caregiver' ? 'Caregiver Dashboard' : 'Dashboard'}
              </h1>
            </div>
            
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <User className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium">{profile?.full_name}</span>
                <Badge variant={profile?.role === 'caregiver' ? 'default' : 'secondary'} className="capitalize">
                  {profile?.role === 'caregiver' ? 'Caregiver' : 'Patient'}
                </Badge>
              </div>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                <LogOut className="w-4 h-4 mr-2" />
                Sign Out
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="container mx-auto px-6 py-8">
        <div className="space-y-8">
          {/* Welcome Section */}
          <div>
            <h2 className="text-3xl font-bold text-foreground mb-2">
              Welcome back, {profile?.full_name?.split(' ')[0] || 'User'}!
            </h2>
            <p className="text-lg text-muted-foreground">
              {profile?.role === 'patient' 
                ? "Here's your medication overview for today."
                : "Monitor your patients' medication adherence and health."
              }
            </p>
          </div>

          {/* Patient Dashboard Tabs */}
          {profile?.role === 'patient' && (
            <>
              {/* Quick Stats */}
              <div className="grid md:grid-cols-4 gap-6">
                <Card className="shadow-soft">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Medications</CardTitle>
                    <Pill className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{medications.length}</div>
                    <p className="text-xs text-muted-foreground">Active prescriptions</p>
                  </CardContent>
                </Card>

                <Card className="shadow-soft">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Today's Doses</CardTitle>
                    <Clock className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">0</div>
                    <p className="text-xs text-muted-foreground">Scheduled for today</p>
                  </CardContent>
                </Card>

                <Card className="shadow-soft">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Adherence Rate</CardTitle>
                    <CheckCircle className="h-4 w-4 text-success" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{adherenceStats.adherenceRate}%</div>
                    <p className="text-xs text-muted-foreground">Last 7 days</p>
                  </CardContent>
                </Card>

                <Card className="shadow-soft">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Missed Doses</CardTitle>
                    <AlertCircle className="h-4 w-4 text-warning" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{adherenceStats.missed}</div>
                    <p className="text-xs text-muted-foreground">This week</p>
                  </CardContent>
                </Card>
              </div>

              <Tabs defaultValue="medications" className="space-y-6">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="medications">Medications</TabsTrigger>
                  <TabsTrigger value="tracker">Today's Tracker</TabsTrigger>
                  <TabsTrigger value="settings">Notifications</TabsTrigger>
                  <TabsTrigger value="caregivers">Caregivers</TabsTrigger>
                </TabsList>
                
                <TabsContent value="medications" className="space-y-6">
                  {showSetupHelper && (
                    <MedicationSetupHelper 
                      userId={user?.id}
                      onComplete={() => {
                        setShowSetupHelper(false)
                        user?.id && loadMedications(user.id)
                      }}
                    />
                  )}
                  <MedicationList 
                    medications={medications}
                    userId={user?.id}
                    onMedicationsChange={() => user?.id && loadMedications(user.id)}
                  />
                </TabsContent>

                <TabsContent value="tracker">
                  <MedicationTracker userId={user?.id} />
                </TabsContent>

                <TabsContent value="settings">
                  <NotificationSettings userId={user?.id} />
                </TabsContent>

                <TabsContent value="caregivers">
                  <CaregiverLink patientId={user?.id} />
                </TabsContent>
              </Tabs>
            </>
          )}

          {/* Caregiver Dashboard View */}
          {profile?.role === 'caregiver' && (
            <CaregiverDashboard userId={user?.id} />
          )}

          {/* Features Status */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Features</CardTitle>
              <CardDescription>
                Current and upcoming features for your medication management
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="flex items-center space-x-3 p-3 border rounded-lg bg-green-50">
                  <Bell className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="font-medium">Email Notifications</p>
                    <p className="text-sm text-muted-foreground">Missed dose alerts & reminders</p>
                  </div>
                  <Badge variant="default" className="ml-auto">Active</Badge>
                </div>
                <div className="flex items-center space-x-3 p-3 border rounded-lg bg-green-50">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="font-medium">Medication Tracking</p>
                    <p className="text-sm text-muted-foreground">Track doses and adherence</p>
                  </div>
                  <Badge variant="default" className="ml-auto">Active</Badge>
                </div>
                <div className="flex items-center space-x-3 p-3 border rounded-lg">
                  <Clock className="w-5 h-5 text-primary" />
                  <div>
                    <p className="font-medium">Smart Scheduling</p>
                    <p className="text-sm text-muted-foreground">Automated dose scheduling</p>
                  </div>
                  <Badge variant="secondary">Coming Soon</Badge>
                </div>
                <div className="flex items-center space-x-3 p-3 border rounded-lg">
                  <Settings className="w-5 h-5 text-primary" />
                  <div>
                    <p className="font-medium">Advanced Analytics</p>
                    <p className="text-sm text-muted-foreground">Detailed adherence reports</p>
                  </div>
                  <Badge variant="secondary">Coming Soon</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}