'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';

const navLinks = [
  { name: 'About', href: '/#about' },
  { name: 'Impact', href: '/#impact' },
  { name: 'Ankuran', href: '/ankuran' },
  { name: 'Get Involved', href: '/#get-involved' },
  { name: 'Team', href: '/#team' },
];

export function Navbar() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    setIsMobileMenuOpen(false);

    if (href.startsWith('/#') && pathname === '/') {
      e.preventDefault();
      const targetId = href.slice(1);
      const element = document.querySelector(targetId);
      if (element) {
        const offset = 80;
        const bodyRect = document.body.getBoundingClientRect().top;
        const elementRect = element.getBoundingClientRect().top;
        const elementPosition = elementRect - bodyRect;
        const offsetPosition = elementPosition - offset;

        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth',
        });
      }
    }
  };

  const showGlass = isScrolled || pathname !== '/';

  return (
    <header
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300',
        showGlass ? 'glass py-3 border-b border-[#FF8DA1]/20 shadow-sm' : 'py-5 bg-transparent'
      )}
    >
      <div className="container mx-auto px-4 md:px-6 flex items-center justify-between">
        <Link href="/" className="relative z-50">
          <span className="font-heading text-2xl font-bold tracking-tight text-[#880E4F]">
            PAHAL
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => {
            const isActive = link.href === '/ankuran' && pathname === '/ankuran';
            return (
              <Link
                key={link.name}
                href={link.href}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, link.href)}
                className={cn(
                  'text-sm font-medium transition-colors',
                  isActive
                    ? 'text-[#880E4F] font-semibold underline underline-offset-4'
                    : 'text-foreground/80 hover:text-[#880E4F]'
                )}
              >
                {link.name}
              </Link>
            );
          })}
          <Link
            href="/dashboard"
            onClick={() => setIsMobileMenuOpen(false)}
            className="text-sm font-medium text-[#880E4F] hover:text-[#FF8DA1] transition-colors"
          >
            Student Portal
          </Link>
          <Link
            href="/#action-center"
            onClick={(e) => handleLinkClick(e, '/#action-center')}
            className="px-5 py-2 rounded-full bg-[#880E4F] text-white text-sm font-medium hover:bg-[#880E4F]/90 transition-colors"
          >
            Donate
          </Link>
        </nav>

        {/* Mobile Toggle */}
        <button
          type="button"
          className="md:hidden relative z-50 p-2 text-[#880E4F]"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-nav"
        >
          {isMobileMenuOpen ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
        </button>

        {/* Mobile Nav */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.nav
              id="mobile-nav"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, x: '100%' }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed inset-0 z-40 bg-[#FFF0F5] pt-24 px-6 md:hidden flex flex-col gap-6"
            >
              {navLinks.map((link) => (
                <Link
                  key={link.name}
                  href={link.href}
                  onClick={(e) => handleLinkClick(e, link.href)}
                  className="text-2xl font-heading font-semibold text-[#880E4F]"
                >
                  {link.name}
                </Link>
              ))}
              <Link
                href="/dashboard"
                onClick={() => setIsMobileMenuOpen(false)}
                className="text-2xl font-heading font-semibold text-[#880E4F]"
              >
                Student Portal
              </Link>
              <Link
                href="/#action-center"
                onClick={(e) => handleLinkClick(e, '/#action-center')}
                className="mt-4 px-6 py-3 text-center rounded-full bg-[#880E4F] text-white text-lg font-medium"
              >
                Donate Now
              </Link>
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
