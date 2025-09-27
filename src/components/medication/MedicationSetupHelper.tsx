import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'
import { MedicationService } from '@/services/medicationService'
import { CheckCircle, AlertTriangle, Loader2 } from 'lucide-react'

interface MedicationSetupHelperProps {
  userId: string
  onComplete: () => void
}

export default function MedicationSetupHelper({ userId, onComplete }: MedicationSetupHelperProps) {
  const [generating, setGenerating] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [result, setResult] = useState<{ generated: number; errors: number } | null>(null)
  const { toast } = useToast()

  const generateLogs = async () => {
    setGenerating(true)
    try {
      const result = await MedicationService.generateMissingLogs(userId)
      setResult(result)
      setCompleted(true)
      
      toast({
        title: 'Logs Generated Successfully',
        description: `Generated ${result.generated} medication logs. ${result.errors > 0 ? `${result.errors} errors occurred.` : ''}`
      })
      
      onComplete()
    } catch (error: any) {
      console.error('Error generating logs:', error)
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'Failed to generate medication logs'
      })
    } finally {
      setGenerating(false)
    }
  }

  if (completed) {
    return (
      <Card className="border-green-200 bg-green-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-green-800">
            <CheckCircle className="w-5 h-5" />
            Setup Complete
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Alert>
            <CheckCircle className="h-4 w-4" />
            <AlertDescription>
              Successfully generated {result?.generated || 0} medication logs for tracking and notifications.
              {result?.errors && result.errors > 0 && (
                <span className="block mt-1 text-amber-600">
                  Note: {result.errors} errors occurred during generation.
                </span>
              )}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-amber-200 bg-amber-50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-amber-800">
          <AlertTriangle className="w-5 h-5" />
          Setup Required
        </CardTitle>
        <CardDescription className="text-amber-700">
          Generate medication tracking logs to enable notifications and adherence monitoring
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            To enable email notifications and medication tracking, you need to generate tracking logs 
            for your existing medications. This will create scheduled entries for the next 30 days.
          </AlertDescription>
        </Alert>
        
        <div className="flex items-center gap-2">
          <Button 
            onClick={generateLogs} 
            disabled={generating}
            className="bg-amber-600 hover:bg-amber-700"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Generating...
              </>
            ) : (
              'Generate Tracking Logs'
            )}
          </Button>
        </div>
        
        <p className="text-sm text-amber-700">
          This process will:
          <br />• Create tracking entries for all your medications
          <br />• Enable email notifications for missed doses
          <br />• Set up adherence monitoring
        </p>
      </CardContent>
    </Card>
  )
}
