import { render, screen, fireEvent } from '@testing-library/react';
import { VideoUploader } from './VideoUploader';
import { vi } from 'vitest';

describe('VideoUploader', () => {
  it('renders correctly', () => {
    const onUpload = vi.fn();
    render(<VideoUploader onUpload={onUpload} isUploading={false} />);
    
    expect(screen.getByText(/Drag & drop a video here/i)).toBeInTheDocument();
  });

  it('shows uploading state', () => {
    const onUpload = vi.fn();
    render(<VideoUploader onUpload={onUpload} isUploading={true} />);
    
    expect(screen.getByText(/Uploading.../i)).toBeInTheDocument();
  });

  // Note: Drag and drop testing is complex, simpler to test input change
  // But react-dropzone hides the input.
});
