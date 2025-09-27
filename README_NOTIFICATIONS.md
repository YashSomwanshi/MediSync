# MediSync Email Notification System

This document explains the email notification system for MediSync, which sends automated alerts to patients and caregivers when medications are missed.

## Overview

The notification system consists of:

1. **Database Schema**: Tables for notification preferences, logs, and tracking
2. **Edge Functions**: Serverless functions for missed doses and pre-reminders
3. **Frontend Components**: UI for managing notification preferences and tracking medications
4. **Automated Scheduling**: Cron jobs to regularly check for missed doses and pre-reminders

## Features

- ✅ **Missed Dose Alerts**: Automatic email notifications when patients miss scheduled doses
- ✅ **Caregiver Notifications**: Alerts sent to designated caregivers
- ✅ **Customizable Preferences**: Users can configure notification settings
- ✅ **Quiet Hours**: Set times when notifications are not sent
- ✅ **Multiple Timezones**: Support for different time zones
- ✅ **Email Templates**: Professional HTML email templates
- ✅ **Notification Logs**: Track all sent notifications
- ✅ **Adherence Tracking**: Monitor medication adherence rates

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Cron Job      │───▶│  Edge Functions  │───▶│  Email Service  │
│  (Every 15min)  │    │ (Missed/Reminder)│    │   (Resend)      │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │
                                ▼
                       ┌──────────────────┐
                       │   Database       │
                       │ - medication_logs│
                       │ - notification_* │
                       │ - profiles       │
                       └──────────────────┘
```

## Database Schema

### New Tables Added

#### `notification_preferences`
Stores user notification preferences:
- `email_notifications`: Enable/disable email notifications
- `missed_dose_alerts`: Enable/disable missed dose alerts
- `reminder_frequency`: Minutes after scheduled time to send alerts
- `quiet_hours_start/end`: Times when notifications are disabled
- `timezone`: User's timezone

#### `notification_logs`
Tracks all notification attempts:
- `patient_id`: Patient who missed the dose
- `caregiver_id`: Caregiver who received notification (if applicable)
- `medication_log_id`: Reference to the missed dose
- `notification_type`: Type of notification (missed_dose, reminder, escalation)
- `email_sent`: Whether email was successfully sent
- `sent_at`: Timestamp when email was sent

### Enhanced Functions

#### `check_missed_doses()`
Returns missed doses that need notifications:
- Finds pending medications past their scheduled time
- Includes patient and caregiver information
- Filters out already notified doses

#### `mark_medication_missed()`
Marks a medication log as missed after notification.

## Edge Function: `send-missed-dose-notifications`

### Features
- Checks for missed doses every 15 minutes
- Sends emails to patients and caregivers
- Respects user notification preferences
- Handles quiet hours
- Logs all notification attempts
- Professional HTML email templates

### Email Templates

#### Patient Email
- Clear missed dose alert
- Medication details (name, dosage, scheduled time)
- Instructions to log if already taken
- Professional styling

#### Caregiver Email
- Patient information
- Medication details
- Call to action to check on patient
- Access to caregiver dashboard

## Edge Function: `send-pre-reminder-emails`

Sends emails approximately 5 minutes prior to scheduled doses.

### Features
- Finds upcoming doses using `find_upcoming_doses_for_pre_reminder()`
- Respects user preferences and quiet hours
- Logs `notification_type = 'reminder'`

## Frontend Components

### `NotificationSettings`
- Toggle email notifications on/off
- Configure missed dose alerts
- Set reminder frequency (5-120 minutes)
- Configure quiet hours
- Select timezone

### `MedicationTracker`
- View today's medication schedule
- Mark medications as taken/missed/skipped
- Add notes to doses
- Real-time status updates

## Setup Instructions

### 1. Database Migration
Run the migration to create notification tables:
```sql
-- Already included in: supabase/migrations/20250125000000_notification_system.sql
```

### 2. Deploy Edge Function
```bash
supabase functions deploy send-missed-dose-notifications
supabase functions deploy send-pre-reminder-emails
```

### 3. Set Environment Variables
In your Supabase project settings, add:
- `RESEND_API_KEY`: Your Resend API key for sending emails
- `EMAIL_DOMAIN`: (Optional) Your custom email domain
- `EMAIL_FROM`: (Optional) Custom sender email

### 4. Set Up Cron Job
Choose one of these options:

#### Option A: GitHub Actions (Recommended)
The workflow is created at `.github/workflows/missed-dose-checker.yml` and includes both functions.

#### Option B: External Cron Service
Use services like cron-job.org or EasyCron with:
- URL: `https://your-project.supabase.co/functions/v1/send-missed-dose-notifications`
- Schedule: Every 15 minutes
- Headers: `Authorization: Bearer YOUR_SUPABASE_ANON_KEY`

#### Option C: Server Cron
```bash
*/15 * * * * curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY"
*/15 * * * * curl -X POST "https://your-project.supabase.co/functions/v1/send-pre-reminder-emails" -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY"
```

### 5. Email Service Setup

#### Using Resend (Recommended)
1. Sign up at https://resend.com/
2. Get API key from dashboard
3. Add to Supabase environment variables

#### Alternative: SendGrid/AWS SES
Update the Edge Function code to use your preferred email service.

## Testing

### Manual Function Test
```bash
curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" \
  -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json"
```

### Create Test Data
1. Add a medication to a patient
2. Create a medication schedule
3. Create a pending medication log with past scheduled time
4. Run the function manually
5. Check notification_logs table for results

## Monitoring

### Check Notification Logs
```sql
SELECT * FROM notification_logs 
ORDER BY created_at DESC 
LIMIT 10;
```

### Check Missed Doses
```sql
SELECT * FROM check_missed_doses();
```

### Monitor Adherence
```sql
SELECT 
  patient_id,
  COUNT(*) as total_doses,
  COUNT(*) FILTER (WHERE status = 'taken') as taken_doses,
  ROUND(COUNT(*) FILTER (WHERE status = 'taken') * 100.0 / COUNT(*), 2) as adherence_rate
FROM medication_logs 
WHERE scheduled_time >= NOW() - INTERVAL '7 days'
GROUP BY patient_id;
```

## Troubleshooting

### Common Issues

1. **Function not triggering**
   - Check cron job URL and authentication
   - Verify GitHub secrets are set
   - Test function manually first

2. **Emails not sending**
   - Verify email service API key
   - Check email service quota/limits
   - Review notification_logs for errors

3. **No missed doses found**
   - Ensure medication schedules exist
   - Check medication_logs have pending status
   - Verify scheduled times are in the past

4. **Database errors**
   - Check Supabase connection
   - Verify RLS policies
   - Review function permissions

### Debug Steps

1. Check the notification_logs table for recent entries
2. Review Supabase function logs
3. Test with a single patient's data
4. Verify email service configuration
5. Check user notification preferences

## Security Considerations

- All database access uses Row Level Security (RLS)
- Edge functions require proper authentication
- Email content doesn't include sensitive medical information
- User preferences are respected (opt-in notifications)
- Caregiver relationships require explicit consent

## Future Enhancements

- Push notifications via mobile app
- SMS notifications as backup
- Escalation workflows for critical medications
- Integration with healthcare provider systems
- Advanced analytics and reporting
- Multi-language email templates

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review Supabase function logs
3. Test with sample data
4. Contact support with specific error messages
