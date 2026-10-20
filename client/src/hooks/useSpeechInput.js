import { useCallback, useEffect, useRef, useState } from 'react';
import { mediaApi } from '../api/media.js';

const BrowserRecognition = typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition;

// Errors where the browser's own recognizer can't work here (for example a browser without
// access to its speech service): switch to recording and transcribing with Gemini instead.
const FALLBACK_ERRORS = new Set(['network', 'service-not-allowed', 'language-not-supported']);

/**
 * Speech to text.
 *
 * - Where the browser has speech recognition (Chrome, Edge, Safari) words appear live as you speak:
 *   `interim` holds the words still being recognised and onText(text) receives each finished phrase.
 * - Elsewhere, audio is recorded and, when you stop, sent to the server to be transcribed by Gemini.
 */
export function useSpeechInput({ onText, onError }) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [live, setLive] = useState(Boolean(BrowserRecognition)); // live words vs record-then-transcribe

  const wantRef = useRef(false); // the user wants to keep listening
  const recognitionRef = useRef(null);
  const recorderRef = useRef(null);
  const useRecorderRef = useRef(!BrowserRecognition);
  const callbacks = useRef({ onText, onError });
  useEffect(() => {
    callbacks.current = { onText, onError };
  });

  const finish = useCallback(() => {
    wantRef.current = false;
    setListening(false);
    setInterim('');
  }, []);

  const startRecorder = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      callbacks.current.onError?.("This browser can't record audio.");
      finish();
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      callbacks.current.onError?.('Microphone access was blocked. Allow it in the browser to use voice.');
      finish();
      return;
    }

    const chunks = [];
    const recorder = new MediaRecorder(stream);
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => event.data.size > 0 && chunks.push(event.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;
      setListening(false);
      const audio = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      if (audio.size === 0) return;
      setTranscribing(true);
      try {
        const text = await mediaApi.transcribe(audio);
        if (text.trim()) callbacks.current.onText?.(text.trim());
      } catch (err) {
        callbacks.current.onError?.(err.message);
      } finally {
        setTranscribing(false);
      }
    };
    recorder.start();
    setListening(true);
  }, [finish]);

  const startRecognition = useCallback(() => {
    const recognition = new BrowserRecognition();
    recognitionRef.current = recognition;
    recognition.lang = navigator.language || 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let pending = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) callbacks.current.onText?.(result[0].transcript.trim());
        else pending += result[0].transcript;
      }
      setInterim(pending);
    };

    recognition.onerror = (event) => {
      if (FALLBACK_ERRORS.has(event.error)) {
        useRecorderRef.current = true;
        setLive(false);
        recognitionRef.current = null;
        recognition.onend = null;
        startRecorder();
      } else if (event.error === 'not-allowed') {
        callbacks.current.onError?.('Microphone access was blocked. Allow it in the browser to use voice.');
        finish();
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        callbacks.current.onError?.(`Voice input stopped (${event.error}).`);
        finish();
      }
    };

    // Browsers end recognition after a pause; keep going until the user presses stop.
    recognition.onend = () => {
      if (wantRef.current && recognitionRef.current === recognition) {
        try {
          recognition.start();
          return;
        } catch {
          // fall through and stop
        }
      }
      recognitionRef.current = null;
      finish();
    };

    recognition.start();
    setListening(true);
  }, [finish, startRecorder]);

  const start = useCallback(() => {
    if (wantRef.current) return;
    wantRef.current = true;
    setInterim('');
    if (useRecorderRef.current) startRecorder();
    else startRecognition();
  }, [startRecognition, startRecorder]);

  const stop = useCallback(() => {
    wantRef.current = false;
    recognitionRef.current?.stop();
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  // Release the microphone if the component goes away mid-recording.
  useEffect(
    () => () => {
      wantRef.current = false;
      recognitionRef.current?.abort();
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    },
    [],
  );

  return { listening, interim, transcribing, start, stop, live };
}
