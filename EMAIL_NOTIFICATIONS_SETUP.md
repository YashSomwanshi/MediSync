# 📧 Email Notifications Setup

MediSync now includes a comprehensive email notification system for medication reminders! Here's how to set it up:

## 🚀 Quick Setup

### 1. Run the Setup Script
```bash
node scripts/setup-email-notifications.js
```

This interactive script will guide you through:
- Choosing your email service (Resend, SendGrid, AWS SES, or SMTP)
- Setting up API keys
- Testing the notification system
- Configuring GitHub Actions for automated reminders

### 2. Manual Setup (Alternative)

#### Step 1: Choose Email Service
- **Resend (Recommended)**: Easy setup, good free tier
- **SendGrid**: Popular choice, good deliverability
- **AWS SES**: Cost-effective for high volume
- **Custom SMTP**: Use your own email server

#### Step 2: Configure Supabase Environment Variables
1. Go to your Supabase project dashboard
2. Navigate to Settings > Edge Functions
3. Add these environment variables:
   - `RESEND_API_KEY` (if using Resend)
   - `SENDGRID_API_KEY` (if using SendGrid)
   - `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` (if using AWS SES)

#### Step 3: Set Up Automated Reminders
Choose one of these options:

**Option A: GitHub Actions (Recommended)**
- The workflow is already created at `.github/workflows/medication-reminders.yml`
- Add your Supabase secrets to GitHub repository settings
- Runs every 5 minutes automatically

**Option B: External Cron Service**
- Use cron-job.org (free) or EasyCron (paid)
- Set up cron job to call your Supabase functions every 5 minutes

**Option C: Server/VPS Cron**
```bash
# Add to your server's crontab
*/5 * * * * curl -X POST "https://your-project.supabase.co/functions/v1/send-pre-reminder-emails" -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY"
*/5 * * * * curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY"
```

## 🧪 Testing

### Test from Dashboard
1. Go to your MediSync dashboard
2. Navigate to the "Notifications" tab
3. Use the "Test Email Notifications" section
4. Click "Test Missed Dose Check" or "Test Pre-Reminder"

### Test via Command Line
```bash
# Test pre-reminder function
curl -X POST "https://your-project.supabase.co/functions/v1/send-pre-reminder-emails" \
  -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json"

# Test missed dose function
curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" \
  -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json"
```

## 📋 How It Works

### 1. Pre-Reminder Emails (5 minutes before)
- Checks for medications scheduled in the next 5 minutes
- Sends reminder emails to patients
- Respects user notification preferences and quiet hours

### 2. Missed Dose Notifications
- Checks for medications that were scheduled but not taken
- Sends alerts to both patients and caregivers
- Marks medications as missed in the database

### 3. Email Templates
- Professional HTML email templates
- Different templates for patients vs caregivers
- Responsive design for mobile devices

## ⚙️ Configuration

### User Notification Preferences
Users can configure:
- Email notifications on/off
- Missed dose alerts on/off
- Reminder frequency (minutes after scheduled time)
- Quiet hours (when not to send notifications)
- Timezone settings

### Database Tables
- `notification_preferences`: User notification settings
- `notification_logs`: Log of all sent notifications
- `medication_logs`: Medication tracking and status
- `medication_schedules`: When medications should be taken

## 🔍 Monitoring

### Check Notification Logs
```sql
-- View recent notifications
SELECT * FROM notification_logs 
ORDER BY created_at DESC 
LIMIT 50;

-- Check email delivery success rate
SELECT 
  notification_type,
  COUNT(*) as total,
  SUM(CASE WHEN email_sent THEN 1 ELSE 0 END) as sent,
  ROUND(SUM(CASE WHEN email_sent THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 2) as success_rate
FROM notification_logs 
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY notification_type;
```

### Monitor Email Service
- Check your email service dashboard (Resend, SendGrid, etc.)
- Monitor bounce rates and delivery statistics
- Set up alerts for failed deliveries

## 🛠️ Troubleshooting

### Common Issues

1. **Emails not sending**
   - Check your email service API key
   - Verify environment variables in Supabase
   - Check email service dashboard for errors

2. **Cron job not running**
   - Verify GitHub Actions secrets are set
   - Check GitHub Actions logs
   - Test functions manually

3. **No notifications found**
   - Ensure users have notification preferences set
   - Check that medications have schedules
   - Verify timezone settings

4. **Database errors**
   - Check Supabase connection
   - Verify RLS policies
   - Check function permissions

### Debug Steps
1. Check the `notification_logs` table for errors
2. Test functions manually via curl
3. Check Supabase Edge Function logs
4. Verify email service API keys

## 📚 Additional Resources

- [Supabase Edge Functions Documentation](https://supabase.com/docs/guides/functions)
- [Resend API Documentation](https://resend.com/docs)
- [SendGrid API Documentation](https://docs.sendgrid.com/)
- [AWS SES Documentation](https://docs.aws.amazon.com/ses/)

## 🆘 Support

If you need help:
1. Check the troubleshooting section above
2. Review the Supabase Edge Function logs
3. Test your email service API keys
4. Check the GitHub Actions workflow logs

For more help, see the main MediSync documentation or open an issue on GitHub.
