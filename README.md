<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/7420e9e1-8e8e-4e02-986f-12378a5d76f2

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

On Windows, double-click `start.bat` to build the production app, start it on this computer only, and automatically open http://localhost:3001 in your default browser. If an unrecognized server is already using port 3001, close it before starting the app.

For development, run `npm run dev`; the server also binds to the local computer by default.
