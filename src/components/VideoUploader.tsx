import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';

interface VideoUploaderProps {
  onUpload: (file: File) => void;
  isUploading: boolean;
}

export function VideoUploader({ onUpload, isUploading }: VideoUploaderProps) {
  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      onUpload(acceptedFiles[0]);
    }
  }, [onUpload]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'video/*': []
    },
    disabled: isUploading,
    multiple: false
  });

  return (
    <div
      {...getRootProps()}
      className={`p-10 border-2 border-dashed rounded-lg text-center cursor-pointer transition-colors
        ${isDragActive ? 'border-blue-500 bg-blue-50/10' : 'border-gray-600 hover:border-gray-400'}
        ${isUploading ? 'opacity-50 cursor-not-allowed' : ''}
      `}
      data-testid="dropzone"
    >
      <input {...getInputProps()} data-testid="file-input" />
      {isUploading ? (
        <p>Uploading...</p>
      ) : isDragActive ? (
        <p className="text-blue-400">Drop the video here...</p>
      ) : (
        <div>
          <p className="text-lg mb-2">Drag & drop a video here, or click to select</p>
          <p className="text-sm text-gray-400">Supports MP4, MOV, AVI</p>
        </div>
      )}
    </div>
  );
}
