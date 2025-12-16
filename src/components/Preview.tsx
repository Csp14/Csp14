import { VideoData } from '../types';

interface PreviewProps {
  data: VideoData;
}

export function Preview({ data }: PreviewProps) {
  if (data.status !== 'ready') return null;

  return (
    <div className="flex flex-col md:flex-row gap-8 mt-8">
      {/* 9:16 Preview Frame */}
      <div className="flex-1 flex justify-center">
        <div className="relative aspect-[9/16] w-full max-w-[300px] bg-black rounded-lg overflow-hidden border border-gray-700 shadow-xl">
            {/* Placeholder for video player */}
            <div className="absolute inset-0 flex items-center justify-center text-gray-500">
               <span className="text-center p-4">
                 Video Preview<br/>
                 (9:16 Aspect Ratio)<br/>
                 {data.url && "Video URL available"}
               </span>
            </div>
            
            {/* Captions overlay simulation */}
            {data.captions && (
                <div className="absolute bottom-10 left-0 right-0 text-center px-4">
                    <span className="bg-black/50 text-white px-2 py-1 rounded text-sm">
                        {data.captions.substring(0, 30)}...
                    </span>
                </div>
            )}
        </div>
      </div>

      {/* Details & Download */}
      <div className="flex-1 space-y-6">
        <div className="bg-gray-800 p-6 rounded-lg">
            <h3 className="text-xl font-bold mb-4">Captions</h3>
            <p className="text-gray-300 bg-gray-900 p-4 rounded min-h-[100px]">
                {data.captions || "No captions available."}
            </p>
        </div>

        <div className="bg-gray-800 p-6 rounded-lg">
            <h3 className="text-xl font-bold mb-4">Voiceover</h3>
            {data.voiceoverUrl ? (
                <audio controls className="w-full">
                    <source src={data.voiceoverUrl} type="audio/mpeg" />
                    Your browser does not support the audio element.
                </audio>
            ) : (
                <p className="text-gray-500">No voiceover generated.</p>
            )}
        </div>

        <div className="pt-4">
            <a 
                href={data.url} 
                download 
                className="block w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-6 rounded text-center transition-colors"
            >
                Download Final Video
            </a>
        </div>
      </div>
    </div>
  );
}
