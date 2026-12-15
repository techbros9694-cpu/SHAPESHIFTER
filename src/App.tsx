/**
 * Main App component for SHAPESHIFTER
 *
 * Global ConversionManager integration:
 * - Conversion state persists across SPA navigation and browser refresh
 * - Active conversions survive page switches (About, Help, Tools, etc.)
 * - Recovery system restores interrupted/paused jobs on reload
 */

import { useState, useEffect } from 'react';
import { Footer } from './components/Footer';
import { HomePage, FeaturesPage, ToolsPage, AboutPage, HelpPage } from './components/Pages';
import { useConversionManager } from './services/ConversionManager';

const pages = [
  { id: 'home', label: 'Home', href: '/', exact: true },
  { id: 'convert', label: 'Convert', href: '/convert' },
  { id: 'tools', label: 'Tools', href: '/tools' },
  { id: 'features', label: 'Features', href: '/features' },
  { id: 'about', label: 'About', href: '/about' },
  { id: 'help', label: 'Help', href: '/help' },
];

export function App() {
  const {
    jobsByStatus,
    clearAll,
    // Events
    onJobStatusChange,
    onJobComplete,
    onJobFailed,
    onJobPaused,
    onRecoveryComplete,
  } = useConversionManager();

  const [currentPage, setCurrentPage] = useState<string>('home');

  useEffect(() => {
    // Subscribe to job status changes for global UI updates
    const unsubStatus = onJobStatusChange(job => {
      console.log(`Conversion job ${job.id}: ${job.getStatusDisplay()} - ${job.targetFormat}`);
    });

    // Subscribe to completion events
    const unsubComplete = onJobComplete(job => {
      console.log(`Conversion job ${job.id} completed: ${job.file.name}`);
    });

    // Subscribe to failure events
    const unsubFailed = onJobFailed(job => {
      console.error(`Conversion job ${job.id} failed: ${job.error}`);
    });

    // Subscribe to pause events
    const unsubPaused = onJobPaused(job => {
      console.log(`Conversion job ${job.id} paused`);
    });

    // Subscribe to recovery complete events
    const unsubRecovery = onRecoveryComplete(jobs => {
      console.log(`Recovery complete: ${jobs.length} jobs recovered from storage`);
    });

    return () => {
      unsubStatus();
      unsubComplete();
      unsubFailed();
      unsubPaused();
      unsubRecovery();
    };
  }, [onJobStatusChange, onJobComplete, onJobFailed, onJobPaused, onRecoveryComplete]);

  const navigate = (page: string) => {
    setCurrentPage(page);
    window.scrollTo(0, 0);
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return <HomePage onNavigate={navigate} />;
      case 'features':
        return <FeaturesPage onNavigate={navigate} />;
      case 'tools':
        return <ToolsPage onNavigate={navigate} />;
      case 'about':
        return <AboutPage onNavigate={navigate} />;
      case 'help':
        return <HelpPage onNavigate={navigate} />;
      case 'convert':
      default:
        return <HomePage onNavigate={navigate} />;
    }
  };

  // Display global conversion status bar at top when there are active/paused/queued jobs
  const activeJobs = jobsByStatus.processing.length;
  const pausedJobs = jobsByStatus.paused.length;
  const queuedJobs = jobsByStatus.queued.length;
  const hasActiveJobs = activeJobs > 0 || pausedJobs > 0 || queuedJobs > 0;

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      {/* Global Conversion Status Bar */}
      {hasActiveJobs && (
        <div
          className="fixed top-0 left-0 right-0 z-50 bg-primary-600 text-white px-6 py-3 text-sm flex items-center gap-8 shadow-lg"
          aria-live="polite"
        >
          <div className="flex items-center gap-3">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>
              {activeJobs} converting, {pausedJobs} paused, {queuedJobs} queued
            </span>
          </div>
          <button
            type="button"
            onClick={() => clearAll()}
            className="ml-auto text-white hover:opacity-80 transition-opacity"
            title="Clear all conversions"
          >
            ✕
          </button>
        </div>
      )}

      <div className="flex-1">{renderPage()}</div>
      <Footer pages={pages} currentPage={currentPage} navigate={navigate} />
    </div>
  );
}
