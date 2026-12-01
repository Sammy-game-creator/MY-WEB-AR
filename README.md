# MY-WEB-AR

WebAR project built with Vite, Vanilla JavaScript, Three.js, and MindAR.

## Scripts

- `npm run dev` — Start the Vite development server
- `npm run build` — Build for production into `dist/`
- `npm run preview` — Preview the production build locally

## Getting Started with Image Tracking

1. Compile your target image into a `.mind` file using the [MindAR Image Target Compiler](https://hiukim.github.io/mind-ar-js-doc/tools/compile).
2. Save the compiled file as `public/targets/targets.mind`.
3. Run `npm run dev` and open the app in a browser (camera access works on `localhost` over HTTP, or on mobile devices over HTTPS).

## Deploying to Vercel

This repo includes [vercel.json](./vercel.json) configured for Vite:

- **Install Command:** `npm install --ignore-scripts` (skips `mind-ar`'s optional Node-only `canvas` native build, which is unused in browser WebAR).
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Headers:** `Permissions-Policy: camera=(self)` and `application/octet-stream` for `/targets/*`.

Import the GitHub repository in Vercel and deploy — Vercel serves over HTTPS automatically, which enables mobile camera access.
