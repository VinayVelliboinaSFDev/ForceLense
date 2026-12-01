import React from 'react';
import ReactDOM from 'react-dom/client';
import { FeaturePageApp } from './FeaturePageApp';
import '../styles/globals.css';

const rootElement = document.getElementById('app-root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <FeaturePageApp />
    </React.StrictMode>
  );
}
