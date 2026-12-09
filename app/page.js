'use client';

import { useEffect, useRef, useState } from 'react';

const MODES = [
  { id: 'describe', label: 'Describe surroundings', busy: 'Looking around.' },
  { id: 'text', label: 'Read text', busy: 'Reading.' },
  { id: 'currency', label: 'Identify currency', busy: 'Checking the note.' },
  { id: 'objects', label: 'Detect objects', busy: 'Looking for objects.' },
  { id: 'people', label: 'Detect people', busy: 'Checking for people.' },
];

// Words the user can say -> which mode to run
const VOICE_COMMANDS = [
  { words: ['describe', 'surround', 'front', 'around', 'scene'], mode: 'describe' },
  { words: ['read', 'text', 'document', 'sign'], mode: 'text' },
  { words: ['currency', 'money', 'note', 'cash', 'rupee'], mode: 'currency' },
  { words: ['object', 'thing'], mode: 'objects' },
  { words: ['people', 'person', 'someone', 'anyone'], mode: 'people' },
];

function speak(text) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  window.speechSynthesis.cancel(); // stop anything already being spoken
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95;
  u.lang = 'en-IN';
  window.speechSynthesis.speak(u);
}

export default function Home() {
  const videoRef = useRef(null);
  const microphoneStreamRef = useRef(null);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState('Requesting microphone access…');
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function requestMicrophone() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMessage('Microphone access is unavailable. Open this app in a supported browser over HTTPS or localhost.');
        setIsError(true);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        microphoneStreamRef.current = stream;
        setMessage('Microphone ready. Tap Start to turn on the camera.');
      } catch (e) {
        if (cancelled) return;
        setMessage('Microphone access was not granted. Allow microphone access in your browser settings and reload.');
        setIsError(true);
      }
    }

    requestMicrophone();
    return () => {
      cancelled = true;
      microphoneStreamRef.current?.getTracks().forEach((track) => track.stop());
      microphoneStreamRef.current = null;
    };
  }, []);

  function say(text, error = false) {
    setMessage(text);
    setIsError(error);
    speak(text);
  }

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }, // back camera on phones
        audio: false,
      });
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setStarted(true);
      say('Camera ready. Choose an option, or press Speak a command.');
    } catch (e) {
      say('I could not open the camera. Please allow camera access and reload the page.', true);
    }
  }

  // Grab the current video frame as a small JPEG (keeps uploads fast)
  function captureFrame() {
    const video = videoRef.current;
    const maxW = 1024;
    const scale = Math.min(1, maxW / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.7);
  }

  async function run(modeId) {
    if (busy || !started) return;
    const mode = MODES.find((m) => m.id === modeId);
    setBusy(true);
    say(mode.busy);
    try {
      const image = captureFrame();
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image, mode: modeId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong');
      say(data.text);
    } catch (e) {
      say('Sorry, I could not do that. Please check your internet connection and try again.', true);
    } finally {
      setBusy(false);
    }
  }

  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      say('Voice commands are not supported in this browser. Please use Chrome.', true);
      return;
    }
    window.speechSynthesis?.cancel();
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => say('I did not catch that. Please try again.', true);
    rec.onresult = (event) => {
      const heard = event.results[0][0].transcript.toLowerCase();
      const match = VOICE_COMMANDS.find((c) => c.words.some((w) => heard.includes(w)));
      if (match) run(match.mode);
      else say(`I heard "${heard}", but I do not know that command. Try describe, read text, currency, objects, or people.`, true);
    };
    rec.start();
  }

  return (
    <main>
      <h1>Sight Assistant</h1>

      <div className="video-wrap">
        <video ref={videoRef} playsInline muted aria-label="Live camera view" />
      </div>

      {!started ? (
        <button className="start" onClick={start}>Start</button>
      ) : (
        <div className="grid" role="group" aria-label="Assistant actions">
          {MODES.map((m) => (
            <button key={m.id} onClick={() => run(m.id)} disabled={busy}>
              {m.label}
            </button>
          ))}
          <button className="secondary" onClick={listen} disabled={busy || listening}>
            {listening ? 'Listening...' : 'Speak a command'}
          </button>
        </div>
      )}

      <div className={`status ${isError ? 'error' : ''}`} role="status" aria-live="polite">
        <div className="label">Result</div>
        {message}
      </div>

      {started && (
        <button className="secondary" onClick={() => speak(message)}>Repeat last message</button>
      )}
    </main>
  );
}
