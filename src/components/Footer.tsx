/**
 * Footer component for SHAPESHIFTER
 */

interface PageItem {
  id: string;
  label: string;
}

interface FooterProps {
  pages: PageItem[];
  currentPage: string;
  navigate: (page: string) => void;
}

export function Footer({ pages, navigate }: FooterProps) {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-neutral-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="col-span-1 md:col-span-2">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center gap-2 text-left"
              aria-label="SHAPESHIFTER Home"
            >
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
            </button>
            <p className="mt-4 text-sm text-neutral-600 max-w-xs">
              Professional file conversion workspace. Convert videos, audio, images, documents,
              archives, and utility files securely in your browser.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Navigation</h3>
            <ul className="mt-4 space-y-3" role="list">
              {pages.map(page => (
                <li key={page.id}>
                  <button
                    type="button"
                    onClick={() => navigate(page.id)}
                    className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                  >
                    {page.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Privacy & Terms</h3>
            <ul className="mt-4 space-y-3" role="list">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('about')}
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  Local Processing Guarantee
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('help')}
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  Documentation & FAQ
                </button>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-12 border-t border-neutral-200 pt-8">
          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <p className="text-sm text-neutral-500">
              &copy; {currentYear} SHAPESHIFTER. All rights reserved.
            </p>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => navigate('about')}
                className="text-sm text-neutral-500 hover:text-primary-600 transition-colors"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => navigate('help')}
                className="text-sm text-neutral-500 hover:text-primary-600 transition-colors"
              >
                Terms of Service
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
