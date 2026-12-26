import { useState, useEffect, useRef } from 'react';
import { AI_STORAGE_KEY, type AiMessage, type AiThread } from './types';

export type AiLanguage = 'AUTO' | 'EN' | 'SW' | 'SHENG' | 'FR' | 'DE' | 'ES' | 'AR' | 'ZH';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const IS_LOCALHOST =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const makeWelcomeMessage = (): AiMessage => ({
  id: `msg-${Date.now()}`,
  role: 'assistant',
  text: 'Karibu to Rapid Lounge Voi! I am Rapid AI. Write or speak in ANY language (English, Kiswahili, Sheng, Français, Deutsch, etc.)—ask about prices, VIP booths, rooms, Till 1815773, or upload a photo.',
  createdAt: new Date().toISOString(),
});

const createNewThread = (): AiThread => ({
  id: `thread-${Date.now()}`,
  title: 'New Chat',
  updatedAt: new Date().toISOString(),
  messages: [makeWelcomeMessage()],
});

export const useRapidAi = () => {
  const [threads, setThreads] = useState<AiThread[]>(() => {
    try {
      const saved = localStorage.getItem(AI_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as AiThread[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [createNewThread()];
  });

  const [activeThreadId, setActiveThreadId] = useState<string>(() => threads[0].id);
  const [chatLang, setChatLang] = useState<AiLanguage>('AUTO');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const recognitionRef = useRef<any>(null);

  const showNotice = (type: 'info' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  useEffect(() => {
    try {
      localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(threads));
    } catch {
      // Ignore quota errors
    }
  }, [threads]);

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0];

  const updateActiveMessages = (
    updater: (prev: AiMessage[]) => AiMessage[],
    newTitle?: string
  ) => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              title: newTitle || t.title,
              updatedAt: new Date().toISOString(),
              messages: updater(t.messages),
            }
          : t
      )
    );
  };

  const requestAiReply = async (
    historyMsgs: AiMessage[],
    text: string,
    imageBase64?: string,
    imageMimeType?: string
  ) => {
    setLoading(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 65000);

    try {
      const langParam =
        chatLang === 'AUTO'
          ? 'the exact same language the guest wrote in'
          : chatLang === 'SHENG'
          ? 'Sheng (Kenyan slang mixed with Kiswahili/English)'
          : chatLang;

      const res = await fetch(`${API_BASE_URL}/api/ai-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          imageBase64: imageBase64 || '',
          imageMimeType: imageMimeType || 'image/jpeg',
          language: langParam,
          history: historyMsgs.slice(-10).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const raw = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(raw);
      } catch {
        data = {};
      }

      const replyText =
        res.ok && data.reply
          ? data.reply
          : data.error || 'Rapid AI is briefly offline. Tap WhatsApp Help for instant staff assistance.';

      updateActiveMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now() + 1}`,
          role: 'assistant',
          text: replyText,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      const fallback = isTimeout
        ? 'Rapid AI is waking up (this can take up to 50s on idle). Please send your message again, or tap WhatsApp Help.'
        : IS_LOCALHOST
        ? 'Could not reach the Rapid AI server right now. Run `node server.js` in a second terminal, or tap WhatsApp Help.'
        : 'Rapid AI is temporarily unreachable. Please retry in a few seconds or tap WhatsApp Help for instant assistance.';

      updateActiveMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now() + 1}`,
          role: 'assistant',
          text: fallback,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const sendMessage = async (
    rawText: string,
    imageData?: { base64: string; mimeType: string } | null
  ) => {
    const text = rawText.trim();
    if (!text && !imageData) return;

    if (editingMsgId) {
      const idx = activeThread.messages.findIndex((m) => m.id === editingMsgId);
      const kept = idx >= 0 ? activeThread.messages.slice(0, idx) : activeThread.messages;
      const updatedUserMsg: AiMessage = {
        id: editingMsgId,
        role: 'user',
        text,
        imagePreview: imageData?.base64 || activeThread.messages[idx]?.imagePreview,
        createdAt: new Date().toISOString(),
      };
      setEditingMsgId(null);
      updateActiveMessages(() => [...kept, updatedUserMsg]);
      await requestAiReply(kept, text, imageData?.base64, imageData?.mimeType);
      return;
    }

    const userMsg: AiMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      text: text || 'Please check this image.',
      imagePreview: imageData?.base64,
      createdAt: new Date().toISOString(),
    };
    const nextTitle =
      activeThread.title === 'New Chat' && text ? text.slice(0, 28) : undefined;
    const historySnapshot = activeThread.messages;
    updateActiveMessages((prev) => [...prev, userMsg], nextTitle);
    await requestAiReply(historySnapshot, userMsg.text, imageData?.base64, imageData?.mimeType);
  };

  const startNewChat = () => {
    const created = createNewThread();
    setThreads((prev) => [created, ...prev]);
    setActiveThreadId(created.id);
    setEditingMsgId(null);
  };

  const deleteThread = (id: string) => {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewThread();
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (id === activeThreadId) setActiveThreadId(remaining[0].id);
      return remaining;
    });
  };

  const clearAllThreads = () => {
    const fresh = createNewThread();
    setThreads([fresh]);
    setActiveThreadId(fresh.id);
    setEditingMsgId(null);
  };

  const toggleVoiceInput = (onResult: (transcript: string) => void) => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showNotice('error', 'Voice input is not supported in this browser. Try Chrome, Edge, or Safari.');
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const speechLangMap: Record<AiLanguage, string> = {
      AUTO: navigator.language || 'en-KE',
      EN: 'en-KE',
      SW: 'sw-KE',
      SHENG: 'sw-KE',
      FR: 'fr-FR',
      DE: 'de-DE',
      ES: 'es-ES',
      AR: 'ar-SA',
      ZH: 'zh-CN',
    };
    const recognition = new SpeechRecognition();
    recognition.lang = speechLangMap[chatLang];
    recognition.interimResults = false;
    recognition.onresult = (e: any) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        onResult(transcript);
        showNotice('info', 'Voice captured!');
      }
    };
    recognition.onerror = (e: any) => {
      setListening(false);
      if (e.error === 'network') {
        showNotice(
          'error',
          'Browser blocked voice transcription (common in Brave). Use Chrome/Edge or enable On-Device Speech in Brave Settings.'
        );
      } else if (e.error === 'not-allowed') {
        showNotice('error', 'Microphone permission denied. Allow microphone access in browser settings.');
      } else {
        showNotice('error', `Could not hear voice (${e.error || 'try again'}).`);
      }
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      showNotice('error', 'Could not start microphone.');
    }
  };

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) {
      showNotice('error', 'Read-aloud is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const clean = text.replace(/[*_`#]/g, '');
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = chatLang === 'SW' || chatLang === 'SHENG' ? 'sw-KE' : 'en-KE';
    window.speechSynthesis.speak(utter);
  };

  return {
    threads,
    activeThread,
    activeThreadId,
    setActiveThreadId,
    chatLang,
    setChatLang,
    loading,
    listening,
    editingMsgId,
    setEditingMsgId,
    notice,
    showNotice,
    sendMessage,
    startNewChat,
    deleteThread,
    clearAllThreads,
    toggleVoiceInput,
    speakText,
  };
};