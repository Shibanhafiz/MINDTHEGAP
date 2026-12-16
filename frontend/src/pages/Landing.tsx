import type React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { IconAssessments, IconSkill, IconTarget } from '../components/ui/icons';
import { useMagnetic } from '../lib/motion';

const LogoMark = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Landing = () => {
  const cta = useMagnetic(8);
  return (
  <div className="min-h-screen">
    <a id="skip-link" href="#main-content">
      Skip to main content
    </a>
    <header className="glass-floating mx-2 mt-3 rounded-xl sticky top-3 sm:mx-4 z-40 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-1 px-2 py-3 sm:gap-3 sm:px-6 sm:py-4 max-w-6xl mx-auto">
        <Link
          to="/"
          className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2 text-xs sm:text-xl font-semibold text-ink tracking-tight whitespace-nowrap"
        >
          <LogoMark />
          <span>Mind the Gap AI</span>
        </Link>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <Link
            to="/register"
            className="rounded-lg px-1 py-1.5 text-xs sm:px-3 sm:text-sm font-medium text-ink-muted hover:bg-surface-secondary transition-colors whitespace-nowrap"
          >
            Get started
          </Link>
          <Button asChild size="sm" className="px-2 sm:px-3 whitespace-nowrap">
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
      </div>
    </header>

    <main id="main-content" tabIndex={-1}>
    <section className="py-24 px-6 text-center">
      <div className="max-w-4xl mx-auto">
        <p className="mtg-eyebrow mb-4">Skills. Assessment. Opportunities.</p>
        <h1 className="text-4xl sm:text-5xl font-semibold text-ink tracking-tight mb-6 leading-tight">
          Understand your skills.{' '}
          <span className="text-accent">Close the gap.</span>
        </h1>
        <p className="text-lg text-muted mb-10 max-w-2xl mx-auto">
          A premium career-tech platform for students and job seekers. Know what
          you know, what you need, and what to learn next — with real evidence,
          not guesswork.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <span
            ref={(el) => { (cta.ref as React.MutableRefObject<HTMLElement | null>).current = el; }}
            style={cta.style}
            onPointerMove={cta.onPointerMove}
            onPointerLeave={cta.onPointerLeave}
            className="inline-flex"
          >
            <Button asChild size="lg">
              <Link to="/register">Get started — free</Link>
            </Button>
          </span>
          <Button asChild variant="secondary" size="lg">
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
      </div>
    </section>

    <section className="py-20 px-6 border-t border-border bg-surface">
      <div className="max-w-6xl mx-auto">
        <p className="mtg-eyebrow mb-3">How it works</p>
        <h2 className="text-2xl font-semibold text-ink mb-12 text-center">A clearer path to career readiness</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="p-6">
            <div className="w-10 h-10 rounded-lg bg-accent-light text-accent-hover flex items-center justify-center mb-4">
              <IconSkill size={20} />
            </div>
            <h3 className="font-semibold text-ink mb-2">Build your profile</h3>
            <p className="text-sm text-muted">
              Add your education, interests, and technical skills. No GitHub
              account required.
            </p>
          </Card>
          <Card className="p-6">
            <div className="w-10 h-10 rounded-lg bg-accent-light text-accent-hover flex items-center justify-center mb-4">
              <IconAssessments size={20} />
            </div>
            <h3 className="font-semibold text-ink mb-2">Assess your skills</h3>
            <p className="text-sm text-muted">
              Take short MCQs. Results are scored on the server and count as
              skill evidence.
            </p>
          </Card>
          <Card className="p-6">
            <div className="w-10 h-10 rounded-lg bg-accent-light text-accent-hover flex items-center justify-center mb-4">
              <IconTarget size={20} />
            </div>
            <h3 className="font-semibold text-ink mb-2">Analyze career gaps</h3>
            <p className="text-sm text-muted">
              Paste a job description. See which skills match, which are missing,
              and what to learn next.
            </p>
          </Card>
        </div>
      </div>
    </section>

    <section className="py-20 px-6 border-t border-border">
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 text-center">
        <div>
          <p className="text-3xl font-semibold text-ink tracking-tight">Skills</p>
          <p className="text-sm text-muted mt-2">Track proficiency, evidence, and sources.</p>
        </div>
        <div>
          <p className="text-3xl font-semibold text-ink tracking-tight">GitHub</p>
          <p className="text-sm text-muted mt-2">Connect public repo evidence. No code execution.</p>
        </div>
        <div>
          <p className="text-3xl font-semibold text-ink tracking-tight">Opportunities</p>
          <p className="text-sm text-muted mt-2">Browse internships and entry-level roles.</p>
        </div>
      </div>
    </section>
    </main>
  </div>
  );
};
