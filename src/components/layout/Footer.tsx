import React from 'react';
import Link from 'next/link';
import { Mail } from 'lucide-react';

function InstagramIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function LinkedinIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect width="4" height="12" x="2" y="9" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

function YoutubeIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
      <path d="m10 15 5-3-5-3z" />
    </svg>
  );
}

export function Footer() {
  return (
    <footer className="bg-[#880E4F] text-white pt-16 pb-8">
      <div className="container mx-auto px-4 md:px-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-12">
          {/* About */}
          <div className="space-y-4">
            <h3 className="font-[family-name:var(--font-heading)] text-2xl font-bold text-[#FFF0F5]">
              PAHAL
            </h3>
            <p className="text-white/80 max-w-sm leading-relaxed">
              Ek Nanha Kadam. An initiative by the students of Quantum University
              dedicated to bringing education and smiles to underprivileged children.
            </p>
          </div>

          {/* Quick Links */}
          <div className="space-y-4">
            <h4 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[#FF8DA1]">
              Quick Links
            </h4>
            <ul className="space-y-2">
              <li>
                <a href="#about" className="text-white/80 hover:text-white transition-colors">
                  About Us
                </a>
              </li>
              <li>
                <a href="#impact" className="text-white/80 hover:text-white transition-colors">
                  Our Impact
                </a>
              </li>
              <li>
                <a href="#ankuran" className="text-white/80 hover:text-white transition-colors">
                  Project Ankuran
                </a>
              </li>
              <li>
                <a href="#get-involved" className="text-white/80 hover:text-white transition-colors">
                  Get Involved
                </a>
              </li>
            </ul>
          </div>

          {/* Contact & Socials */}
          <div className="space-y-4">
            <h4 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[#FF8DA1]">
              Connect With Us
            </h4>
            <p className="text-white/80">
              Quantum University, <br />
              Roorkee, Uttarakhand
            </p>
            <div className="flex gap-4 pt-2">
              <a href="https://instagram.com/pahal_qu" target="_blank" rel="noopener noreferrer" className="p-2 rounded-full bg-white/10 hover:bg-[#FF8DA1] transition-colors" aria-label="Instagram">
                <InstagramIcon size={20} />
              </a>
              <a href="https://linkedin.com/company/pahal-qu" target="_blank" rel="noopener noreferrer" className="p-2 rounded-full bg-white/10 hover:bg-[#FF8DA1] transition-colors" aria-label="LinkedIn">
                <LinkedinIcon size={20} />
              </a>
              <a href="https://youtube.com/@pahal_qu" target="_blank" rel="noopener noreferrer" className="p-2 rounded-full bg-white/10 hover:bg-[#FF8DA1] transition-colors" aria-label="YouTube">
                <YoutubeIcon size={20} />
              </a>
              <a href="mailto:pahal@quantumedu.in" className="p-2 rounded-full bg-white/10 hover:bg-[#FF8DA1] transition-colors" aria-label="Email">
                <Mail size={20} />
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-white/20 text-center md:flex md:justify-between md:text-left">
          <p className="text-white/60 text-sm">
            © 2026 PAHAL — Ek Nanha Kadam, Quantum University
          </p>
          <div className="mt-4 md:mt-0 space-x-4 text-sm text-white/60">
            <Link href="/privacy" className="hover:text-white">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-white">Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
