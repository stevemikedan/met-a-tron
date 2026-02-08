import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import BMTronGame from './BMTronGame';
import ErrorBoundary from './ErrorBoundary';
import './style.css';

console.log('main.tsx loaded');

const GameModeSelector = () => {
  // Skip the selector screen and go straight to the game setup
  return <BMTronGame />;
};

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element not found');
}

const root = createRoot(container);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <GameModeSelector />
    </ErrorBoundary>
  </React.StrictMode>
);
