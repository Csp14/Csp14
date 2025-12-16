import { Router } from 'express';
import { 
  handleMuxWebhook, 
  handleDeepgramWebhook, 
  handleAssemblyAIWebhook 
} from '../controllers/webhookController';

const router = Router();

// Webhook endpoints
router.post('/mux', handleMuxWebhook);
router.post('/deepgram', handleDeepgramWebhook);
router.post('/assemblyai', handleAssemblyAIWebhook);

export default router;
