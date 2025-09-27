import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { NotificationService, NotificationPreferences } from '@/services/notificationService'
import { supabase } from '@/integrations/supabase/client'
import { Bell, Clock, Moon, Sun } from 'lucide-react'

interface NotificationSettingsProps {
  userId: string
}

export default function NotificationSettings({ userId }: NotificationSettingsProps) {
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    loadPreferences()
  }, [userId])

  const loadPreferences = async () => {
    try {
      const prefs = await NotificationService.getNotificationPreferences(userId)
      setPreferences(prefs)
    } catch (error) {
      console.error('Error loading preferences:', error)
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to load notification preferences'
      })
    } finally {
      setLoading(false)
    }
  }

  const savePreferences = async () => {
    if (!preferences) return

    setSaving(true)
    try {
      const updated = await NotificationService.updateNotificationPreferences(userId, preferences)
      if (updated) {
        setPreferences(updated)
        toast({
          title: 'Success',
          description: 'Notification preferences updated successfully'
        })
      }
    } catch (error) {
      console.error('Error saving preferences:', error)
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to save notification preferences'
      })
    } finally {
      setSaving(false)
    }
  }

  const updatePreference = (key: keyof NotificationPreferences, value: any) => {
    if (!preferences) return
    setPreferences({
      ...preferences,
      [key]: value
    })
  }

  const testMissedDoseCheck = async () => {
    setTesting(true)
    try {
      const result = await NotificationService.triggerMissedDoseCheck()
      if (result.success) {
        toast({
          title: 'Test Successful',
          description: result.message
        })
      } else {
        toast({
          variant: 'destructive',
          title: 'Test Failed',
          description: result.message
        })
      }
    } catch (error) {
      console.error('Error testing missed dose check:', error)
      toast({
        variant: 'destructive',
        title: 'Test Error',
        description: 'Failed to test missed dose check'
      })
    } finally {
      setTesting(false)
    }
  }

  const testPreReminder = async () => {
    setTesting(true)
    try {
      // Test pre-reminder function
      const { data, error } = await supabase.functions.invoke('send-pre-reminder-emails')
      
      if (error) {
        throw error
      }

      toast({
        title: 'Pre-Reminder Test Successful',
        description: data.message || 'Pre-reminder function executed successfully'
      })
    } catch (error: any) {
      console.error('Error testing pre-reminder:', error)
      toast({
        variant: 'destructive',
        title: 'Test Error',
        description: error.message || 'Failed to test pre-reminder function'
      })
    } finally {
      setTesting(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Notification Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-muted rounded w-3/4"></div>
            <div className="h-4 bg-muted rounded w-1/2"></div>
            <div className="h-4 bg-muted rounded w-2/3"></div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!preferences) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Notification Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Failed to load notification preferences</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="w-5 h-5" />
          Notification Settings
        </CardTitle>
        <CardDescription>
          Configure how and when you receive medication reminders and alerts
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Email Notifications Toggle */}
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="email-notifications">Email Notifications</Label>
            <p className="text-sm text-muted-foreground">
              Receive medication reminders and alerts via email
            </p>
          </div>
          <Switch
            id="email-notifications"
            checked={preferences.email_notifications}
            onCheckedChange={(checked) => updatePreference('email_notifications', checked)}
          />
        </div>

        {/* Missed Dose Alerts */}
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="missed-dose-alerts">Missed Dose Alerts</Label>
            <p className="text-sm text-muted-foreground">
              Get notified when you miss a scheduled medication dose
            </p>
          </div>
          <Switch
            id="missed-dose-alerts"
            checked={preferences.missed_dose_alerts}
            onCheckedChange={(checked) => updatePreference('missed_dose_alerts', checked)}
            disabled={!preferences.email_notifications}
          />
        </div>

        {/* Reminder Frequency */}
        <div className="space-y-2">
          <Label htmlFor="reminder-frequency">Reminder Frequency</Label>
          <p className="text-sm text-muted-foreground">
            How long after the scheduled time to send missed dose alerts
          </p>
          <div className="flex items-center gap-2">
            <Input
              id="reminder-frequency"
              type="number"
              min="5"
              max="120"
              value={preferences.reminder_frequency}
              onChange={(e) => updatePreference('reminder_frequency', parseInt(e.target.value))}
              className="w-20"
              disabled={!preferences.missed_dose_alerts}
            />
            <span className="text-sm text-muted-foreground">minutes</span>
          </div>
        </div>

        {/* Timezone */}
        <div className="space-y-2">
          <Label htmlFor="timezone">Timezone</Label>
          <Select
            value={preferences.timezone}
            onValueChange={(value) => updatePreference('timezone', value)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select timezone" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="UTC">UTC</SelectItem>
              <SelectItem value="America/New_York">Eastern Time (ET)</SelectItem>
              <SelectItem value="America/Chicago">Central Time (CT)</SelectItem>
              <SelectItem value="America/Denver">Mountain Time (MT)</SelectItem>
              <SelectItem value="America/Los_Angeles">Pacific Time (PT)</SelectItem>
              <SelectItem value="Europe/London">London (GMT)</SelectItem>
              <SelectItem value="Europe/Paris">Paris (CET)</SelectItem>
              <SelectItem value="Asia/Tokyo">Tokyo (JST)</SelectItem>
              <SelectItem value="Asia/Shanghai">Shanghai (CST)</SelectItem>
              <SelectItem value="Australia/Sydney">Sydney (AEST)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Quiet Hours */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Moon className="w-4 h-4" />
            <Label>Quiet Hours</Label>
          </div>
          <p className="text-sm text-muted-foreground">
            Set times when you don't want to receive notifications
          </p>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="quiet-start" className="text-sm">Start Time</Label>
              <Input
                id="quiet-start"
                type="time"
                value={preferences.quiet_hours_start}
                onChange={(e) => updatePreference('quiet_hours_start', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quiet-end" className="text-sm">End Time</Label>
              <Input
                id="quiet-end"
                type="time"
                value={preferences.quiet_hours_end}
                onChange={(e) => updatePreference('quiet_hours_end', e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end pt-4">
          <Button onClick={savePreferences} disabled={saving}>
            {saving ? 'Saving...' : 'Save Preferences'}
          </Button>
        </div>

        {/* Test Email Notifications */}
        <div className="space-y-4 pt-6 border-t">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4" />
            <Label>Test Email Notifications</Label>
          </div>
          <p className="text-sm text-muted-foreground">
            Test your email notification system to ensure it's working correctly
          </p>
          
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              onClick={testMissedDoseCheck}
              disabled={testing}
            >
              {testing ? 'Testing...' : 'Test Missed Dose Check'}
            </Button>
            <Button 
              variant="outline" 
              onClick={testPreReminder}
              disabled={testing}
            >
              {testing ? 'Testing...' : 'Test Pre-Reminder'}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
