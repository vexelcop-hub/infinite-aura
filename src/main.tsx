import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// Milestone 20 typography: self-hosted Archivo (grotesque — headings, UI,
// body) + Bodoni Moda (editorial display serif + italics), via Fontsource.
// Local files only — no external font CDN dependency.
import '@fontsource/archivo/400.css';
import '@fontsource/archivo/500.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/700.css';
import '@fontsource/archivo/800.css';
import '@fontsource/archivo/900.css';
import '@fontsource/bodoni-moda/600.css';
import '@fontsource/bodoni-moda/700.css';
import '@fontsource/bodoni-moda/800.css';
import '@fontsource/bodoni-moda/600-italic.css';
import '@fontsource/bodoni-moda/700-italic.css';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
