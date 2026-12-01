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
