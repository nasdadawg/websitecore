import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Business Setup — CANTCLONE',
  description: 'Complete your business profile to activate your AI tools.',
  robots: { index: false, follow: false }, // intake form — keep out of search
};

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
