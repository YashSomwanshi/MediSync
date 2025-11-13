#!/usr/bin/env node

/**
 * Setup script for MediSync notification system
 * This script helps configure the cron job for missed dose notifications
 */

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('🔧 Setting up MediSync notification system...\n');

// Check if we're in the right directory
if (!fs.existsSync('supabase/functions/send-missed-dose-notifications')) {
  console.error('❌ Error: Supabase functions not found. Please run this script from the project root.');
  process.exit(1);
}

// Create environment variables template
const envTemplate = `# MediSync Email Configuration
# Add these variables to your Supabase project settings

# Resend API Key (for sending emails)
# Get your API key from: https://resend.com/api-keys
RESEND_API_KEY=your_resend_api_key_here

# Optional: Custom email domain
# EMAIL_DOMAIN=your-domain.com
# EMAIL_FROM=MediSync <notifications@your-domain.com>
`;

const envPath = path.join(__dirname, '..', '.env.example');
fs.writeFileSync(envPath, envTemplate);
console.log('✅ Created .env.example file with email configuration template');

// Create cron setup instructions (escape GitHub Actions expressions inside strings)
const GHA = (s) => `\${{ ${s} }}`
const cronInstructions = `# MediSync Cron Job Setup

## Option 1: Using GitHub Actions (Recommended)

Create a file at .github/workflows/missed-dose-checker.yml:

\`\`\`yaml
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
          curl -X POST "${GHA('secrets.SUPABASE_URL')}/functions/v1/send-missed-dose-notifications" \\
            -H "Authorization: Bearer ${GHA('secrets.SUPABASE_ANON_KEY')}" \\
            -H "Content-Type: application/json"

  pre-reminders:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Pre-Reminder Emails (5 min prior)
        run: |
          curl -X POST "${GHA('secrets.SUPABASE_URL')}/functions/v1/send-pre-reminder-emails" \\
            -H "Authorization: Bearer ${GHA('secrets.SUPABASE_ANON_KEY')}" \\
            -H "Content-Type: application/json"
\`\`\`

## Option 2: Using External Cron Service

### Cron-job.org (Free)
1. Go to https://cron-job.org/
2. Create a new cron job with:
   - URL: \`https://your-project.supabase.co/functions/v1/send-missed-dose-notifications\`
   - Schedule: Every 15 minutes (\`*/15 * * * *\`)
   - Headers: \`Authorization: Bearer YOUR_SUPABASE_ANON_KEY\`

### EasyCron (Paid)
1. Go to https://www.easycron.com/
2. Create a new cron job with similar settings

## Option 3: Server/VPS Cron Job

Add to your server's crontab:

\`\`\`bash
# Check for missed doses every 15 minutes
*/15 * * * * curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" -H "Content-Type: application/json"

# Daily reminder at 8 AM and 8 PM
0 8,20 * * * curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" -H "Content-Type: application/json"
\`\`\`

## Testing the Function

You can test the function manually:

\`\`\`bash
curl -X POST "https://your-project.supabase.co/functions/v1/send-missed-dose-notifications" \\
  -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" \\
  -H "Content-Type: application/json"
\`\`\`

## Environment Variables

Make sure to set these in your Supabase project settings:

1. Go to your Supabase project dashboard
2. Navigate to Settings > Edge Functions
3. Add the following environment variables:
   - \`SMTP_HOST\`: smtp.gmail.com
   - \`SMTP_PORT\`: 465
   - \`SMTP_USERNAME\`: Your Gmail address (or App Password user)
   - \`SMTP_PASSWORD\`: Gmail App Password (required for Gmail)
   - \`SMTP_FROM\`: MediSync <youraddress@gmail.com>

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
`;

const cronPath = path.join(__dirname, '..', 'CRON_SETUP.md');
fs.writeFileSync(cronPath, cronInstructions);
console.log('✅ Created CRON_SETUP.md with detailed setup instructions');

// Create GitHub Actions workflow
const githubWorkflowDir = path.join(__dirname, '..', '.github', 'workflows');
if (!fs.existsSync(githubWorkflowDir)) {
  fs.mkdirSync(githubWorkflowDir, { recursive: true });
}

const workflowContent = `name: Missed Dose Checker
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
          curl -X POST "${GHA('secrets.SUPABASE_URL')}/functions/v1/send-missed-dose-notifications" \\
            -H "Authorization: Bearer ${GHA('secrets.SUPABASE_ANON_KEY')}" \\
            -H "Content-Type: application/json"
        env:
          SUPABASE_URL: ${GHA('secrets.SUPABASE_URL')}
          SUPABASE_ANON_KEY: ${GHA('secrets.SUPABASE_ANON_KEY')}

  pre-reminders:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Pre-Reminder Emails (5 min prior)
        run: |
          curl -X POST "${GHA('secrets.SUPABASE_URL')}/functions/v1/send-pre-reminder-emails" \\
            -H "Authorization: Bearer ${GHA('secrets.SUPABASE_ANON_KEY')}" \\
            -H "Content-Type: application/json"
        env:
          SUPABASE_URL: ${GHA('secrets.SUPABASE_URL')}
          SUPABASE_ANON_KEY: ${GHA('secrets.SUPABASE_ANON_KEY')}
`;

const workflowPath = path.join(githubWorkflowDir, 'missed-dose-checker.yml');
fs.writeFileSync(workflowPath, workflowContent);
console.log('✅ Created GitHub Actions workflow for automated missed dose checking');

console.log('\n🎉 Setup complete! Next steps:');
console.log('1. Set up your email service (Resend, SendGrid, etc.)');
console.log('2. Add environment variables to your Supabase project');
console.log('3. Deploy your Supabase functions: supabase functions deploy');
console.log('4. Set up GitHub secrets (SUPABASE_URL, SUPABASE_ANON_KEY)');
console.log('5. Test the function manually first');
console.log('6. Monitor the notification_logs table for results');
console.log('\n📖 See CRON_SETUP.md for detailed instructions');
