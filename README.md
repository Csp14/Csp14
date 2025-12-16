# Transcription Pipeline

A comprehensive video upload to transcription pipeline that integrates with Mux for video storage, and both Deepgram and AssemblyAI for speech-to-text transcription.

## Features

- **Video Upload**: Accept video files via REST API
- **Mux Integration**: Upload videos to Mux for streaming and storage
- **Dual Transcription**: Support for both Deepgram and AssemblyAI providers
- **Job Queue**: BullMQ-based background job processing
- **Database Storage**: PostgreSQL with Prisma ORM
- **Webhook Support**: Handle callbacks from transcription providers
- **Structured Logging**: Comprehensive logging with Pino
- **Error Handling**: Retry logic and graceful error handling
- **API Documentation**: RESTful API with status endpoints
- **Testing**: Unit and integration tests

## Architecture

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│   Client    │───▶│    API      │───▶│   Worker    │
└─────────────┘    └─────────────┘    └─────────────┘
                         │                     │
                         ▼                     ▼
                   ┌─────────────┐    ┌─────────────┐
                   │ PostgreSQL  │    │    Redis    │
                   └─────────────┘    └─────────────┘
                                │
                                ▼
                   ┌─────────────────────────┐
                   │  External Services      │
                   │  • Mux (Video Storage)  │
                   │  • Deepgram (STT)       │
                   │  • AssemblyAI (STT)     │
                   └─────────────────────────┘
```

## Prerequisites

- Node.js 18+
- PostgreSQL 12+
- Redis 6+
- Mux account and API credentials
- Deepgram account and API key
- AssemblyAI account and API key

## Installation

1. **Clone and install dependencies**:
   ```bash
   git clone <repository-url>
   cd transcription-pipeline
   npm install
   ```

2. **Set up environment variables**:
   ```bash
   cp .env.example .env
   # Edit .env with your actual credentials
   ```

3. **Set up database**:
   ```bash
   npm run db:generate
   npm run db:migrate
   ```

4. **Start services**:
   ```bash
   # Terminal 1: Start the API server
   npm run dev

   # Terminal 2: Start the worker
   npm run worker
   ```

## API Endpoints

### Upload Video
```http
POST /api/upload
Content-Type: multipart/form-data

file: <video file>
```

Response:
```json
{
  "success": true,
  "data": {
    "jobId": "uuid",
    "filename": "video.mp4",
    "status": "PENDING",
    "fileSize": 1024000,
    "createdAt": "2023-12-16T02:00:00Z"
  },
  "message": "File uploaded successfully and queued for transcription"
}
```

### Get Job Status
```http
GET /api/jobs/{jobId}
```

Response:
```json
{
  "success": true,
  "data": {
    "jobId": "uuid",
    "filename": "video.mp4",
    "status": "COMPLETED",
    "muxAssetId": "asset-id",
    "muxPlaybackId": "playback-id",
    "mediaAsset": { ... },
    "transcriptions": [
      {
        "id": "transcription-id",
        "provider": "DEEPGRAM",
        "status": "completed",
        "captionText": "Transcribed text...",
        "confidence": 0.95,
        "captionSegments": [ ... ]
      }
    ]
  }
}
```

### List Jobs
```http
GET /api/jobs?status=COMPLETED&limit=20&offset=0
```

## Job Flow

1. **Upload**: Client uploads video file
2. **Queue**: Job is created and added to Redis queue
3. **Processing**: Worker picks up job and:
   - Updates status to UPLOADING
   - Uploads video to Mux
   - Gets Mux asset ID and playback ID
   - Creates transcription records for both providers
   - Submits to Deepgram and AssemblyAI
4. **Webhooks**: Providers send webhooks when transcription is complete
5. **Completion**: Worker processes webhooks and updates database
6. **Status**: Job marked as COMPLETED with caption data

## Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `REDIS_URL` | Redis connection string | Yes |
| `MUX_TOKEN_ID` | Mux API token ID | Yes |
| `MUX_TOKEN_SECRET` | Mux API token secret | Yes |
| `DEEPGRAM_API_KEY` | Deepgram API key | Yes |
| `ASSEMBLYAI_API_KEY` | AssemblyAI API key | Yes |
| `PORT` | Server port (default: 3000) | No |
| `WEBHOOK_BASE_URL` | Base URL for webhooks | No |

### Database Schema

The application uses Prisma with the following main models:

- **Job**: Main job entity with status tracking
- **MediaAsset**: Mux asset information
- **Transcription**: Transcription records for each provider
- **CaptionSegment**: Word-level timing and text segments
- **ProcessingLog**: Structured logging for debugging

## Testing

Run all tests:
```bash
npm test
```

Run specific test types:
```bash
npm run test:unit    # Unit tests only
npm run test:int     # Integration tests only
```

Run tests in watch mode:
```bash
npm run test:watch
```

## Monitoring

### Health Check
```http
GET /health
```

### Queue Statistics
The worker exposes queue statistics through the job monitoring API.

### Logging
Logs are structured JSON with the following levels:
- `info`: General application flow
- `debug`: Detailed debugging information
- `warn`: Warning conditions
- `error`: Error conditions

## Production Deployment

1. **Environment**: Set `NODE_ENV=production`
2. **Database**: Run migrations with `npm run db:migrate`
3. **Workers**: Run multiple worker instances for scalability
4. **Monitoring**: Set up logging aggregation and monitoring
5. **Webhooks**: Configure public webhook URLs
6. **Security**: Review CORS, rate limiting, and API authentication

## Error Handling

The system includes comprehensive error handling:

- **Retry Logic**: Failed jobs are retried with exponential backoff
- **Dead Letter Queue**: Permanently failed jobs are logged
- **Graceful Shutdown**: Clean shutdown of all services
- **Structured Logging**: All errors are logged with context

## API Response Format

All API responses follow a consistent format:

```json
{
  "success": true|false,
  "data": { ... },        // Response data
  "error": "Error message", // Error details (on failure)
  "message": "Status message" // Additional context
}
```

## Rate Limiting

The API implements rate limiting:
- Development: 1000 requests per 15 minutes per IP
- Production: 100 requests per 15 minutes per IP

## File Upload Limits

- Maximum file size: 100MB
- Supported formats: MP4, AVI, MOV, WMV, FLV, WebM, MP3, WAV, M4A, AAC

## Troubleshooting

### Common Issues

1. **Database Connection**: Ensure PostgreSQL is running and connection string is correct
2. **Redis Connection**: Verify Redis is running and accessible
3. **API Keys**: Confirm all external service API keys are valid
4. **Webhook Configuration**: Ensure webhook URLs are publicly accessible in production
5. **Worker Not Processing**: Check Redis connection and worker logs

### Debug Mode

Set `LOG_LEVEL=debug` in your environment for detailed logging.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Write tests for new functionality
4. Ensure all tests pass
5. Submit a pull request

## License

This project is licensed under the MIT License.