import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import {
  IconAssessments,
  IconBriefcase,
  IconGitHub,
  IconHome,
  IconLogOut,
  IconQuestions,
  IconReports,
  IconResume,
  IconRoadmap,
  IconShield,
  IconSkill,
  IconTarget,
  IconUser,
  IconUsers,
} from '../ui/icons';

const LogoMark = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const workItems = [
  { to: '/dashboard', label: 'Dashboard', icon: IconHome },
  { to: '/profile', label: 'Profile', icon: IconUser },
  { to: '/skills', label: 'Skills', icon: IconSkill },
  { to: '/assessments', label: 'Assessments', icon: IconAssessments },
  { to: '/career', label: 'Career', icon: IconTarget },
  { to: '/opportunities', label: 'Opportunities', icon: IconBriefcase },
  { to: '/roadmap', label: 'Roadmap', icon: IconRoadmap },
  { to: '/resume-analyses', label: 'Resume Analysis', icon: IconResume },
  { to: '/resume', label: 'Resume', icon: IconResume },
];

const githubItem = { to: '/github', label: 'GitHub', icon: IconGitHub };

const adminItems = [
  { to: '/admin', label: 'Admin overview', icon: IconShield },
  { to: '/admin/users', label: 'Manage users', icon: IconUsers },
  { to: '/admin/questions', label: 'Question bank', icon: IconQuestions },
  { to: '/admin/opportunities', label: 'Manage opportunities', icon: IconBriefcase },
  { to: '/admin/reports', label: 'Reports', icon: IconReports },
];

export const Sidebar = () => {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'admin';

  return (
    <aside className="hidden lg:flex lg:w-64 lg:flex-col glass-nav lg:m-3 lg:my-4 lg:rounded-xl">
      <div className="flex flex-col h-full">
        <div className="px-6 py-4 border-b border-border/50">
          <div className="flex items-center gap-2">
            <LogoMark />
            <span className="text-sm font-semibold text-ink tracking-tight">Mind the Gap AI</span>
          </div>
        </div>
        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          <div className="mb-4">
            <p className="px-3 pb-2 pt-3 text-xs font-semibold text-ink-muted tracking-wider">
              Your work
            </p>
            {workItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-surface-secondary text-accent-hover'
                        : 'text-ink-muted hover:bg-surface-secondary hover:text-ink'
                    }`
                  }
                >
                  <Icon />
                  {item.label}
                </NavLink>
              );
            })}
          </div>
          <div className="mb-4">
            <p className="px-3 pb-2 pt-3 text-xs font-semibold text-ink-muted tracking-wider">
              GitHub
            </p>
            <NavLink
              to={githubItem.to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-surface-secondary text-accent-hover'
                    : 'text-ink-muted hover:bg-surface-secondary hover:text-ink'
                }`
              }
            >
              {githubItem.icon && <githubItem.icon />}
              {githubItem.label}
            </NavLink>
          </div>
          {isAdmin && (
            <div className="mb-4">
              <p className="px-3 pb-2 pt-3 text-xs font-semibold text-ink-muted tracking-wider">
                Administration
              </p>
              {adminItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/admin'}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-surface-secondary text-accent-hover'
                          : 'text-ink-muted hover:bg-surface-secondary hover:text-ink'
                      }`
                    }
                  >
                    <Icon />
                    {item.label}
                  </NavLink>
                );
              })}
            </div>
          )}
        </nav>
        <div className="px-6 py-4 border-t border-border/50">
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-secondary hover:text-ink transition-colors"
          >
            <IconLogOut />
            Sign out
          </button>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
