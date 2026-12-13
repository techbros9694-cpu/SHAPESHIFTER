/**
 * Header component for SHAPESHIFTER
 */

import { ReactNode } from 'react';

interface HeaderProps {
  children?: ReactNode;
}

export function Header({ children }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-neutral-200 bg-white/80 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-8">
            <a href="/" className="flex items-center gap-2" aria-label="SHAPESHIFTER Home">
              <svg
                className="w-8 h-8 text-primary-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
              <span className="text-xl font-bold text-neutral-900">SHAPESHIFTER</span>
            </a>
            <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
              <a
                href="#features"
                className="text-sm font-medium text-neutral-600 hover:text-primary-600 transition-colors"
              >
                Features
              </a>
              <a
                href="#categories"
                className="text-sm font-medium text-neutral-600 hover:text-primary-600 transition-colors"
              >
                Categories
              </a>
              <a
                href="#about"
                className="text-sm font-medium text-neutral-600 hover:text-primary-600 transition-colors"
              >
                About
              </a>
            </nav>
          </div>
          <div className="flex items-center gap-4">
            {children}
            <a href="#convert" className="hidden sm:inline-flex btn-primary">
              Start Converting
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}
