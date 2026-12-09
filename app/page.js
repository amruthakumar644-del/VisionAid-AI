'use client';

import { useEffect, useRef, useState } from 'react';

const MODES = [
  { id: 'describe', label: 'Describe scene', icon: '◉', hint: 'What is around me?' },
  { id: 'text', label: 'Read text', icon: 'Aa', hint: 'Signs, labels, and pages' },
  { id: 'currency', label: 'Identify money', icon: '₹', hint: 'Notes and coins' },
  { id: 'objects', label: 'Find objects', icon: '⌕', hint: 'Everyday items nearby' },
  { id: 'people', label: 'Find people', icon: '♙', hint: 'People and their position' },
];

const VOICE_COMMANDS = [
  { words: ['describe', 'surround', 'front', 'around', 'scene'], mode: 'describe' },
  { words: ['read', 'text', 'document', 'sign'], mode: 'text' },
  { words: ['currency', 'money', 'note', 'cash', 'rupee'], mode: 'currency' },
  { words: ['object', 'thing'], mode: 'objects' },
  { words: ['people', 'person', 'someone', 'anyone'], mode: 'people' },
];

const BUSY_MESSAGES = {
  describe: 'Taking a look around.',
  text: 'Reading the text.',
  currency: 'Checking the money.',
  objects: 'Looking for objects.',
  people: 'Looking for people.',
};

function speak(text, settings = {}, onEnd) {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = settings.speed ?? 1;
  utterance.volume = settings.volume ?? 1;
  utterance.lang = settings.language ?? 'en-IN';
  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }
  window.speechSynthesis.speak(utterance);
}

export default function Home() {
  const videoRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const microphoneStreamRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceModeRef = useRef(false);
  const speakingRef = useRef(false);
  const busyRef = useRef(false);
  const restartTimerRef = useRef(null);
  const handleVoiceCommandRef = useRef(null);
  const settingsMenuRef = useRef(null);
  const savedContactRef = useRef('');
  const showSosConfirmRef = useRef(false);
  const speechSettingsRef = useRef({ speed: 1, volume: 1, language: 'en-IN' });
  const [cameraReady, setCameraReady] = useState(false);
  const [microphoneReady, setMicrophoneReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [message, setMessage] = useState('Allow microphone access, then start the camera to begin.');
  const [isError, setIsError] = useState(false);
  const [speechSettings, setSpeechSettings] = useState({ speed: 1, volume: 1, language: 'en-IN' });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [emergencyContact, setEmergencyContact] = useState('');
  const [savedEmergencyContact, setSavedEmergencyContact] = useState('');
  const [showSosConfirm, setShowSosConfirm] = useState(false);

  useEffect(() => {
    try {
      const savedSettings = localStorage.getItem('visionaid-speech-settings');
      if (savedSettings) setSpeechSettings((current) => ({ ...current, ...JSON.parse(savedSettings) }));
      const savedContact = localStorage.getItem('visionaid-emergency-contact') || '';
      setEmergencyContact(savedContact);
      setSavedEmergencyContact(savedContact);
      savedContactRef.current = savedContact;
    } catch {
      // Keep the accessible defaults when browser storage is unavailable.
    }
    setSettingsLoaded(true);
  }, []);

  useEffect(() => {
    if (!settingsLoaded) return;
    try {
      localStorage.setItem('visionaid-speech-settings', JSON.stringify(speechSettings));
    } catch {
      // Speech controls still work for this session if storage is unavailable.
    }
  }, [speechSettings, settingsLoaded]);

  useEffect(() => { speechSettingsRef.current = speechSettings; }, [speechSettings]);
  useEffect(() => { busyRef.current = busy; }, [busy]);
  useEffect(() => { savedContactRef.current = savedEmergencyContact; }, [savedEmergencyContact]);
  useEffect(() => { showSosConfirmRef.current = showSosConfirm; }, [showSosConfirm]);

  useEffect(() => {
    let cancelled = false;

    async function requestMicrophone() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMessage('Microphone access needs a supported browser on HTTPS or localhost.');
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
        setMicrophoneReady(true);
        setMessage('Microphone ready. Start the camera when you are ready.');
      } catch {
        if (cancelled) return;
        setMessage('Microphone access is off. Allow it in your browser settings to use voice commands.');
        setIsError(true);
      }
    }

    requestMicrophone();
    return () => {
      cancelled = true;
      voiceModeRef.current = false;
      window.speechSynthesis?.cancel();
      clearTimeout(restartTimerRef.current);
      recognitionRef.current?.stop();
      microphoneStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function scheduleRecognitionRestart() {
    clearTimeout(restartTimerRef.current);
    if (!voiceModeRef.current || speakingRef.current || busyRef.current) return;
    restartTimerRef.current = setTimeout(startRecognitionSession, 350);
  }

  function startRecognitionSession() {
    if (!voiceModeRef.current || speakingRef.current || busyRef.current) return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return;
    try {
      const recognition = new Recognition();
      recognition.lang = speechSettingsRef.current.language;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognitionRef.current = recognition;
      recognition.onstart = () => setListening(true);
      recognition.onend = () => {
        setListening(false);
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        scheduleRecognitionRestart();
      };
      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          voiceModeRef.current = false;
          setVoiceActive(false);
          announce('Voice control permission is blocked. Allow microphone access in your browser settings.', true);
        }
      };
      recognition.onresult = (event) => {
        const heard = event.results[0][0].transcript.toLowerCase().trim();
        recognition.stop();
        handleVoiceCommandRef.current?.(heard);
      };
      recognition.start();
    } catch {
      voiceModeRef.current = false;
      setVoiceActive(false);
      setListening(false);
      announce('I could not start voice control. Check microphone permission and try again.', true);
    }
  }

  function announce(text, error = false, selectedSettings = speechSettings) {
    setMessage(text);
    setIsError(error);
    if (voiceModeRef.current) {
      speakingRef.current = true;
      recognitionRef.current?.stop();
      speak(text, selectedSettings, () => {
        speakingRef.current = false;
        scheduleRecognitionRestart();
      });
    } else {
      speak(text, selectedSettings);
    }
  }

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setCameraReady(true);
      announce('Camera ready. Choose what you would like me to help with.');
    } catch {
      announce('I could not open the camera. Allow camera access in your browser settings and try again.', true);
    }
  }

  function captureFrame() {
    const video = videoRef.current;
    if (!video?.videoWidth || !video?.videoHeight) throw new Error('Camera is not ready.');
    const scale = Math.min(1, 1024 / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.75);
  }

  async function run(modeId) {
    if (busy || !cameraReady) return;
    busyRef.current = true;
    setBusy(true);
    announce(BUSY_MESSAGES[modeId]);
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: captureFrame(), mode: modeId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Analysis failed');
      announce(data.text);
    } catch {
      announce('Sorry, I could not get a result. Check your connection and try again.', true);
    } finally {
      busyRef.current = false;
      setBusy(false);
      scheduleRecognitionRestart();
    }
  }

  function saveContactFromVoice(heard) {
    const spokenNumber = heard.replace(/^.*?(emergency contact|emergency number|contact number)\s*/, '');
    const digitsByWord = { zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };
    const digits = (spokenNumber.match(/\+?\d+|[a-z]+/g) || [])
      .map((part) => digitsByWord[part] ?? part.replace(/\D/g, ''))
      .join('');
    const digitCount = digits.replace(/\D/g, '').length;
    if (digitCount < 7 || digitCount > 15) {
      announce('Please say save emergency contact, followed by the phone number one digit at a time.');
      return;
    }
    const cleanNumber = digits.startsWith('+') ? `+${digits.slice(1).replace(/\D/g, '')}` : digits.replace(/\D/g, '');
    try {
      localStorage.setItem('visionaid-emergency-contact', cleanNumber);
    } catch {
      announce('I could not save the number in this browser.');
      return;
    }
    setEmergencyContact(cleanNumber);
    setSavedEmergencyContact(cleanNumber);
    savedContactRef.current = cleanNumber;
    announce('Emergency contact saved on this device. Say SOS to begin a call.');
  }

  function handleVoiceCommand(heard) {
    const has = (...terms) => terms.some((term) => heard.includes(term));

    if (showSosConfirmRef.current) {
      if (has('cancel', 'never mind', 'stop')) {
        setShowSosConfirm(false);
        showSosConfirmRef.current = false;
        announce('Emergency call cancelled.');
      } else if (has('confirm', 'call now', 'yes')) {
        const phone = savedContactRef.current.replace(/[^0-9+]/g, '').replace(/(?!^)\+/g, '');
        announce('Trying to open your phone app. If it does not open, use the Open phone app button.');
        window.location.href = `tel:${phone}`;
      } else {
        announce('Say confirm call to continue, or cancel to stop.');
      }
      return;
    }

    if (has('stop listening', 'turn off voice', 'voice off')) {
      stopVoiceAssistant();
      return;
    }
    if (has('settings', 'speech settings', 'open settings')) {
      if (settingsMenuRef.current) settingsMenuRef.current.open = true;
      announce('Settings opened. Say slower, faster, quieter, louder, or change language.');
      return;
    }
    if (has('close settings')) {
      if (settingsMenuRef.current) settingsMenuRef.current.open = false;
      announce('Settings closed.');
      return;
    }
    if (has('save emergency contact', 'save emergency number', 'set emergency contact', 'set emergency number', 'contact number')) {
      saveContactFromVoice(heard);
      return;
    }
    if (has('sos', 'emergency', 'call my contact', 'call contact')) {
      if (!savedContactRef.current) {
        if (settingsMenuRef.current) settingsMenuRef.current.open = true;
        announce('No emergency contact is saved. Say save emergency contact, then the number one digit at a time.');
      } else {
        setShowSosConfirm(true);
        showSosConfirmRef.current = true;
        announce('Emergency call confirmation. Say confirm call to continue, or cancel to stop.');
      }
      return;
    }
    const speedMatch = heard.match(/(?:set|make) (?:speech )?speed(?: to)?\s+(\d(?:\.\d)?)/);
    if (speedMatch) {
      const next = { ...speechSettingsRef.current, speed: Math.min(1.4, Math.max(0.7, Number(speedMatch[1]))) };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce(`Speech speed set to ${next.speed.toFixed(1)}.`, false, next);
      return;
    }
    const volumeMatch = heard.match(/(?:set|make) (?:speech )?volume(?: to)?\s+(\d{1,3})/);
    if (volumeMatch) {
      const next = { ...speechSettingsRef.current, volume: Math.min(100, Math.max(0, Number(volumeMatch[1]))) / 100 };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce(`Speech volume ${Math.round(next.volume * 100)} percent.`, false, { ...next, volume: Math.max(next.volume, 0.4) });
      return;
    }
    if (has('slower', 'slow down', 'speed down')) {
      const next = { ...speechSettingsRef.current, speed: Math.max(0.7, speechSettingsRef.current.speed - 0.1) };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce(`Speech speed set to ${next.speed.toFixed(1)}.`, false, next);
      return;
    }
    if (has('faster', 'speed up', 'speak faster')) {
      const next = { ...speechSettingsRef.current, speed: Math.min(1.4, speechSettingsRef.current.speed + 0.1) };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce(`Speech speed set to ${next.speed.toFixed(1)}.`, false, next);
      return;
    }
    if (has('quieter', 'volume down', 'lower volume', 'volume lower')) {
      const next = { ...speechSettingsRef.current, volume: Math.max(0, speechSettingsRef.current.volume - 0.1) };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce(`Speech volume ${Math.round(next.volume * 100)} percent.`, false, { ...next, volume: Math.max(next.volume, 0.4) });
      return;
    }
    if (has('louder', 'volume up', 'raise volume', 'volume higher')) {
      const next = { ...speechSettingsRef.current, volume: Math.min(1, speechSettingsRef.current.volume + 0.1) };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce(`Speech volume ${Math.round(next.volume * 100)} percent.`, false, next);
      return;
    }
    if (has('mute', 'silent')) {
      const next = { ...speechSettingsRef.current, volume: 0 };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce('Speech is muted. Say louder to turn the volume back up.', false, { ...next, volume: 0.5 });
      return;
    }
    if (has('hindi')) {
      const next = { ...speechSettingsRef.current, language: 'hi-IN' };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce('भाषा हिंदी पर सेट है।', false, next);
      return;
    }
    if (has('english us', 'american english')) {
      const next = { ...speechSettingsRef.current, language: 'en-US' };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce('Language set to English US.', false, next);
      return;
    }
    if (has('english india', 'indian english', 'english')) {
      const next = { ...speechSettingsRef.current, language: 'en-IN' };
      speechSettingsRef.current = next;
      setSpeechSettings(next);
      announce('Language set to English India.', false, next);
      return;
    }
    if (has('camera off', 'stop camera')) {
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setCameraReady(false);
      announce('Camera off.');
      return;
    }
    if (has('start camera', 'camera on', 'turn camera on')) {
      if (cameraReady) announce('Camera is already on.');
      else startCamera();
      return;
    }
    if (has('repeat', 'say that again', 'read that again')) {
      announce(message);
      return;
    }

    const match = VOICE_COMMANDS.find(({ words }) => words.some((word) => heard.includes(word)));
    if (match) {
      if (!cameraReady) announce('Start the camera first by saying start camera.');
      else run(match.mode);
      return;
    }
    announce('I did not understand. Say describe, read text, money, objects, people, settings, or SOS.', true);
  }

  handleVoiceCommandRef.current = handleVoiceCommand;

  function startVoiceAssistant() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      announce('Voice control is not supported in this browser. Try Chrome or use the buttons on screen.', true);
      return;
    }
    voiceModeRef.current = true;
    setVoiceActive(true);
    announce('Voice control is on. Say start camera, describe, read text, money, objects, people, settings, slower, louder, language, save emergency contact, SOS, or stop listening.');
  }

  function stopVoiceAssistant() {
    voiceModeRef.current = false;
    speakingRef.current = false;
    clearTimeout(restartTimerRef.current);
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setVoiceActive(false);
    setListening(false);
    announce('Voice control is off.');
  }

  function toggleVoiceAssistant() {
    if (voiceModeRef.current) stopVoiceAssistant();
    else startVoiceAssistant();
  }

  function requestSosCall() {
    setShowSosConfirm(true);
    showSosConfirmRef.current = true;
    announce('Emergency call confirmation. Say confirm call to continue, or cancel to stop.');
  }

  function saveEmergencyContact(event) {
    event.preventDefault();
    const cleaned = emergencyContact.trim();
    const digits = cleaned.replace(/\D/g, '');
    if (cleaned && (digits.length < 7 || digits.length > 15)) {
      announce('Enter a phone number with 7 to 15 digits, including the country code if needed.', true);
      return;
    }
    try {
      if (cleaned) localStorage.setItem('visionaid-emergency-contact', cleaned);
      else localStorage.removeItem('visionaid-emergency-contact');
    } catch {
      announce('Could not save the contact in this browser. Check your browser storage settings.', true);
      return;
    }
    setEmergencyContact(cleaned);
    setSavedEmergencyContact(cleaned);
    announce(cleaned ? 'Emergency contact saved on this device.' : 'Emergency contact removed from this device.');
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="VisionAid home">
          <span className="brand-mark" aria-hidden="true">V</span>
          <span>Vision<span className="brand-light">Aid</span></span>
        </a>
        <div className="header-tools">
          <details className="settings-menu" ref={settingsMenuRef}>
            <summary aria-label="Open speech and emergency settings"><span aria-hidden="true">⚙</span> <span className="settings-label">Settings</span></summary>
            <div className="settings-panel">
              <p className="eyebrow">PERSONALIZE YOUR ASSISTANT</p>
              <h2>Speech settings</h2>
              <label className="setting-control" htmlFor="speech-speed">
                <span>Speech speed <strong>{speechSettings.speed.toFixed(1)}×</strong></span>
                <input id="speech-speed" type="range" min="0.7" max="1.4" step="0.1" value={speechSettings.speed} onChange={(event) => setSpeechSettings({ ...speechSettings, speed: Number(event.target.value) })} />
                <span className="range-ends"><span>Slower</span><span>Faster</span></span>
              </label>
              <label className="setting-control" htmlFor="speech-volume">
                <span>Speech volume <strong>{Math.round(speechSettings.volume * 100)}%</strong></span>
                <input id="speech-volume" type="range" min="0" max="1" step="0.1" value={speechSettings.volume} onChange={(event) => setSpeechSettings({ ...speechSettings, volume: Number(event.target.value) })} />
                <span className="range-ends"><span>Quieter</span><span>Louder</span></span>
              </label>
              <label className="setting-control" htmlFor="speech-language">
                <span>Language</span>
                <select id="speech-language" value={speechSettings.language} onChange={(event) => setSpeechSettings({ ...speechSettings, language: event.target.value })}>
                  <option value="en-IN">English (India)</option>
                  <option value="en-US">English (US)</option>
                  <option value="hi-IN">Hindi</option>
                </select>
              </label>
              <form className="contact-setting" onSubmit={saveEmergencyContact}>
                <label htmlFor="emergency-contact">Emergency contact number</label>
                <input id="emergency-contact" type="tel" inputMode="tel" autoComplete="tel" value={emergencyContact} onChange={(event) => setEmergencyContact(event.target.value)} placeholder="Include country code if needed" />
                <p>Saved only on this device. SOS opens your phone app to place the call.</p>
                <button type="submit" className="save-contact">Save contact</button>
              </form>
            </div>
          </details>
          <div className={`mic-status ${microphoneReady ? 'is-ready' : isError ? 'is-off' : ''}`} aria-live="polite">
            <span className="status-dot" />
            {microphoneReady ? 'Mic ready' : isError ? 'Mic off' : 'Connecting mic'}
          </div>
          <button className="sos-button" onClick={requestSosCall} disabled={!savedEmergencyContact} title={savedEmergencyContact ? 'Call your saved emergency contact' : 'Add an emergency contact in Settings to enable SOS'} aria-label={savedEmergencyContact ? 'Emergency: call saved contact' : 'Emergency contact not set. Open settings first.'}>
            SOS <span aria-hidden="true">!</span>
          </button>
        </div>
      </header>

      {showSosConfirm && (
        <div className="sos-backdrop">
          <section className="sos-dialog" role="alertdialog" aria-modal="true" aria-labelledby="sos-title" aria-describedby="sos-description">
            <span className="sos-mark" aria-hidden="true">!</span>
            <p className="eyebrow">EMERGENCY CALL</p>
            <h2 id="sos-title">Call your saved contact?</h2>
            <p id="sos-description">Say “confirm call” or “cancel”. Your phone app will open with {savedEmergencyContact}; if it does not, use the button below.</p>
            <div className="sos-actions">
              <button className="cancel-sos" onClick={() => { setShowSosConfirm(false); showSosConfirmRef.current = false; }}>Cancel</button>
              <a className="confirm-sos" href={`tel:${savedEmergencyContact.replace(/[^0-9+]/g, '').replace(/(?!^)\+/g, '')}`} onClick={() => { setShowSosConfirm(false); showSosConfirmRef.current = false; }}>Open phone app</a>
            </div>
          </section>
        </div>
      )}

      <section className="intro" id="home">
        <p className="eyebrow">YOUR EVERYDAY VISION COMPANION</p>
        <h1>See more.<br /><span>Do more.</span></h1>
        <p className="intro-copy">Point your camera at something. I’ll help you understand what’s in front of you.</p>
      </section>

      <section className={`camera-card ${cameraReady ? 'camera-active' : ''}`} aria-label="Camera preview">
        <video ref={videoRef} playsInline muted aria-label="Live camera view" />
        {!cameraReady && (
          <div className="camera-placeholder">
            <div className="camera-icon" aria-hidden="true"><span /></div>
            <p>Your camera view will appear here</p>
            <span>Position your phone toward what you want help with</span>
          </div>
        )}
        <div className={`camera-label ${cameraReady ? 'camera-label-live' : ''}`}>
          <span className="status-dot" />{cameraReady ? 'LIVE VIEW' : 'CAMERA OFF'}
        </div>
      </section>

      {!cameraReady ? (
        <button className="primary-button start-button" onClick={startCamera}>
          <span className="button-icon" aria-hidden="true">◉</span> Start camera
          <span className="button-arrow" aria-hidden="true">→</span>
        </button>
      ) : (
        <>
          <div className="section-heading">
            <div><p className="eyebrow">QUICK ACTIONS</p><h2>What do you need?</h2></div>
            <span className="step-count">01 <i>/ 02</i></span>
          </div>
          <div className="action-grid" role="group" aria-label="Choose an accessibility action">
            {MODES.map((mode) => (
              <button className="action-card" key={mode.id} onClick={() => run(mode.id)} disabled={busy}>
                <span className="action-icon" aria-hidden="true">{mode.icon}</span>
                <span className="action-title">{mode.label}</span>
                <span className="action-hint">{mode.hint}</span>
                <span className="card-arrow" aria-hidden="true">↗</span>
              </button>
            ))}
          </div>
        </>
      )}

      <button className={`voice-button ${listening ? 'is-listening' : ''} ${voiceActive ? 'voice-active' : ''}`} onClick={toggleVoiceAssistant} disabled={busy && !voiceActive} aria-pressed={voiceActive}>
        <span className="voice-icon" aria-hidden="true">{listening ? '◌' : '🎙'}</span>
        {voiceActive ? (listening ? 'Listening — say a command' : 'Voice control is on') : 'Start voice assistance'}
        <span className="voice-hint">{voiceActive ? 'TAP TO TURN OFF' : 'TAP ONCE, THEN SPEAK'} </span>
      </button>
      <p className="voice-command-guide">Try: “start camera”, “describe”, “read text”, “set speed to 1.2”, “set volume to 60”, “Hindi”, “save emergency contact” followed by its digits, or “SOS”.</p>

      <section className={`result-card ${isError ? 'result-error' : ''}`} role="status" aria-live="polite" aria-busy={busy}>
        <div className="result-heading">
          <span className="result-symbol" aria-hidden="true">✦</span>
          <span>{busy ? 'WORKING ON IT' : 'YOUR ASSISTANT'}</span>
          {cameraReady && !busy && <button className="repeat-button" onClick={() => speak(message, speechSettings)} aria-label="Read the response aloud">↗ <span>Listen</span></button>}
        </div>
        <p>{message}</p>
        {busy && <div className="loading-line" aria-hidden="true"><span /></div>}
      </section>

      <footer className="footer"><span>MADE TO MAKE THE EVERYDAY EASIER</span><span>VISIONAID <i>•</i> 01</span></footer>
    </main>
  );
}
