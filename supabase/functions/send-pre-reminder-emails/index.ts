import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface UpcomingDoseData {
  medication_log_id: string;
  patient_id: string;
  medication_name: string;
  dosage: string;
  unit: string;
  scheduled_time: string;
  patient_name: string;
  patient_email: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const { data: upcoming, error } = await supabase.rpc('find_upcoming_doses_for_pre_reminder')
    if (error) {
      console.error('Error fetching upcoming doses:', error)
      throw error
    }

    if (!upcoming || upcoming.length === 0) {
      return new Response(
        JSON.stringify({ message: 'No upcoming doses within 5 minutes', count: 0 }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      )
    }

    const results: any[] = []

    for (const dose of upcoming as UpcomingDoseData[]) {
      try {
        const { data: prefRows } = await supabase
          .from('notification_preferences')
          .select('*')
          .eq('user_id', dose.patient_id)
          .order('updated_at', { ascending: false })
          .limit(1)
        const preferences = prefRows && prefRows[0]

        if (!preferences?.email_notifications) {
          continue
        }

        if (isInQuietHours(preferences)) {
          continue
        }

        const emailSent = await sendReminderEmail(
          dose.patient_email,
          dose.patient_name,
          dose.medication_name,
          dose.dosage,
          dose.unit,
          dose.scheduled_time,
        )

        await supabase
          .from('notification_logs')
          .insert({
            patient_id: dose.patient_id,
            medication_log_id: dose.medication_log_id,
            notification_type: 'reminder',
            email_sent: emailSent,
            sent_at: emailSent ? new Date().toISOString() : null,
            email_subject: `Upcoming Medication in 5 minutes: ${dose.medication_name}`,
            email_content: `Reminder: ${dose.medication_name} at ${new Date(dose.scheduled_time).toLocaleString()}`,
          })

        results.push({
          medication_log_id: dose.medication_log_id,
          patient_id: dose.patient_id,
          email_sent: emailSent,
        })
      } catch (e: any) {
        console.error('Error processing upcoming dose', e)
        results.push({ medication_log_id: dose.medication_log_id, error: e.message })
      }
    }

    return new Response(
      JSON.stringify({ message: 'Pre-reminder emails processed', count: upcoming.length, results }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )
  } catch (error: any) {
    console.error('Error in pre-reminder function:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})

function isInQuietHours(preferences: any): boolean {
  if (!preferences.quiet_hours_start || !preferences.quiet_hours_end) {
    return false
  }
  const now = new Date()
  const currentTime = now.toTimeString().substr(0, 5)
  const startTime = preferences.quiet_hours_start
  const endTime = preferences.quiet_hours_end
  if (startTime > endTime) {
    return currentTime >= startTime || currentTime <= endTime
  } else {
    return currentTime >= startTime && currentTime <= endTime
  }
}

async function sendReminderEmail(
  email: string,
  recipientName: string,
  medicationName: string,
  dosage: string,
  unit: string,
  scheduledTime: string,
): Promise<boolean> {
  try {
    const resendApiKey = Deno.env.get('RESEND_API_KEY')
    if (!resendApiKey) {
      console.warn('RESEND_API_KEY not found, skipping email send')
      return false
    }

    const subject = `Upcoming Medication in 5 minutes: ${medicationName}`
    const html = generateEmailTemplate(recipientName, medicationName, dosage, unit, scheduledTime)

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'MediSync <notifications@medisync.app>',
        to: [email],
        subject,
        html,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      console.error(`Failed to send reminder email to ${email}:`, error)
      return false
    }
    return true
  } catch (e) {
    console.error(`Error sending reminder email to ${email}:`, e)
    return false
  }
}

function generateEmailTemplate(
  recipientName: string,
  medicationName: string,
  dosage: string,
  unit: string,
  scheduledTime: string,
): string {
  const timeString = new Date(scheduledTime).toLocaleString()
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Medication Reminder</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #f0f9ff; padding: 20px; border-radius: 8px; margin-bottom: 20px; }
          .info { background: #e9ecef; padding: 15px; border-radius: 8px; margin: 15px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin: 0; color: #0369a1;">MediSync Reminder</h1>
          </div>
          <p>Hi ${recipientName},</p>
          <p>This is a reminder that you have a medication scheduled in approximately 5 minutes.</p>
          <div class="info">
            <p><strong>Medication:</strong> ${medicationName}</p>
            <p><strong>Dosage:</strong> ${dosage} ${unit}</p>
            <p><strong>Scheduled Time:</strong> ${timeString}</p>
          </div>
          <p>Please take your medication on time and mark it as taken in MediSync.</p>
        </div>
      </body>
    </html>
  `
}


