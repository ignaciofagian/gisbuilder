import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BuilderApp } from '~/app/BuilderApp';
import '~/styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <BuilderApp />
  </StrictMode>,
);
