import '../ui/styles/globals.css';
import { TooltipProvider } from '@/components/smoothui/tooltip';
import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { OptionsApp } from './OptionsApp';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          <OptionsApp />
        </TooltipProvider>
      </MotionConfig>
    </StrictMode>
  );
}
