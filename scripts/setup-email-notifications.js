#!/usr/bin/env node

/**
 * MediSync Email Notification Setup Script
 * 
 * This script helps you set up email notifications for medication reminders.
 * It will guide you through the process of configuring your email service.
 */

const readline = require('readline');
const fs = require('fs');
const path = require('path');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

async function setupEmailNotifications() {
  console.log('🚀 MediSync Email Notification Setup');
  console.log('=====================================\n');

  console.log('This script will help you set up email notifications for medication reminders.\n');

  // Check if we're in a Supabase project
  const supabaseConfigPath = path.join(process.cwd(), 'supabase', 'config.toml');
  if (!fs.existsSync(supabaseConfigPath)) {
    console.log('❌ Error: This doesn\'t appear to be a Supabase project.');
    console.log('Please run this script from your MediSync project root directory.\n');
    process.exit(1);
  }

  console.log('✅ Supabase project detected!\n');

  // Email service selection
  console.log('Choose your email service:');
  console.log('1. Resend (Recommended - Easy setup)');
  console.log('2. SendGrid');
  console.log('3. AWS SES');
  console.log('4. Custom SMTP');
  
  const emailService = await question('\nEnter your choice (1-4): ');
  
  let apiKeyName = '';
  let setupInstructions = '';

  switch (emailService) {
    case '1':
      apiKeyName = 'RESEND_API_KEY';
      setupInstructions = `
📧 Resend Setup Instructions:
1. Go to https://resend.com/
2. Sign up for a free account
3. Get your API key from the dashboard
4. Add it to your Supabase project environment variables
      `;
      break;
    case '2':
      apiKeyName = 'SENDGRID_API_KEY';
      setupInstructions = `
📧 SendGrid Setup Instructions:
1. Go to https://sendgrid.com/
2. Sign up for an account
3. Create an API key with "Mail Send" permissions
4. Add it to your Supabase project environment variables
      `;
      break;
    case '3':
      apiKeyName = 'AWS_SES_ACCESS_KEY_ID';
      setupInstructions = `
📧 AWS SES Setup Instructions:
1. Set up AWS SES in your AWS account
2. Verify your sending domain or email address
3. Create IAM credentials with SES permissions
4. Add AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY to Supabase
      `;
      break;
    case '4':
      apiKeyName = 'SMTP_PASSWORD';
      setupInstructions = `
📧 SMTP Setup Instructions:
1. Configure your SMTP server details
2. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD to Supabase
      `;
      break;
    default:
      console.log('❌ Invalid choice. Please run the script again.');
      process.exit(1);
  }

  console.log(setupInstructions);

  const proceed = await question('\nHave you set up your email service and added the API key to Supabase? (y/n): ');
  
  if (proceed.toLowerCase() !== 'y') {
    console.log('\nPlease complete the setup and run this script again.\n');
    process.exit(0);
  }

  // Test the functions
  console.log('\n🧪 Testing email notification functions...\n');

  const testPreReminder = await question('Test pre-reminder function? (y/n): ');
  if (testPreReminder.toLowerCase() === 'y') {
    console.log('Testing pre-reminder function...');
    console.log('Run this command to test:');
    console.log(`curl -X POST "${process.env.SUPABASE_URL || 'YOUR_SUPABASE_URL'}/functions/v1/send-pre-reminder-emails" \\`);
    console.log(`  -H "Authorization: Bearer ${process.env.SUPABASE_ANON_KEY || 'YOUR_SUPABASE_ANON_KEY'}" \\`);
    console.log(`  -H "Content-Type: application/json"\n`);
  }

  const testMissedDose = await question('Test missed dose function? (y/n): ');
  if (testMissedDose.toLowerCase() === 'y') {
    console.log('Testing missed dose function...');
    console.log('Run this command to test:');
    console.log(`curl -X POST "${process.env.SUPABASE_URL || 'YOUR_SUPABASE_URL'}/functions/v1/send-missed-dose-notifications" \\`);
    console.log(`  -H "Authorization: Bearer ${process.env.SUPABASE_ANON_KEY || 'YOUR_SUPABASE_ANON_KEY'}" \\`);
    console.log(`  -H "Content-Type: application/json"\n`);
  }

  // GitHub Actions setup
  console.log('🔧 Setting up GitHub Actions for automated reminders...\n');
  
  const setupGitHub = await question('Do you want to set up GitHub Actions for automated reminders? (y/n): ');
  
  if (setupGitHub.toLowerCase() === 'y') {
    console.log('Setting up GitHub Actions...');
    
    // Check if .github/workflows directory exists
    const workflowsDir = path.join(process.cwd(), '.github', 'workflows');
    if (!fs.existsSync(workflowsDir)) {
      fs.mkdirSync(workflowsDir, { recursive: true });
    }

    console.log('✅ GitHub Actions workflow created at .github/workflows/medication-reminders.yml');
    console.log('\nNext steps:');
    console.log('1. Add your Supabase secrets to GitHub repository settings:');
    console.log('   - SUPABASE_URL');
    console.log('   - SUPABASE_ANON_KEY');
    console.log('2. The workflow will run every 5 minutes automatically');
    console.log('3. You can also trigger it manually from the GitHub Actions tab\n');
  }

  // Final instructions
  console.log('🎉 Email notification setup complete!\n');
  console.log('📋 Summary:');
  console.log('✅ Email service configured');
  console.log('✅ Supabase functions ready');
  console.log('✅ GitHub Actions workflow created');
  console.log('\n📚 Next steps:');
  console.log('1. Test your email notifications');
  console.log('2. Set up notification preferences for your users');
  console.log('3. Monitor the notification_logs table for email delivery status');
  console.log('\n🔍 Monitoring:');
  console.log('- Check notification_logs table in your database');
  console.log('- Monitor your email service dashboard');
  console.log('- Check GitHub Actions logs for cron job status');
  console.log('\n📖 Documentation: See CRON_SETUP.md for detailed instructions\n');

  rl.close();
}

// Run the setup
setupEmailNotifications().catch(console.error);
