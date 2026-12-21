import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import {
  IconAssessments,
  IconBriefcase,
  IconGitHub,
  IconHome,
  IconMore,
  IconResume,
  IconRoadmap,
  IconShield,
  IconSkill,
  IconTarget,
  IconUser,
  type IconProps,
} from '../ui/icons';

const navLinkClass = (active: boolean) =>
  `flex flex-col items-center gap-1 px-2 py-2 text-xs font-medium transition-colors ${
    active ? 'text-accent-hover' : 'text-ink-muted hover:text-ink'
  } min-w-0 flex-1`;

// Same glyphs as the desktop sidebar, at bottom-nav size.
const iconMap: Record<string, React.ComponentType<IconProps>> = {
  '/dashboard': IconHome,
  '/skills': IconSkill,
  '/assessments': IconAssessments,
  '/career': IconTarget,
  '/opportunities': IconBriefcase,
  '/profile': IconUser,
  '/github': IconGitHub,
  '/roadmap': IconRoadmap,
  '/resume': IconResume,
  '/resume-analyses': IconResume,
  '/admin': IconShield,
};

function NavItem({ to, label, end = false }: { to: string; label: string; end?: boolean }) {
  const Icon = iconMap[to];
  return (
    <NavLink to={to} end={end} className={({ isActive }) => navLinkClass(isActive)}>
      {Icon && <Icon size={20} />}
      <span className="truncate max-w-full min-w-0">{label}</span>
    </NavLink>
  );
}

export const BottomNav = () => {
  const { user } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuOrigin, setMenuOrigin] = useState('82% 100%');
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target) || moreButtonRef.current?.contains(target)) return;
      setMoreOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [moreOpen]);

  // Bottom nav has exactly 5 items. Extra routes live in `More`.
  const primary = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/skills', label: 'Skills' },
    { to: '/assessments', label: 'Assessments' },
    { to: '/career', label: 'Career' },
  ];

  const moreItems = [
    { to: '/opportunities', label: 'Opportunities' },
    { to: '/profile', label: 'Profile' },
    { to: '/roadmap', label: 'Roadmap' },
    { to: '/resume', label: 'Resume' },
    { to: '/resume-analyses', label: 'Resume Analysis' },
    { to: '/github', label: 'GitHub' },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin' }] : []),
  ];

  const location = useLocation();
  const activeMore = moreItems.some((i) => location.pathname.startsWith(i.to));

  return (
    <>
      <nav className="glass-nav lg:hidden fixed left-4 right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] rounded-2xl p-1.5 z-40">
        <div className="flex justify-around">
          {primary.map((item) => (
            <NavItem key={item.to} to={item.to} label={item.label} />
          ))}
          <button
            ref={moreButtonRef}
            type="button"
            aria-expanded={moreOpen}
            aria-controls="more-navigation"
            aria-label="More navigation"
            className={navLinkClass(activeMore || moreOpen)}
            onClick={() => {
              setMoreOpen((v) => {
                const next = !v;
                if (next && moreButtonRef.current) {
                  const r = moreButtonRef.current.getBoundingClientRect();
                  const vw = window.innerWidth || 1;
                  const pct = Math.min(92, Math.max(8, ((r.left + r.width / 2) / vw) * 100));
                  setMenuOrigin(`${pct}% 100%`);
                }
                return next;
              });
            }}
          >
            <span className={`inline-flex transition-transform duration-200 ${moreOpen ? 'rotate-90' : ''}`} aria-hidden="true">
              <IconMore size={20} />
            </span>
            <span className="truncate max-w-full min-w-0">More</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div
          id="more-navigation"
          ref={popoverRef}
          className="glass-popover popover-anim lg:hidden fixed left-4 right-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] rounded-2xl p-3 z-50"
          style={{ transformOrigin: menuOrigin }}
        >
          <ul className="space-y-1" role="list">
            {moreItems.map((item) => {
              const Icon = iconMap[item.to];
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/admin'}
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive ? 'bg-accent-light text-accent-hover' : 'text-ink-muted hover:bg-surface-secondary hover:text-ink'
                      }`
                    }
                  >
                    {Icon && <Icon size={20} />}
                    {item.label}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
};
