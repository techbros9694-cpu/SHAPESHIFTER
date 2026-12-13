/**
 * Footer component for SHAPESHIFTER
 */

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-neutral-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="col-span-1 md:col-span-2">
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
            <p className="mt-4 text-sm text-neutral-600 max-w-xs">
              Professional file conversion workspace. Convert videos, audio, images, documents,
              archives, and utility files with ease.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Product</h3>
            <ul className="mt-4 space-y-3" role="list">
              <li>
                <a
                  href="#features"
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  Features
                </a>
              </li>
              <li>
                <a
                  href="#categories"
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  Supported Formats
                </a>
              </li>
              <li>
                <a
                  href="#pricing"
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  Pricing
                </a>
              </li>
              <li>
                <a
                  href="#api"
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  API
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Company</h3>
            <ul className="mt-4 space-y-3" role="list">
              <li>
                <a
                  href="#about"
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  About
                </a>
              </li>
              <li>
                <a
                  href="#blog"
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  Blog
                </a>
              </li>
              <li>
                <a
                  href="#careers"
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  Careers
                </a>
              </li>
              <li>
                <a
                  href="#contact"
                  className="text-sm text-neutral-600 hover:text-primary-600 transition-colors"
                >
                  Contact
                </a>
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
              <a
                href="#privacy"
                className="text-sm text-neutral-500 hover:text-primary-600 transition-colors"
              >
                Privacy Policy
              </a>
              <a
                href="#terms"
                className="text-sm text-neutral-500 hover:text-primary-600 transition-colors"
              >
                Terms of Service
              </a>
              <a
                href="#cookies"
                className="text-sm text-neutral-500 hover:text-primary-600 transition-colors"
              >
                Cookie Policy
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
