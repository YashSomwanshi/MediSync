import { supabase } from '@/integrations/supabase/client'

export interface NotificationPreferences {
  id?: string
  user_id: string
  email_notifications: boolean
  missed_dose_alerts: boolean
  reminder_frequency: number // minutes after scheduled time
  quiet_hours_start: string
  quiet_hours_end: string
  timezone: string
  created_at?: string
  updated_at?: string
}

export interface NotificationLog {
  id: string
  patient_id: string
  caregiver_id?: string
  medication_log_id: string
  notification_type: 'missed_dose' | 'reminder' | 'escalation'
  email_sent: boolean
  sent_at?: string
  email_subject?: string
  email_content?: string
  created_at: string
  updated_at: string
}

export class NotificationService {
  /**
   * Get user's notification preferences
   */
  static async getNotificationPreferences(userId: string): Promise<NotificationPreferences | null> {
    const { data, error } = await supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1)

    if (error) {
      console.error('Error fetching notification preferences:', error)
      return null
    }

    return (data && data[0]) || null
  }

  /**
   * Update user's notification preferences
   */
  static async updateNotificationPreferences(
    userId: string, 
    preferences: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences | null> {
    const { data, error } = await supabase
      .from('notification_preferences')
      .upsert({
        user_id: userId,
        ...preferences,
        updated_at: new Date().toISOString()
      })
      .select()

    if (error) {
      console.error('Error updating notification preferences:', error)
      return null
    }

    return (data && data[0]) || null
  }

  /**
   * Get notification logs for a user
   */
  static async getNotificationLogs(userId: string, limit = 50): Promise<NotificationLog[]> {
    const { data, error } = await supabase
      .from('notification_logs')
      .select('*')
      .or(`patient_id.eq.${userId},caregiver_id.eq.${userId}`)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (error) {
      console.error('Error fetching notification logs:', error)
      return []
    }

    return data || []
  }

  /**
   * Trigger manual check for missed doses
   */
  static async triggerMissedDoseCheck(): Promise<{ success: boolean; message: string }> {
    try {
      const { data, error } = await supabase.functions.invoke('send-missed-dose-notifications')

      if (error) {
        throw error
      }

      return {
        success: true,
        message: data.message || 'Missed dose check completed successfully'
      }
    } catch (error: any) {
      console.error('Error triggering missed dose check:', error)
      return {
        success: false,
        message: error.message || 'Failed to trigger missed dose check'
      }
    }
  }

  /**
   * Get today's medication schedule with notification status
   */
  static async getTodaysMedicationSchedule(userId: string) {
    const today = new Date()
    const startOfDay = new Date(today.setHours(0, 0, 0, 0))
    const endOfDay = new Date(today.setHours(23, 59, 59, 999))

    const { data, error } = await supabase
      .from('medication_logs')
      .select(`
        *,
        medication_schedules!inner (
          *,
          medications!inner (
            name,
            dosage,
            unit,
            instructions
          )
        )
      `)
      .eq('patient_id', userId)
      .gte('scheduled_time', startOfDay.toISOString())
      .lte('scheduled_time', endOfDay.toISOString())
      .order('scheduled_time', { ascending: true })

    if (error) {
      console.error('Error fetching today\'s medication schedule:', error)
      return []
    }

    return data || []
  }

  /**
   * Mark medication as taken
   */
  static async markMedicationTaken(medicationLogId: string, notes?: string) {
    const { error } = await supabase
      .from('medication_logs')
      .update({
        status: 'taken',
        actual_time: new Date().toISOString(),
        notes: notes || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', medicationLogId)

    if (error) {
      console.error('Error marking medication as taken:', error)
      throw error
    }

    return true
  }

  /**
   * Mark medication as missed
   */
  static async markMedicationMissed(medicationLogId: string, notes?: string) {
    const { error } = await supabase
      .from('medication_logs')
      .update({
        status: 'missed',
        notes: notes || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', medicationLogId)

    if (error) {
      console.error('Error marking medication as missed:', error)
      throw error
    }

    return true
  }

  /**
   * Skip medication dose
   */
  static async skipMedication(medicationLogId: string, notes?: string) {
    const { error } = await supabase
      .from('medication_logs')
      .update({
        status: 'skipped',
        notes: notes || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', medicationLogId)

    if (error) {
      console.error('Error skipping medication:', error)
      throw error
    }

    return true
  }

  /**
   * Get medication adherence statistics
   */
  static async getAdherenceStats(userId: string, days = 7) {
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)

    const { data, error } = await supabase
      .from('medication_logs')
      .select('status')
      .eq('patient_id', userId)
      .gte('scheduled_time', startDate.toISOString())

    if (error) {
      console.error('Error fetching adherence stats:', error)
      return { taken: 0, missed: 0, skipped: 0, total: 0, adherenceRate: 0 }
    }

    const stats = data.reduce((acc, log) => {
      acc[log.status] = (acc[log.status] || 0) + 1
      acc.total += 1
      return acc
    }, { taken: 0, missed: 0, skipped: 0, pending: 0, total: 0 })

    const adherenceRate = stats.total > 0 
      ? Math.round((stats.taken / (stats.taken + stats.missed + stats.skipped)) * 100)
      : 0

    return {
      ...stats,
      adherenceRate
    }
  }
}
