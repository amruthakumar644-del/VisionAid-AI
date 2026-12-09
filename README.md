<<<<<<< HEAD
# Sight Assistant (AI-Based Accessibility Assistant)

## Run it
1. Install Node.js 18+ from nodejs.org
2. In this folder:  `npm install`
3. Copy `.env.local.example` to `.env.local` and add ONE API key (Anthropic or OpenAI)
4. `npm run dev` and open http://localhost:3000 in Chrome
5. Tap Start, allow the camera, then try each button

## Testing on a phone
The camera only works on HTTPS or localhost. Easiest: deploy to Vercel
(add the env variables in the Vercel dashboard), then open the https link on your phone.

## Files
- app/page.js            camera, buttons, speech output, voice commands
- app/api/analyze/route.js   server route that sends the image to the vision AI (keeps the key hidden)
- app/globals.css        high-contrast, large-button styling
=======
# VisionAid-AI
>>>>>>> 04017e05218c304bec13921eb6cbe4525fb4f79e
