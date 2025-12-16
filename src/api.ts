import axios from 'axios';
import { VideoData } from './types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const client = axios.create({
  baseURL: API_BASE_URL,
});

// Mock implementation for demo purposes since we don't have a real backend
const mockUpload = async (file: File): Promise<VideoData> => {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        id: Math.random().toString(36).substring(7),
        filename: file.name,
        status: 'processing',
        progress: 0
      });
    }, 1000);
  });
};

const mockGetStatus = async (id: string): Promise<VideoData> => {
  // Simulate processing progress
  const storedProgress = parseInt(sessionStorage.getItem(`progress_${id}`) || '0');
  const newProgress = Math.min(storedProgress + 20, 100);
  sessionStorage.setItem(`progress_${id}`, newProgress.toString());

  return new Promise((resolve) => {
    setTimeout(() => {
      if (newProgress < 100) {
        resolve({
          id,
          filename: 'video.mp4',
          status: 'processing',
          progress: newProgress
        });
      } else {
         resolve({
          id,
          filename: 'video.mp4',
          status: 'ready',
          progress: 100,
          captions: "This is a generated caption for the video.",
          voiceoverUrl: "https://example.com/voiceover.mp3",
          url: "https://example.com/processed-video.mp4"
        });
      }
    }, 500);
  });
};

export const uploadVideo = async (file: File): Promise<VideoData> => {
  if (import.meta.env.VITE_USE_MOCK === 'true' || true) { // Force mock for now
    return mockUpload(file);
  }
  const formData = new FormData();
  formData.append('file', file);
  const response = await client.post('/videos', formData);
  return response.data;
};

export const getVideoStatus = async (id: string): Promise<VideoData> => {
  if (import.meta.env.VITE_USE_MOCK === 'true' || true) { // Force mock for now
    return mockGetStatus(id);
  }
  const response = await client.get(`/videos/${id}`);
  return response.data;
};
