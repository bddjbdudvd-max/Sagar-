import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 font-medium text-white transition hover:from-violet-500 hover:to-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 whitespace-nowrap shrink-0 ${
          compact ? 'px-3 text-xs' : 'w-full px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="h-4 w-4" />
        <span>{compact ? 'Install' : 'Install on Android'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white font-medium text-slate-800 transition hover:bg-slate-50 dark:border-violet-500/25 dark:bg-[#14192C] dark:text-slate-100 dark:hover:bg-[#1B213A] whitespace-nowrap shrink-0 ${
            compact ? 'px-3 text-xs' : 'w-full px-4 py-2.5 text-sm'
          }`}
        >
          <Smartphone className="h-4 w-4" />
          <span>{compact ? 'Install' : 'Install on iPhone / iPad'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
            <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 dark:border-violet-500/25 dark:bg-[#0E111E]">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Install ZARA AI
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <li>1. Tap the <strong className="text-slate-900 dark:text-white">Share</strong> icon in Safari.</li>
                <li>2. Scroll down and select <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.</li>
                <li>3. Launch ZARA AI full-screen from your home screen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-sm font-medium text-white"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
