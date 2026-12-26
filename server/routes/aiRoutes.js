import express from 'express';
import axios from 'axios';
import {
  GEMINI_API_KEY,
  GEMINI_MODEL,
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  sbHeaders,
} from '../config.js';
import { aiLimiter, pushAuditLog } from '../store.js';
import { requireAdminSession } from '../middleware.js';

const router = express.Router();
const aiJson = express.json({ limit: '5mb' });
const feedbackJson = express.json({ limit: '16kb' });

const RAPID_LOUNGE_MAPS_URL = 'https://maps.app.goo.gl/dz4Vodu6qLTf9ga26';

router.post('/api/ai-chat', aiLimiter, aiJson, async (req, res) => {
  if (!GEMINI_API_KEY) return res.status(503).json({ error: 'AI Concierge is not configured yet.' });
  try {
    const { message = '', imageBase64 = '', imageMimeType = 'image/jpeg', history = [], language = 'EN' } = req.body || {};
    const cleanMsg = String(message).trim().slice(0, 1500);
    if (!cleanMsg && !imageBase64) {
      return res.status(400).json({ error: 'Please send a message or attach an image.' });
    }
    const langInstruction = language === 'SW' ? 'Kiswahili' : language === 'EN' ? 'English' : String(language).slice(0, 20);
    const systemInstruction = {
      parts: [
        {
          text: `You are Rapid AI, the friendly concierge for Rapid Lounge Voi ("Sherehe Lazima!"), Kaloleni Main Road, Voi, Kenya (Plus Code: JH2Q+53 Voi). M-Pesa Till Number: 1815773. Google Maps pin link (always share this exact link when a guest asks for location, directions, or how to find Rapid Lounge): ${RAPID_LOUNGE_MAPS_URL}. Always format all times using the 12-hour clock system with AM/PM (for example: 2:00 PM, 9:00 PM, 12:30 AM) and never use 24-hour format (like 14:00 or 21:00). Reply concisely in ${langInstruction}, adapting if the guest uses another language.`,
        },
      ],
    };
    const contents = (Array.isArray(history) ? history.slice(-10) : []).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '').slice(0, 1000) }],
    }));
    const userParts = [];
    if (cleanMsg) userParts.push({ text: cleanMsg });
    if (imageBase64) {
      userParts.push({
        inlineData: {
          mimeType: imageMimeType || 'image/jpeg',
          data: imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64,
        },
      });
    }
    contents.push({ role: 'user', parts: userParts });
    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      { systemInstruction, contents },
      { timeout: 20000 }
    );
    res.json({
      reply: response.data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Sorry, I could not generate a reply right now.',
    });
  } catch (error) {
    console.error('AI Chat Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'AI Concierge is temporarily unavailable.' });
  }
});

router.post('/api/ai-feedback', aiLimiter, feedbackJson, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Feedback service is unavailable.' });
  }

  const rating = Math.floor(Number(req.body?.rating));
  const comment = String(req.body?.comment || '').trim().slice(0, 300);
  const source = String(req.body?.source || 'rapid_ai_drawer').trim().slice(0, 50);

  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5.' });
  }

  try {
    await axios.post(
      `${SUPABASE_URL}/rest/v1/ai_feedback`,
      {
        rating,
        comment: comment || null,
        source,
      },
      { headers: sbHeaders(), timeout: 8000 }
    );
    pushAuditLog({
      event: 'AI_FEEDBACK_SAVED',
      rating,
      source,
      timestamp: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('AI Feedback Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not save feedback right now.' });
  }
});

router.get('/api/admin/ai-feedback', requireAdminSession, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Database credentials missing on server.' });
  }

  try {
    const { data } = await axios.get(
      `${SUPABASE_URL}/rest/v1/ai_feedback?select=id,rating,comment,source,created_at&order=created_at.desc&limit=100`,
      { headers: sbHeaders(), timeout: 8000 }
    );
    res.json({ data: Array.isArray(data) ? data : [] });
  } catch (error) {
    console.error('Admin AI Feedback Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Could not load AI feedback.' });
  }
});

export default router;