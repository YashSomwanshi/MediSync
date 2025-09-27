import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { AlertCircle, RefreshCw, User, Users } from 'lucide-react';

interface RoleCorrectionProps {
  currentRole: string;
  onRoleChange: (newRole: string) => void;
}

export function RoleCorrection({ currentRole, onRoleChange }: RoleCorrectionProps) {
  const [isUpdating, setIsUpdating] = useState(false);
  const { toast } = useToast();

  const handleRoleUpdate = async (newRole: string) => {
    if (newRole === currentRole) return;

    setIsUpdating(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not found');

      const { error } = await supabase
        .from('profiles')
        .update({ role: newRole })
        .eq('user_id', user.id);

      if (error) throw error;

      toast({
        title: "Role Updated Successfully!",
        description: `Your role has been changed to ${newRole}. The page will refresh to show your new dashboard.`,
      });

      // Refresh the page after a short delay to show the toast
      setTimeout(() => {
        window.location.reload();
      }, 2000);

    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Update Failed",
        description: error.message || "Failed to update role. Please try again.",
      });
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <Card className="border-blue-200 bg-blue-50 shadow-soft">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-blue-800">
          <AlertCircle className="w-5 h-5" />
          Role Correction Needed
        </CardTitle>
        <CardDescription className="text-blue-700">
          Your account role appears to be incorrect. Please select the correct role to access the right dashboard.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-3 p-3 border border-blue-200 rounded-lg bg-white">
              <User className="w-8 h-8 text-blue-600" />
              <div className="flex-1">
                <h3 className="font-semibold text-blue-900">Patient Dashboard</h3>
                <p className="text-sm text-blue-700">I take medications and need reminders</p>
              </div>
              <Button 
                onClick={() => handleRoleUpdate('patient')}
                disabled={isUpdating}
                variant={currentRole === 'patient' ? 'default' : 'outline'}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {isUpdating ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Updating...
                  </>
                ) : (
                  'Select Patient'
                )}
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3 p-3 border border-green-200 rounded-lg bg-white">
              <Users className="w-8 h-8 text-green-600" />
              <div className="flex-1">
                <h3 className="font-semibold text-green-900">Caregiver Dashboard</h3>
                <p className="text-sm text-green-700">I help manage someone else's medications</p>
              </div>
              <Button 
                onClick={() => handleRoleUpdate('caregiver')}
                disabled={isUpdating}
                variant={currentRole === 'caregiver' ? 'default' : 'outline'}
                className="bg-green-600 hover:bg-green-700"
              >
                {isUpdating ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Updating...
                  </>
                ) : (
                  'Select Caregiver'
                )}
              </Button>
            </div>
          </div>
        </div>
        
        <div className="bg-blue-100 p-3 rounded-lg">
          <p className="text-xs text-blue-800">
            <strong>Current Role:</strong> {currentRole}<br/>
            <strong>Patient:</strong> You take medications and need reminders for your own health<br/>
            <strong>Caregiver:</strong> You help manage medications for family members or patients
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
