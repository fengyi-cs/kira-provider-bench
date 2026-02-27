import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Link } from 'preact-router/match';
import { useI18n } from '@/i18n';

declare module 'preact-router/match' {
  interface LinkProps {
    href?: string;
  }
}

interface LayoutProps {
  children: ComponentChildren;
}

export function Layout({ children }: LayoutProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { locale, setLocale, t } = useI18n();

  const toggleMenu = () => setIsMenuOpen(!isMenuOpen);
  const toggleLocale = () => setLocale(locale === 'zh' ? 'en' : 'zh');

  return (
    <div class="min-h-screen bg-bg-subtle flex flex-col">
      {/* Top Navigation */}
      <header class="bg-bg-base shadow-sm sticky top-0 z-10">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="flex justify-between h-16">
            <div class="flex">
              {/* Logo */}
              <div class="flex-shrink-0 flex items-center">
                <span class="text-xl font-bold text-primary">{t('nav.brand')}</span>
              </div>
              
              {/* Desktop Navigation Links */}
              <nav class="hidden sm:ml-6 sm:flex sm:space-x-8">
                <Link
                  href="/test"
                  class="inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors"
                  activeClassName="border-primary text-text-base"
                >
                  {t('nav.test')}
                </Link>
                <Link
                  href="/channels"
                  class="inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors"
                  activeClassName="border-primary text-text-base"
                >
                  {t('nav.channels')}
                </Link>
                <Link
                  href="/trends"
                  class="inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors"
                  activeClassName="border-primary text-text-base"
                >
                  {t('nav.trends')}
                </Link>
              </nav>
            </div>

            <div class="hidden sm:flex items-center">
              <button
                type="button"
                class="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                onClick={toggleLocale}
              >
                <span>{t('nav.language')}</span>
                <span class="text-primary">{locale === 'zh' ? t('lang.en') : t('lang.zh')}</span>
              </button>
            </div>

            {/* Mobile menu button */}
            <div class="flex items-center sm:hidden">
              <button
                type="button"
                class="inline-flex items-center justify-center p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary"
                aria-controls="mobile-menu"
                aria-expanded={isMenuOpen}
                onClick={toggleMenu}
              >
                <span class="sr-only">{t('nav.openMenu')}</span>
                {/* Icon when menu is closed */}
                <svg
                  class={`${isMenuOpen ? 'hidden' : 'block'} h-6 w-6`}
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                {/* Icon when menu is open */}
                <svg
                  class={`${isMenuOpen ? 'block' : 'hidden'} h-6 w-6`}
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile menu, show/hide based on menu state. */}
        <div class={`${isMenuOpen ? 'block' : 'hidden'} sm:hidden`} id="mobile-menu">
          <div class="pt-2 pb-3 space-y-1">
            <Link
              href="/test"
              class="block pl-3 pr-4 py-2 border-l-4 text-base font-medium transition-colors"
              activeClassName="bg-blue-50 border-primary text-primary"
              onClick={() => setIsMenuOpen(false)}
            >
              {t('nav.test')}
            </Link>
            <Link
              href="/channels"
              class="block pl-3 pr-4 py-2 border-l-4 border-transparent text-gray-600 hover:bg-gray-50 hover:border-gray-300 hover:text-gray-800 text-base font-medium transition-colors"
              activeClassName="bg-blue-50 border-primary text-primary"
              onClick={() => setIsMenuOpen(false)}
            >
              {t('nav.channels')}
            </Link>
            <Link
              href="/trends"
              class="block pl-3 pr-4 py-2 border-l-4 border-transparent text-gray-600 hover:bg-gray-50 hover:border-gray-300 hover:text-gray-800 text-base font-medium transition-colors"
              activeClassName="bg-blue-50 border-primary text-primary"
              onClick={() => setIsMenuOpen(false)}
            >
              {t('nav.trends')}
            </Link>

            <button
              type="button"
              class="w-full text-left pl-3 pr-4 py-2 border-l-4 border-transparent text-gray-600 hover:bg-gray-50 hover:border-gray-300 hover:text-gray-800 text-base font-medium transition-colors"
              onClick={() => {
                toggleLocale();
                setIsMenuOpen(false);
              }}
            >
              {t('nav.language')}: {locale === 'zh' ? t('lang.en') : t('lang.zh')}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8">
        <div class="bg-bg-base shadow-sm rounded-lg p-4 sm:p-6 min-h-[calc(100vh-8rem)]">
          {children}
        </div>
      </main>
    </div>
  );
}
