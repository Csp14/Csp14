import { VideoData } from '../types';

interface StatusTrackerProps {
  data: VideoData;
}

export function StatusTracker({ data }: StatusTrackerProps) {
  const steps = [
    { status: 'uploading', label: 'Uploading' },
    { status: 'processing', label: 'Processing' },
    { status: 'ready', label: 'Ready' },
  ];

  const getStepStatus = (stepStatus: string) => {
    if (data.status === 'error') return 'error';
    if (data.status === stepStatus) return 'current';
    
    // Simple logic: if we are at 'ready', 'processing' and 'uploading' are done.
    // If we are at 'processing', 'uploading' is done.
    const order = ['idle', 'uploading', 'processing', 'ready'];
    const currentIndex = order.indexOf(data.status);
    const stepIndex = order.indexOf(stepStatus);
    
    if (currentIndex > stepIndex) return 'complete';
    return 'pending';
  };

  return (
    <div className="w-full max-w-md mx-auto my-8">
      <div className="flex justify-between items-center">
        {steps.map((step, index) => {
          const status = getStepStatus(step.status);
          return (
            <div key={step.status} className="flex flex-col items-center flex-1">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center border-2 
                  ${status === 'complete' ? 'bg-green-500 border-green-500 text-white' : 
                    status === 'current' ? 'border-blue-500 text-blue-500' : 
                    'border-gray-600 text-gray-600'}
                `}
              >
                {status === 'complete' ? '✓' : index + 1}
              </div>
              <span className={`text-sm mt-2 ${status === 'current' ? 'text-blue-500 font-bold' : 'text-gray-400'}`}>
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
      {data.status === 'processing' && (
         <div className="mt-4 w-full bg-gray-700 rounded-full h-2.5">
            <div className="bg-blue-600 h-2.5 rounded-full" style={{ width: `${data.progress}%` }}></div>
         </div>
      )}
      {data.status === 'error' && (
        <div className="mt-4 p-4 bg-red-900/50 text-red-200 rounded text-center">
          An error occurred during processing.
        </div>
      )}
    </div>
  );
}
