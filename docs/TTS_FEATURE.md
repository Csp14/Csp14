# Text-to-Speech (TTS) Feature Documentation

## Overview

The TTS feature automatically converts transcription captions into audio voiceovers using ElevenLabs API. When a transcription is completed, the system automatically triggers a TTS job to generate natural-sounding speech from the transcribed text.

## Features

- **Automatic Trigger**: TTS jobs are automatically enqueued when transcriptions complete
- **Long Text Handling**: Automatically chunks text that exceeds ElevenLabs' character limit
- **Configurable Voice**: Support for custom voice settings (voice ID, model, stability, similarity boost)
- **Multiple Chunks**: Handles long transcriptions by splitting into multiple audio files
- **Error Handling**: Graceful failure handling with detailed error messages
- **Audio Storage**: Saves audio files to local storage and serves them via HTTP
- **Metadata Tracking**: Records all audio generation metadata in the database

## Architecture

### Components

1. **ElevenLabsService** (`src/services/elevenlabs.ts`)
   - Handles communication with ElevenLabs API
   - Implements text chunking for long content
   - Manages audio file generation and storage

2. **TTSWorker** (`src/worker/ttsWorker.ts`)
   - Processes TTS jobs from the queue
   - Creates and updates AudioAsset records
   - Handles both single and chunked text processing

3. **QueueService** (`src/services/queue.ts`)
   - Manages TTS job queue
   - Provides `addTTSJob()` method to enqueue TTS requests

4. **WebhookController** (`src/controllers/webhookController.ts`)
   - Updated to trigger TTS after transcription completion
   - Enqueues TTS jobs for both Deepgram and AssemblyAI webhooks

### Database Schema

#### AudioAsset Model
```prisma
model AudioAsset {
  id              String        @id @default(cuid())
  transcriptionId String
  jobId           String
  provider        TTSProvider   @default(ELEVENLABS)
  status          AudioStatus   @default(PENDING)
  audioUrl        String?
  storageKey      String?
  duration        Float?
  fileSize        Int?
  format          String        @default("mp3")
  voiceId         String?
  voiceName       String?
  modelId         String?
  stability       Float?
  similarityBoost Float?
  chunkIndex      Int?
  totalChunks     Int?
  errorMessage    String?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt
  
  transcription   Transcription @relation(fields: [transcriptionId], references: [id], onDelete: Cascade)
  
  @@index([transcriptionId])
  @@index([jobId])
  @@map("audio_assets")
}
```

## Configuration

### Environment Variables

Add the following to your `.env` file:

```bash
# ElevenLabs API
ELEVENLABS_API_KEY="your_elevenlabs_api_key"
ELEVENLABS_VOICE_ID="Rachel"  # Optional: default voice
ELEVENLABS_MODEL_ID="eleven_multilingual_v2"
ELEVENLABS_VOICE_STABILITY="0.5"  # 0.0 to 1.0
ELEVENLABS_VOICE_SIMILARITY_BOOST="0.75"  # 0.0 to 1.0

# Storage
STORAGE_PATH="./uploads/audio"  # Path for storing audio files
```

### Voice Settings

- **Stability** (0.0 - 1.0): Controls the consistency of the voice. Higher values make the voice more stable and predictable.
- **Similarity Boost** (0.0 - 1.0): Enhances similarity to the original voice. Higher values make the voice more similar to the training data.

## Workflow

1. **Transcription Completion**
   - When Deepgram or AssemblyAI webhook fires with completed status
   - System checks if `captionText` is available
   
2. **TTS Job Enqueue**
   ```typescript
   await QueueService.addTTSJob({
     transcriptionId: 'trans-123',
     jobId: 'job-456',
     text: 'The transcribed text...',
     voiceId: 'Rachel', // Optional
     modelId: 'eleven_multilingual_v2', // Optional
     stability: 0.5, // Optional
     similarityBoost: 0.75, // Optional
   });
   ```

3. **Text Chunking**
   - Text is analyzed for length
   - If > 5000 characters, split into chunks at sentence boundaries
   - Each chunk becomes a separate audio file

4. **Audio Generation**
   - For each chunk, call ElevenLabs API
   - Save audio stream to local storage
   - Generate unique filename: `tts_{jobId}_{timestamp}.mp3`

5. **Database Updates**
   - Create AudioAsset record with PROCESSING status
   - Update with audio URL, file size, and duration on completion
   - Set FAILED status with error message on failure

6. **Audio Serving**
   - Audio files served via `/audio/{filename}` endpoint
   - Static file serving configured in Express

## API Usage

### Automatic Triggering

TTS is automatically triggered when transcription completes. No manual API calls needed.

### Manual Triggering (Optional)

To manually trigger TTS for an existing transcription:

```typescript
import { QueueService } from './services/queue';
import { prisma } from './services/database';

const transcription = await prisma.transcription.findUnique({
  where: { id: transcriptionId },
});

if (transcription && transcription.captionText) {
  await QueueService.addTTSJob({
    transcriptionId: transcription.id,
    jobId: transcription.jobId,
    text: transcription.captionText,
  });
}
```

### Retrieving Audio Assets

```typescript
// Get all audio assets for a transcription
const audioAssets = await prisma.audioAsset.findMany({
  where: { transcriptionId: 'trans-123' },
  orderBy: { chunkIndex: 'asc' },
});

// Check completion status
const allCompleted = audioAssets.every(asset => asset.status === 'COMPLETED');
```

## Text Chunking

The system automatically handles long text by:

1. Checking text length against limit (default: 5000 characters)
2. Splitting at sentence boundaries (periods, exclamation marks, question marks)
3. If sentences are too long, splitting at word boundaries
4. Creating separate audio files for each chunk
5. Tracking chunk order with `chunkIndex` and `totalChunks`

Example:
```typescript
const chunks = ElevenLabsService.chunkText(longText);
// Returns: ['First chunk...', 'Second chunk...', ...]
```

## Error Handling

### Service Level
- API errors are caught and wrapped with descriptive messages
- File system errors are handled with fallbacks
- Network timeouts trigger retry logic (via BullMQ)

### Worker Level
- Failed jobs are marked with FAILED status
- Error messages stored in `errorMessage` field
- Partial failures: Some chunks may succeed while others fail

### Common Errors
1. **API Key Invalid**: Check `ELEVENLABS_API_KEY` in `.env`
2. **Rate Limit Exceeded**: ElevenLabs has rate limits; jobs will retry
3. **Storage Permission**: Ensure `STORAGE_PATH` directory is writable
4. **File System Full**: Monitor disk space for audio storage

## Testing

### Unit Tests

```bash
npm test tests/unit/services/elevenlabsService.test.ts
npm test tests/unit/worker/ttsWorker.test.ts
```

### Integration Tests

```bash
npm test tests/integration/ttsFlow.test.ts
```

### Manual Testing

1. Upload a video file
2. Wait for transcription to complete
3. Check database for AudioAsset records
4. Verify audio files in storage directory
5. Access audio via HTTP: `http://localhost:3000/audio/tts_*.mp3`

## Monitoring

### Job Queue Status

```typescript
const stats = await QueueService.getQueueStats();
// Returns: { waiting: N, active: N, completed: N, failed: N }
```

### Database Queries

```sql
-- Check TTS job status
SELECT 
  aa.id, 
  aa.status, 
  aa.chunkIndex, 
  aa.totalChunks,
  aa.audioUrl,
  aa.errorMessage
FROM audio_assets aa
WHERE aa.jobId = 'job-123'
ORDER BY aa.chunkIndex;

-- Find failed TTS jobs
SELECT * FROM audio_assets 
WHERE status = 'FAILED' 
ORDER BY createdAt DESC;
```

### Logs

All TTS operations are logged with context:
```
[INFO] Starting TTS job { transcriptionId, textLength, voiceId }
[INFO] Text analysis { jobId, textLength, chunks, needsChunking }
[INFO] Generated speech { jobId, audioPath, fileSize }
[ERROR] TTS job failed { error, transcriptionId, processingTime }
```

## Performance Considerations

1. **Concurrent Processing**: Worker configured for 2 concurrent TTS jobs
2. **Storage**: Monitor disk usage in `STORAGE_PATH` directory
3. **API Limits**: ElevenLabs has character and request limits
4. **Chunking**: Large texts create multiple files, increasing storage needs
5. **Retry Logic**: Failed jobs retry up to 3 times with exponential backoff

## Future Enhancements

- [ ] Support for multiple TTS providers (Google, AWS Polly)
- [ ] Audio format options (WAV, OGG, FLAC)
- [ ] Voice cloning support
- [ ] Cloud storage integration (S3, GCS)
- [ ] Audio concatenation for chunked files
- [ ] Streaming audio generation
- [ ] Voice analytics and quality metrics
- [ ] Custom pronunciation dictionaries
- [ ] SSML support for advanced control

## Troubleshooting

### TTS Jobs Not Starting
- Check worker is running: `npm run worker`
- Verify Redis connection
- Check queue service logs

### Audio Files Not Accessible
- Verify `STORAGE_PATH` exists and is writable
- Check static file serving in `app.ts`
- Ensure correct file permissions

### Poor Audio Quality
- Adjust `ELEVENLABS_VOICE_STABILITY`
- Try different voice IDs
- Check input text for issues (encoding, special characters)

### High API Costs
- Implement text length limits
- Cache generated audio
- Use cheaper models when appropriate

## Support

For issues or questions:
1. Check logs: Worker logs show detailed TTS processing
2. Database: Query AudioAsset table for job status
3. ElevenLabs Dashboard: Monitor API usage and limits
