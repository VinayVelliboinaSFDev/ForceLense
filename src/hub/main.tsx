import React from 'react';
import ReactDOM from 'react-dom/client';
import { HubApp } from './HubApp';
import '../styles/globals.css';

const rootElement = document.getElementById('hub-root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <HubApp />
    </React.StrictMode>
  );
}
