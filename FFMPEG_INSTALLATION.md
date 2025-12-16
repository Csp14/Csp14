# FFmpeg Installation Guide

This guide covers installing FFmpeg locally for the Video Composer Worker development and testing.

## System Requirements

- FFmpeg 4.0+ (for H.264 encoding and advanced filtering)
- Node.js 18+
- Redis (for queue management)
- PostgreSQL (for job database)
- AWS S3 (for video storage)

## Installation Methods

### macOS

#### Using Homebrew (Recommended)
```bash
brew install ffmpeg
```

Verify installation:
```bash
ffmpeg -version
```

#### Using MacPorts
```bash
sudo port install ffmpeg
```

### Ubuntu/Debian

#### Using APT
```bash
sudo apt update
sudo apt install ffmpeg
```

Verify installation:
```bash
ffmpeg -version
```

For more recent versions, you can use the PPA:
```bash
sudo add-apt-repository ppa:savoury1/ffmpeg4
sudo apt update
sudo apt install ffmpeg
```

### Windows

#### Using Chocolatey
```powershell
choco install ffmpeg
```

#### Using Scoop
```powershell
scoop install ffmpeg
```

#### Manual Installation
1. Download FFmpeg from https://ffmpeg.org/download.html#build-windows
2. Extract to `C:\ffmpeg`
3. Add to PATH:
   ```powershell
   setx PATH "%PATH%;C:\ffmpeg\bin"
   ```

### CentOS/RHEL/Fedora

#### Using DNF (Fedora)
```bash
sudo dnf install ffmpeg
```

#### Using YUM (CentOS/RHEL)
```bash
sudo yum install epel-release
sudo yum install ffmpeg
```

## Verifying Installation

Run this command to verify FFmpeg is properly installed:

```bash
ffmpeg -version
```

You should see output similar to:
```
ffmpeg version 4.4.0 Copyright (c) 2000-2021 the FFmpeg developers
```

## Additional Configuration

### Font Support for Captions

For proper caption rendering, ensure you have appropriate fonts installed:

#### macOS
Fonts are typically already available in `/System/Library/Fonts/` or `/Library/Fonts/`

#### Ubuntu/Debian
```bash
sudo apt install fonts-dejavu fonts-liberation fonts-freefont-ttf
```

#### Font Paths
Update the font path in `src/services/video-composer.ts` based on your system:

```typescript
private getFontPath(fontFamily: string): string {
  const fontPaths: { [key: string]: string } = {
    'Arial': '/System/Library/Fonts/Arial.ttf', // macOS
    'Arial': '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', // Linux
    'Helvetica': '/System/Library/Fonts/Helvetica.ttc', // macOS
  };

  return fontPaths[fontFamily] || '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
}
```

## Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Variables

Create a `.env` file:

```env
# Database
DATABASE_URL=postgresql://username:password@localhost:5432/video_composer

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# AWS S3
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=us-east-1
S3_BUCKET_NAME=your-video-bucket

# Application
API_PORT=3000
RUN_WORKER=true
RUN_API=true
WEB_APP_URL=http://localhost:3000
```

### 3. Database Setup

```bash
# Generate Prisma client
npx prisma generate

# Run migrations
npx prisma db push

# Or using docker-compose (if available)
docker-compose up -d postgres redis
```

### 4. Start Services

#### Development Mode
```bash
npm run dev
```

#### Production Mode
```bash
npm run build
npm start
```

### 5. Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm test -- --coverage
```

## Testing FFmpeg Integration

Create a test video to verify FFmpeg functionality:

```bash
# Generate test video (if ffmpeg is available)
ffmpeg -f lavfi -i testsrc=duration=10:size=1280x720:rate=30 -f lavfi -i sine=frequency=1000:duration=10 -c:v libx264 -c:a aac test-video.mp4
```

Then test the video composer:
```bash
node -e "
const { VideoComposer } = require('./dist/services/video-composer');
const composer = new VideoComposer();
composer.initialize().then(() => {
  console.log('FFmpeg integration working!');
}).catch(console.error);
"
```

## Troubleshooting

### Common Issues

1. **FFmpeg not found**
   - Ensure FFmpeg is in your PATH
   - Check with `which ffmpeg` (Unix) or `where ffmpeg` (Windows)

2. **Font file not found**
   - Verify font installation
   - Update font paths in video-composer.ts

3. **Permission errors**
   - Ensure the application has write permissions for temp directories
   - Check S3 bucket permissions

4. **Memory issues during processing**
   - Increase Node.js memory limit: `node --max-old-space-size=4096 dist/index.js`
   - Monitor disk space for temporary files

### Performance Optimization

1. **Hardware Acceleration**
   - Enable NVENC for NVIDIA GPUs: `-c:v h264_nvenc`
   - Enable QuickSync for Intel: `-c:v h264_qsv`

2. **Preset Optimization**
   - Use faster presets for development: `-preset ultrafast`
   - Use slower presets for production: `-preset slow`

### Log Analysis

Enable detailed FFmpeg logging:

```typescript
// In video-composer.ts, modify the command:
command = command
  .on('start', (commandLine) => {
    console.log('FFmpeg command:', commandLine);
  })
  .on('stderr', (stderrLine) => {
    console.log('FFmpeg stderr:', stderrLine);
  });
```

## Production Deployment

### Docker Deployment

Create `Dockerfile`:

```dockerfile
FROM node:18-alpine

# Install FFmpeg
RUN apk add --no-cache ffmpeg

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

COPY dist ./dist
COPY prisma ./prisma

EXPOSE 3000

CMD ["npm", "start"]
```

### Systemd Service

Create `/etc/systemd/system/video-composer.service`:

```ini
[Unit]
Description=Video Composer Worker
After=network.target

[Service]
Type=simple
User=video-composer
WorkingDirectory=/opt/video-composer
ExecStart=/usr/bin/node dist/index.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl enable video-composer
sudo systemctl start video-composer
```

## Monitoring

### Health Checks

```bash
# Check service health
curl http://localhost:3000/health

# Check queue status
curl http://localhost:3000/api/v1/composition-jobs?status=processing
```

### Log Monitoring

```bash
# Follow logs
journalctl -u video-composer -f

# Check for errors
journalctl -u video-composer -p err
```

## Support

For issues related to:
- FFmpeg: Check https://ffmpeg.org/support.html
- This project: Create an issue with logs and system information
- Database: Check PostgreSQL logs
- Queue: Check Redis logs
