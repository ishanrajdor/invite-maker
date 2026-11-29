# Petal & Paper

A single-page wedding invitation studio built with React, TypeScript, and Vite. It includes a pastel floral invitation inspired by the IM293 reference, editable couple and celebration details, a motion preview, and high-resolution still and video downloads. There is no payment flow.

## Run locally

```bash
npm install
npm run dev
```

## Features

- Edit the couple's names, wedding date, city, and any number of celebrations. Choose from Mehendi, Haldi, Sangeet, Wedding, and Reception suggestions or enter a custom event type.
- Preview changes immediately in still or motion mode.
- Download the still invitation as a 3x PNG or export a 15-second, 1080 x 1560, 30 fps VP9 WebM with an illustrated garden opening, editable details page, and closing scene.
- Keep invitation details in this browser with local storage.

Video export requires browser support for WebCodecs and is generated locally. The floral cover image is loaded from Unsplash and requires an internet connection.

## Checks

```bash
npm run build
npm run lint
```