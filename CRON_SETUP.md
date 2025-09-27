# MediSync Cron Job Setup

## Option 1: Using GitHub Actions (Recommended)

Create a file at .github/workflows/missed-dose-checker.yml:

```yaml
name: Missed Dose Checker
on:
  schedule:
    - cron: '*/15 * * * *'  # Every 15 minutes (missed dose + pre-reminders)
  workflow_dispatch:  # Allow manual trigger

jobs:
  check-missed-doses:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Missed Dose Check
        run: |
          curl -X POST "${{ secrets.SUPABASE_URL }}/functions/v1/send-missed-dose-notifications" \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"

  pre-reminders:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Pre-Reminder Emails (5 min prior)
        run: |
          curl -X POST "${{ secrets.SUPABASE_URL }}/functions/v1/send-pre-reminder-emails" \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json"
```

## Option 2: Using External Cron Service

### Cron-job.org (Free)
1. Go to https://cron-job.org/
2. Create a new cron job with:
   - URL: `https://your-project.supabase.co/functions/v1/send-missed-dose-notifications`
   - Schedule: Every 15 minutes (`*/15 * * * *`)
   - Headers: `Authorization: Bearer YOUR_SUPABASE_ANON_KEY`

### EasyCron (Paid)
1. Go to https://www.easycron.com/
2. Create a new cron job with similar settings

## Option 3: Server/VPS Cron Job

Add to your server's crontab:

```bash
# Check for missed doses every 15 minutes
*/15 * * * * curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" -H "Content-Type: application/json"

# Daily reminder at 8 AM and 8 PM
0 8,20 * * * curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" -H "Content-Type: application/json"
```

## Testing the Function

You can test the function manually:

```bash
curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" \
  -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json"
```

## Environment Variables

Make sure to set these in your Supabase project settings:

1. Go to your Supabase project dashboard
2. Navigate to Settings > Edge Functions
3. Add the following environment variables:
   - `RESEND_API_KEY`: Your Resend API key for sending emails
   - `EMAIL_DOMAIN`: (Optional) Your custom email domain
   - `EMAIL_FROM`: (Optional) Custom sender email

## Email Service Setup

### Using Resend (Recommended)
1. Sign up at https://resend.com/
2. Get your API key from the dashboard
3. Add it to your Supabase environment variables

### Using SendGrid
1. Sign up at https://sendgrid.com/
2. Get your API key
3. Update the Edge Function to use SendGrid instead of Resend

### Using AWS SES
1. Set up AWS SES
2. Update the Edge Function to use AWS SES SDK

## Monitoring

Monitor your notification system by:

1. Checking the notification_logs table in your database
2. Setting up alerts for failed email sends
3. Monitoring your email service provider's dashboard

## Troubleshooting

Common issues:

1. **Function not triggering**: Check your cron job URL and authentication
2. **Emails not sending**: Verify your email service API key
3. **Database errors**: Check your Supabase connection and permissions
4. **No missed doses found**: Ensure you have medication schedules and logs

For more help, check the MediSync documentation or open an issue on GitHub.
