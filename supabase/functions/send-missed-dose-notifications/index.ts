import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface MissedDoseData {
  medication_log_id: string;
  patient_id: string;
  medication_name: string;
  dosage: string;
  unit: string;
  scheduled_time: string;
  patient_name: string;
  patient_email: string;
  caregivers: Array<{
    caregiver_id: string;
    caregiver_name: string;
    caregiver_email: string;
  }>;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Create Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get missed doses from the database
    const { data: missedDoses, error } = await supabase.rpc('check_missed_doses')
    
    if (error) {
      console.error('Error fetching missed doses:', error)
      throw error
    }

    if (!missedDoses || missedDoses.length === 0) {
      return new Response(
        JSON.stringify({ message: 'No missed doses found', count: 0 }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200 
        }
      )
    }

    const results = []

    // Process each missed dose
    for (const dose of missedDoses as MissedDoseData[]) {
      try {
        // Get patient's notification preferences
        const { data: prefRows } = await supabase
          .from('notification_preferences')
          .select('*')
          .eq('user_id', dose.patient_id)
          .order('updated_at', { ascending: false })
          .limit(1)
        const preferences = prefRows && prefRows[0]

        // Skip if notifications are disabled
        if (!preferences?.email_notifications || !preferences?.missed_dose_alerts) {
          continue
        }

        // Check quiet hours
        if (isInQuietHours(preferences)) {
          continue
        }

        // Send notification to patient
        const patientEmailSent = await sendMissedDoseEmail(
          dose.patient_email,
          dose.patient_name,
          dose.medication_name,
          dose.dosage,
          dose.unit,
          dose.scheduled_time,
          'patient'
        )

        // Log notification for patient
        await supabase
          .from('notification_logs')
          .insert({
            patient_id: dose.patient_id,
            medication_log_id: dose.medication_log_id,
            notification_type: 'missed_dose',
            email_sent: patientEmailSent,
            sent_at: patientEmailSent ? new Date().toISOString() : null,
            email_subject: `Missed Medication: ${dose.medication_name}`,
            email_content: `You missed your scheduled dose of ${dose.medication_name} at ${new Date(dose.scheduled_time).toLocaleString()}`
          })

        // Send notifications to caregivers
        for (const caregiver of dose.caregivers) {
          const caregiverEmailSent = await sendMissedDoseEmail(
            caregiver.caregiver_email,
            caregiver.caregiver_name,
            dose.medication_name,
            dose.dosage,
            dose.unit,
            dose.scheduled_time,
            'caregiver',
            dose.patient_name
          )

          // Log notification for caregiver
          await supabase
            .from('notification_logs')
            .insert({
              patient_id: dose.patient_id,
              caregiver_id: caregiver.caregiver_id,
              medication_log_id: dose.medication_log_id,
              notification_type: 'missed_dose',
              email_sent: caregiverEmailSent,
              sent_at: caregiverEmailSent ? new Date().toISOString() : null,
              email_subject: `Patient Missed Medication: ${dose.medication_name}`,
              email_content: `${dose.patient_name} missed their scheduled dose of ${dose.medication_name} at ${new Date(dose.scheduled_time).toLocaleString()}`
            })
        }

        // Mark medication as missed
        await supabase.rpc('mark_medication_missed', { med_log_id: dose.medication_log_id })

        results.push({
          medication_log_id: dose.medication_log_id,
          patient_id: dose.patient_id,
          patient_email_sent: patientEmailSent,
          caregiver_emails_sent: dose.caregivers.length
        })

      } catch (error) {
        console.error(`Error processing missed dose ${dose.medication_log_id}:`, error)
        results.push({
          medication_log_id: dose.medication_log_id,
          patient_id: dose.patient_id,
          error: error.message
        })
      }
    }

    return new Response(
      JSON.stringify({ 
        message: 'Missed dose notifications processed', 
        count: missedDoses.length,
        results 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    console.error('Error in missed dose notification function:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500 
      }
    )
  }
})

function isInQuietHours(preferences: any): boolean {
  if (!preferences.quiet_hours_start || !preferences.quiet_hours_end) {
    return false
  }

  const now = new Date()
  const currentTime = now.toTimeString().substr(0, 5) // HH:MM format
  
  const startTime = preferences.quiet_hours_start
  const endTime = preferences.quiet_hours_end

  // Handle quiet hours that span midnight (e.g., 22:00 to 08:00)
  if (startTime > endTime) {
    return currentTime >= startTime || currentTime <= endTime
  } else {
    return currentTime >= startTime && currentTime <= endTime
  }
}

async function sendMissedDoseEmail(
  email: string,
  recipientName: string,
  medicationName: string,
  dosage: string,
  unit: string,
  scheduledTime: string,
  recipientType: 'patient' | 'caregiver',
  patientName?: string
): Promise<boolean> {
  try {
    // For now, we'll use a simple email service
    // In production, you might want to use SendGrid, AWS SES, or similar
    
    const emailSubject = recipientType === 'patient' 
      ? `Missed Medication: ${medicationName}`
      : `Patient Missed Medication: ${medicationName}`

    const emailBody = generateEmailTemplate(
      recipientName,
      medicationName,
      dosage,
      unit,
      scheduledTime,
      recipientType,
      patientName
    )

    // Using Resend for email sending (you can replace with your preferred service)
    const resendApiKey = Deno.env.get('RESEND_API_KEY')
    
    if (!resendApiKey) {
      console.warn('RESEND_API_KEY not found, skipping email send')
      return false
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'MediSync <notifications@medisync.app>',
        to: [email],
        subject: emailSubject,
        html: emailBody,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      console.error(`Failed to send email to ${email}:`, error)
      return false
    }

    console.log(`Email sent successfully to ${email}`)
    return true

  } catch (error) {
    console.error(`Error sending email to ${email}:`, error)
    return false
  }
}

function generateEmailTemplate(
  recipientName: string,
  medicationName: string,
  dosage: string,
  unit: string,
  scheduledTime: string,
  recipientType: 'patient' | 'caregiver',
  patientName?: string
): string {
  const scheduledDateTime = new Date(scheduledTime)
  const timeString = scheduledDateTime.toLocaleString()
  
  if (recipientType === 'patient') {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Missed Medication Reminder</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px; }
          .alert { background: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; border-radius: 8px; margin: 20px 0; }
          .medication-info { background: #e9ecef; padding: 15px; border-radius: 8px; margin: 15px 0; }
          .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #dee2e6; font-size: 14px; color: #6c757d; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin: 0; color: #495057;">MediSync Medication Reminder</h1>
          </div>
          
          <h2>Hi ${recipientName},</h2>
          
          <div class="alert">
            <h3 style="margin-top: 0; color: #856404;">⚠️ Missed Medication Alert</h3>
            <p style="margin-bottom: 0;">You missed a scheduled medication dose. Please take your medication as soon as possible.</p>
          </div>
          
          <div class="medication-info">
            <h3 style="margin-top: 0;">Medication Details:</h3>
            <p><strong>Medication:</strong> ${medicationName}</p>
            <p><strong>Dosage:</strong> ${dosage} ${unit}</p>
            <p><strong>Scheduled Time:</strong> ${timeString}</p>
          </div>
          
          <p>If you've already taken this medication, please log it in your MediSync dashboard to update your records.</p>
          
          <p>If you have any concerns about missing this dose, please consult with your healthcare provider.</p>
          
          <div class="footer">
            <p>This is an automated message from MediSync. Please do not reply to this email.</p>
            <p>If you need to update your notification preferences, please visit your MediSync dashboard.</p>
          </div>
        </div>
      </body>
      </html>
    `
  } else {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Patient Missed Medication Alert</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px; }
          .alert { background: #f8d7da; border: 1px solid #f5c6cb; padding: 15px; border-radius: 8px; margin: 20px 0; }
          .medication-info { background: #e9ecef; padding: 15px; border-radius: 8px; margin: 15px 0; }
          .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #dee2e6; font-size: 14px; color: #6c757d; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin: 0; color: #495057;">MediSync Caregiver Alert</h1>
          </div>
          
          <h2>Hi ${recipientName},</h2>
          
          <div class="alert">
            <h3 style="margin-top: 0; color: #721c24;">🚨 Patient Missed Medication</h3>
            <p style="margin-bottom: 0;">${patientName} missed a scheduled medication dose and may need your assistance.</p>
          </div>
          
          <div class="medication-info">
            <h3 style="margin-top: 0;">Medication Details:</h3>
            <p><strong>Patient:</strong> ${patientName}</p>
            <p><strong>Medication:</strong> ${medicationName}</p>
            <p><strong>Dosage:</strong> ${dosage} ${unit}</p>
            <p><strong>Scheduled Time:</strong> ${timeString}</p>
          </div>
          
          <p>Please check on ${patientName} and assist them with taking their medication if needed.</p>
          
          <p>You can view their medication schedule and adherence history in your MediSync caregiver dashboard.</p>
          
          <div class="footer">
            <p>This is an automated alert from MediSync. Please do not reply to this email.</p>
            <p>If you need to update your notification preferences, please visit your MediSync dashboard.</p>
          </div>
        </div>
      </body>
      </html>
    `
  }
}
