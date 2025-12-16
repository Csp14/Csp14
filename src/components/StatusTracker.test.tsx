import { render, screen } from '@testing-library/react';
import { StatusTracker } from './StatusTracker';
import { VideoData } from '../types';

describe('StatusTracker', () => {
  it('shows uploading status correctly', () => {
    const data: VideoData = {
      id: '1',
      filename: 'test.mp4',
      status: 'uploading',
      progress: 0
    };
    render(<StatusTracker data={data} />);
    
    // Uploading step should be current
    expect(screen.getByText('Uploading')).toHaveClass('text-blue-500');
    // Processing step should be pending
    expect(screen.getByText('Processing')).toHaveClass('text-gray-400');
  });

  it('shows ready status correctly', () => {
    const data: VideoData = {
      id: '1',
      filename: 'test.mp4',
      status: 'ready',
      progress: 100
    };
    render(<StatusTracker data={data} />);
    
    // All steps should be complete (or last one current, depending on logic)
    // Logic: if ready, it is "current" step? No, in my logic "ready" is the last step.
    // 'ready' step status: current if data.status is 'ready'.
    
    // Check for checkmarks or completed colors?
    // My component logic uses 'complete' status which renders a checkmark.
    // But for 'ready' step, it returns 'current' because data.status === 'ready'.
    
    expect(screen.getByText('Ready')).toHaveClass('text-blue-500');
  });
});
