# VisionAid AI

VisionAid is a camera-based accessibility assistant. It can describe a scene, read text, identify currency, find common objects, and locate people. Results are shown on screen and read aloud. Voice commands are also available in supported browsers.

## Run locally

1. Install Node.js 18 or later.
2. Run `npm install` in this folder.
3. Copy `.env.local.example` to `.env.local` and add an Anthropic or OpenAI API key.
4. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).
5. Allow microphone access when prompted. Press **Start camera** and allow camera access to use the assistant.

Use **Settings** to adjust spoken response speed, volume, and language. Tap **Start voice assistance** once to turn on hands-free commands for the camera, actions, speech settings, and SOS. You can save an emergency contact number in Settings or say “save emergency contact” followed by the digits one at a time. Say “SOS”, then “confirm call” or “cancel”. If the browser does not open the phone app from voice confirmation, use the visible **Open phone app** button. The contact is stored in this browser on this device and is not sent to the app server.

Camera and microphone access require localhost or HTTPS. Keep `.env.local` private; it contains your API key.
