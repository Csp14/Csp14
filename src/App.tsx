import { useState, useEffect } from 'react';
import { VideoUploader } from './components/VideoUploader';
import { StatusTracker } from './components/StatusTracker';
import { Preview } from './components/Preview';
import { uploadVideo, getVideoStatus } from './api';
import { VideoData } from './types';

function App() {
  const [videoData, setVideoData] = useState<VideoData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleUpload = async (file: File) => {
    try {
      setError(null);
      // Optimistic update
      setVideoData({
        id: 'temp',
        filename: file.name,
        status: 'uploading',
        progress: 0
      });

      const data = await uploadVideo(file);
      setVideoData(data);
    } catch (err) {
      console.error(err);
      setError('Failed to upload video. Please try again.');
      setVideoData(null);
    }
  };

  useEffect(() => {
    let intervalId: any;

    if (videoData && (videoData.status === 'uploading' || videoData.status === 'processing')) {
      intervalId = setInterval(async () => {
        try {
          const status = await getVideoStatus(videoData.id);
          setVideoData(status);
          
          if (status.status === 'ready' || status.status === 'error') {
            clearInterval(intervalId);
          }
        } catch (err) {
          console.error('Polling error', err);
          // Don't stop polling immediately on one error, but maybe track consecutive errors
        }
      }, 2000);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [videoData?.status, videoData?.id]);

  return (
    <div className="min-h-screen p-4 md:p-8">
      <header className="mb-10 text-center">
        <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-500 text-transparent bg-clip-text">
            Magic Video Processor
        </h1>
        <p className="text-gray-400">Upload your video and let our AI handle the rest.</p>
      </header>

      <main className="max-w-4xl mx-auto">
        {!videoData ? (
          <div className="bg-gray-800 p-8 rounded-xl shadow-lg">
            <h2 className="text-2xl font-semibold mb-6">Upload Video</h2>
            {error && (
              <div className="mb-4 p-4 bg-red-900/50 text-red-200 rounded">
                {error}
              </div>
            )}
            <VideoUploader onUpload={handleUpload} isUploading={false} />
          </div>
        ) : (
          <div className="space-y-8">
            <StatusTracker data={videoData} />
            
            {videoData.status === 'ready' && (
                <Preview data={videoData} />
            )}

            {videoData.status === 'error' && (
                <div className="text-center">
                    <button 
                        onClick={() => setVideoData(null)}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
                    >
                        Try Again
                    </button>
                </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
