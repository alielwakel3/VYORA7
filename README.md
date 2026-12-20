# VYORA

VYORA is an Arabic-first, RTL music library and player with local device audio support, playlists, favorites, listening history, and YouTube search with the official embedded YouTube player.

## Project structure
- `src/`: React + TypeScript frontend and responsive styling.
- `backend/index.ts`: server-side YouTube Data API search endpoint.
- `tests/tests.json`: mobile and desktop acceptance-test scenarios.
- `vite.config.ts`, `tsconfig.json`, `tailwind.config.js`: build configuration.

## YouTube API configuration
The backend expects the server-side secret `YOUTUBE_DATA_API_KEY` containing a YouTube Data API v3 key. Do not commit API keys or other secrets to Git.

The backend uses the AppDeploy server SDK and secret manager. This source snapshot is configured for the AppDeploy runtime; running it on another hosting platform requires replacing those runtime-specific integrations with that platform's server and secret APIs.

## Local music and downloads
Local audio files are stored in the browser's IndexedDB on the current device/browser. They are not uploaded to this repository or shared between devices. Direct downloads are intended only for media files the user is authorized to download. YouTube media is played through YouTube's official embedded player; the app does not extract or download YouTube audio/video.

## Build
```bash
npm install
npm run build
```
