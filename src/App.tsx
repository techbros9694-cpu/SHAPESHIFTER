/**
 * Main App component for SHAPESHIFTER
 */

import { useState } from 'react';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomePage, FeaturesPage, ToolsPage, AboutPage, HelpPage } from './components/Pages';

const pages = [
  { id: 'home', label: 'Home', href: '/', exact: true },
  { id: 'convert', label: 'Convert', href: '/convert' },
  { id: 'tools', label: 'Tools', href: '/tools' },
  { id: 'features', label: 'Features', href: '/features' },
  { id: 'about', label: 'About', href: '/about' },
  { id: 'help', label: 'Help', href: '/help' },
];

export function App() {
  const [currentPage, setCurrentPage] = useState<string>('home');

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

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <Header pages={pages} currentPage={currentPage} navigate={navigate} />
      <div className="flex-1">{renderPage()}</div>
      <Footer pages={pages} currentPage={currentPage} navigate={navigate} />
    </div>
  );
}
