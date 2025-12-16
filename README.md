# Video Composer Worker

An FFmpeg-based worker that processes videos to create Shorts-optimized 9:16 content with captions and voiceover integration.

## Features

- **FFmpeg Video Processing**: Converts videos to 9:16 aspect ratio for Shorts
- **Caption Integration**: Burns styled captions with customizable positioning and fonts
- **Audio Mixing**: Combines voiceover with original audio tracks
- **Queue-Based Processing**: Uses BullMQ and Redis for job management
- **Cloud Storage**: Uploads processed videos to S3 with signed URLs
- **REST API**: Complete API for job creation and management
- **TypeScript**: Full type safety with comprehensive interfaces
- **Testing**: Jest-based test suite with mocks

## Quick Start

### Prerequisites

- Node.js 18+
- FFmpeg 4.0+
- PostgreSQL
- Redis
- AWS S3 bucket

### Installation

1. **Clone and install dependencies**
   ```bash
   git clone <repository>
   cd video-composer-worker
   npm install
   ```

2. **Install FFmpeg**
   See [FFMPEG_INSTALLATION.md](FFMPEG_INSTALLATION.md) for detailed instructions.

3. **Environment setup**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Database setup**
   ```bash
   npx prisma generate
   npx prisma db push
   ```

5. **Start services**
   ```bash
   npm run dev
   ```

## API Usage

### Create a Video Composition Job

```bash
curl -X POST http://localhost:3000/api/v1/composition-jobs \
  -H "Content-Type: application/json" \
  -d '{
    "originalVideoUrl": "https://example.com/input.mp4",
    "captionData": [
      {
        "startTime": 0,
        "endTime": 5,
        "text": "Welcome to this video!",
        "position": {
          "x": 0.5,
          "y": 0.8,
          "fontSize": 48,
          "color": "white"
        }
      }
    ],
    "voiceoverUrl": "https://example.com/voiceover.mp3",
    "originalAudioUrl": "https://example.com/original-audio.mp3"
  }'
```

### Check Job Status

```bash
curl http://localhost:3000/api/v1/composition-jobs/{job-id}
```

### Get Download URL

```bash
curl http://localhost:3000/api/v1/composition-jobs/{job-id}/download
```

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   API Server    │    │   Queue Worker   │    │   FFmpeg Proc   │
│                 │    │                  │    │                 │
│ • Job Creation  │───▶│ • Job Processing │───▶│ • Video Transform│
│ • Status Check  │    │ • Asset Download │    │ • Caption Burn  │
│ • URL Generation│    │ • File Upload    │    │ • Audio Mixing  │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   PostgreSQL    │    │      Redis       │    │      S3         │
│                 │    │                  │    │                 │
│ • Job Storage   │    │ • Job Queue      │    │ • Asset Storage │
│ • Status Tracking│    │ • Processing Queue│   │ • Signed URLs   │
└─────────────────┘    └──────────────────┘    └─────────────────┘
```

### Components

- **AssetDownloader**: Downloads source videos, audio, and assets
- **VideoComposer**: FFmpeg-based video processing and composition
- **S3Uploader**: Handles cloud storage and signed URL generation
- **VideoComposerWorker**: BullMQ worker for job processing
- **ApiServer**: REST API for external integration

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | Required |
| `REDIS_HOST` | Redis server host | localhost |
| `REDIS_PORT` | Redis server port | 6379 |
| `AWS_ACCESS_KEY_ID` | AWS access key | Required |
| `AWS_SECRET_ACCESS_KEY` | AWS secret key | Required |
| `AWS_REGION` | AWS region | us-east-1 |
| `S3_BUCKET_NAME` | S3 bucket for outputs | Required |
| `API_PORT` | API server port | 3000 |
| `RUN_WORKER` | Enable worker process | true |
| `RUN_API` | Enable API server | true |

### Video Processing Options

The system supports customizable processing options:

- **Output Resolution**: 1080x1920 (9:16 aspect ratio)
- **Caption Styling**: Font, size, color, positioning
- **Audio Mixing**: Voiceover vs original audio balance
- **Encoding Settings**: H.264, bitrate, CRF, presets

## Development

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm test -- --coverage

# Watch mode
npm run test:watch
```

### Building

```bash
npm run build
```

### Linting

```bash
npm run lint
npm run format
```

## Deployment

### Docker

```bash
# Build image
docker build -t video-composer-worker .

# Run with docker-compose
docker-compose up -d
```

### Production Considerations

1. **Resource Limits**: Configure memory and CPU limits
2. **Monitoring**: Set up health checks and logging
3. **Scaling**: Multiple worker instances for higher throughput
4. **Security**: Use IAM roles for AWS access
5. **Backup**: Regular database backups

## API Documentation

Complete API documentation is available at `/api-docs` when the server is running.

### Key Endpoints

- `POST /api/v1/composition-jobs` - Create new job
- `GET /api/v1/composition-jobs/{id}` - Get job status
- `GET /api/v1/composition-jobs/{id}/download` - Get download URL
- `GET /api/v1/composition-jobs` - List jobs
- `DELETE /api/v1/composition-jobs/{id}` - Delete job

## Troubleshooting

### Common Issues

1. **FFmpeg not found**
   - Ensure FFmpeg is installed and in PATH
   - Check with `ffmpeg -version`

2. **Memory issues during processing**
   - Increase Node.js memory limit
   - Monitor disk space for temp files

3. **Font rendering issues**
   - Verify font files are accessible
   - Update font paths in configuration

4. **Download timeouts**
   - Check source URL accessibility
   - Increase timeout values

### Logs

The application uses structured logging with Pino. Check logs for:

- Processing progress: `info` level
- Errors: `error` level  
- Performance: Check FFmpeg command output

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make changes with tests
4. Submit a pull request

## License

MIT License - see LICENSE file for details
