import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

export const Landing = () => (
  <div className="min-h-screen bg-white">
    <header className="border-b border-slate-200 bg-white">
      <div className="flex items-center justify-between px-6 py-4">
        <Link to="/" className="text-xl font-bold text-slate-900 tracking-tight">
          Mind the Gap AI
        </Link>
        <div className="flex items-center gap-3">
          <Link
            to="/register"
            className="rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-indigo-600 transition-colors"
          >
            Get started
          </Link>
          <Button variant="primary" asChild>
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
      </div>
    </header>

    <section className="py-20 px-6 text-center">
      <h1 className="text-3xl font-bold text-slate-900 tracking-tight mb-6">
        Understand your skills. Close the gap.
      </h1>
      <p className="text-lg text-slate-600 mb-10 max-w-2xl mx-auto">
        An AI-powered skill assessment and career gap analysis platform for
        students and job seekers. Know what you know, what you need, and what
        to learn next.
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Link
          to="/register"
          className="rounded-md px-4 py-2 text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 transition-colors w-full sm:w-auto"
        >
          Get started — free
        </Link>
        <Link
          to="/login"
          className="rounded-md px-4 py-2 text-sm font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 transition-colors w-full sm:w-auto"
        >
          Sign in
        </Link>
      </div>
    </section>

    <section className="py-16 px-6 border-t border-slate-200 bg-slate-50">
      <h2 className="text-xl font-bold text-slate-900 mb-8 text-center">
        How it works
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto">
        <Card className="p-6">
          <h3 className="font-bold text-slate-900 mb-3">Build your profile</h3>
          <p className="text-sm text-slate-600">
            Add your education, interests, and technical skills. No GitHub
            account required.
          </p>
        </Card>
        <Card className="p-6">
          <h3 className="font-bold text-slate-900 mb-3">Assess your skills</h3>
          <p className="text-sm text-slate-600">
            Take MCQs and coding challenges. Verified results count as skill
            evidence.
          </p>
        </Card>
        <Card className="p-6">
          <h3 className="font-bold text-slate-900 mb-3">Analyze career gaps</h3>
          <p className="text-sm text-slate-600">
            Paste a job description. See which skills match, which are missing,
            and what to learn next.
          </p>
        </Card>
      </div>
    </section>
  </div>
);
