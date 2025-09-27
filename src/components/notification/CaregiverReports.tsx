import { useEffect, useState } from 'react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { NotificationService } from '@/services/notificationService'

interface Props {
  userId: string // caregiver or patient id
}

export default function CaregiverReports({ userId }: Props) {
  const [logs, setLogs] = useState<any[]>([])

  useEffect(() => {
    const load = async () => {
      const data = await NotificationService.getNotificationLogs(userId, 100)
      setLogs(data)
    }
    load()
  }, [userId])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notifications & Missed Doses</CardTitle>
        <CardDescription>Recent reminders and missed dose alerts</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {logs.length === 0 ? (
          <p className="text-muted-foreground">No notifications found.</p>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="border rounded p-3 flex items-center justify-between">
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground">{new Date(log.created_at).toLocaleString()}</div>
                <div className="font-medium">{log.email_subject}</div>
                <div className="text-sm">{log.email_content}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{log.notification_type}</Badge>
                <Badge variant={log.email_sent ? 'default' : 'destructive'}>{log.email_sent ? 'Email Sent' : 'Failed'}</Badge>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}


