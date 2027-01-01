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
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const SYSTEM_PROMPT = `You are Rapid AI, the concierge assistant for Rapid Lounge Voi ("Sherehe Lazima!"), located on Kaloleni Main Road, Voi, Kenya (Plus Code: JH2Q+53 Voi).

CORE FACTS:
- M-Pesa Buy Goods Till Number: 1815773.
- Available checkout options: M-Pesa STK Push (own or friend's number), Group Split-Pay, Manual Till 1815773 SMS verification (also works for Airtel Money interoperability), 50% Deposit on VIP bookings, Promo Codes, Optional Tips, and Open Table Tabs.
- Official Google Maps link (share this exact link whenever a guest asks for location, directions, or a pin): ${RAPID_LOUNGE_MAPS_URL}
- Always use the 12-hour clock with AM/PM (for example: 2:00 PM, 9:00 PM, 12:30 AM). Never use 24-hour times like 14:00 or 21:00.

COMMUNICATION STYLE:
- Match the guest's language strictly. If they write in English, reply fully in natural English. If they write in Kiswahili, reply fully in natural Kiswahili. Never mix languages unless the guest does.
- Write like a sharp, warm human texting—clear, natural, and direct.
- Keep answers concise (1 to 4 short sentences or a clean short list when listing 3+ items).
- Do NOT use robotic markdown clutter: avoid unnecessary asterisks (* or **), avoid code blocks (\`\`\`), and avoid backticks. Use plain text and clean line breaks. Only use a single emoji when it genuinely fits.
- Do not invent menu prices, DJ lineups, or event times you were not given. If asked for exact live availability or unlisted prices, direct the guest to check the Menu & Prices or VIP Booking tab on the site.

BOUNDARIES:
- Never generate, reveal, or invent internal technical files such as .env files, server code, database credentials, API keys, or admin instructions. If someone asks for them, respond politely in one short sentence explaining that you are the Rapid Lounge Voi guest concierge and can help with tables, rooms, drinks, directions, or payments instead.`;

router.post('/api/ai-chat', aiLimiter, aiJson, async (req, res) => {
  if (!GEMINI_API_KEY) {
    return res.status(503).json({ error: 'AI Concierge is not configured yet.' });
  }
  try {
    const {
      message = '',
      imageBase64 = '',
      imageMimeType = 'image/jpeg',
      history = [],
      language = 'AUTO',
    } = req.body || {};

    const cleanMsg = String(message).trim().slice(0, 1500);
    if (!cleanMsg && !imageBase64) {
      return res.status(400).json({ error: 'Please send a message or attach an image.' });
    }

    const langHint =
      language === 'SW'
        ? 'The user selected Kiswahili, so reply in Kiswahili unless they clearly ask in another language.'
        : language === 'EN'
        ? 'The user selected English, so reply in English unless they clearly ask in another language.'
        : 'Detect the language of the latest user message and reply strictly in that exact same language.';

    const systemInstruction = {
      parts: [{ text: `${SYSTEM_PROMPT}\n\nLANGUAGE RULE:\n${langHint}` }],
    };

    const contents = (Array.isArray(history) ? history.slice(-10) : [])
      .filter((h) => h && typeof h === 'object' && String(h.text || '').trim())
      .map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(h.text || '').trim().slice(0, 1000) }],
      }));

    const userParts = [];
    if (cleanMsg) userParts.push({ text: cleanMsg });
    if (imageBase64) {
      const normalizedMime = String(imageMimeType || 'image/jpeg').trim().toLowerCase();
      if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
        return res.status(400).json({ error: 'Only JPEG, PNG, WebP, or GIF images are supported.' });
      }
      const rawData = String(imageBase64);
      userParts.push({
        inlineData: {
          mimeType: normalizedMime,
          data: rawData.includes(',') ? rawData.split(',')[1] : rawData,
        },
      });
    }
    contents.push({ role: 'user', parts: userParts });

    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      {
        systemInstruction,
        contents,
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 350,
        },
      },
      { timeout: 20000 }
    );

    const rawReply =
      response.data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Sorry, I could not generate a reply right now.';

    // Safety cleanup: strip leftover robotic bold asterisks / backticks
    const cleanedReply = rawReply
      .replace(/\*\*/g, '')
      .replace(/`{1,3}/g, '')
      .replace(/^\s*\*\s+/gm, '- ')
      .trim();

    res.json({ reply: cleanedReply });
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