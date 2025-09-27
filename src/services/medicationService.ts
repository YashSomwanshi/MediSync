import { supabase } from '@/integrations/supabase/client'

export interface Medication {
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

export class MedicationService {
  /**
   * Get all medications for a patient with their schedules
   */
  static async getMedications(userId: string): Promise<Medication[]> {
    const { data, error } = await supabase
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
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching medications:', error)
      throw error
    }

    return data || []
  }

  /**
   * Generate medication logs for existing medications that don't have logs
   */
  static async generateMissingLogs(userId: string): Promise<{ generated: number; errors: number }> {
    try {
      // Get all active medication schedules
      const { data: schedules, error: schedulesError } = await supabase
        .from('medication_schedules')
        .select(`
          *,
          medications!inner (
            patient_id
          )
        `)
        .eq('medications.patient_id', userId)
        .eq('is_active', true)

      if (schedulesError) throw schedulesError

      let generated = 0
      let errors = 0

      for (const schedule of schedules || []) {
        try {
          // Check if logs already exist for this schedule
          const { data: existingLogs } = await supabase
            .from('medication_logs')
            .select('id')
            .eq('schedule_id', schedule.id)
            .limit(1)

          if (existingLogs && existingLogs.length > 0) {
            continue // Skip if logs already exist
          }

          // Generate logs for the next 30 days
          const logs = this.generateLogsForSchedule(schedule)
          
          if (logs.length > 0) {
            const { error: insertError } = await supabase
              .from('medication_logs')
              .insert(logs)

            if (insertError) {
              console.error(`Error inserting logs for schedule ${schedule.id}:`, insertError)
              errors++
            } else {
              generated += logs.length
            }
          }
        } catch (error) {
          console.error(`Error processing schedule ${schedule.id}:`, error)
          errors++
        }
      }

      return { generated, errors }
    } catch (error) {
      console.error('Error generating missing logs:', error)
      throw error
    }
  }

  /**
   * Generate medication logs for a schedule
   */
  private static generateLogsForSchedule(schedule: any): any[] {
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

        // Only create logs for future dates or today
        if (scheduledTime >= new Date(new Date().setHours(0, 0, 0, 0))) {
          logs.push({
            schedule_id: schedule.id,
            patient_id: schedule.medications.patient_id,
            scheduled_time: scheduledTime.toISOString(),
            status: 'pending'
          })
        }
      }
    }

    return logs
  }

  /**
   * Clean up old medication logs (older than 90 days)
   */
  static async cleanupOldLogs(): Promise<number> {
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - 90)

    const { data, error } = await supabase
      .from('medication_logs')
      .delete()
      .lt('scheduled_time', cutoffDate.toISOString())
      .select('id')

    if (error) {
      console.error('Error cleaning up old logs:', error)
      throw error
    }

    return data?.length || 0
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
      throw error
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
