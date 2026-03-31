import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Build AI workflows in plain English — Modular9',
  description:
    'Describe a workflow. Watch it build itself. No login required.',
  openGraph: {
    title: 'Build AI workflows in plain English — Modular9',
    description:
      'Describe a workflow. Watch it build itself. No login required.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Build AI workflows in plain English — Modular9',
    description:
      'Describe a workflow. Watch it build itself. No login required.',
  },
}

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
