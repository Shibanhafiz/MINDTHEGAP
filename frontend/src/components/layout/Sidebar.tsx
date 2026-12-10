import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

const navItems = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/profile', label: 'Profile' },
  { to: '/skills', label: 'Skills' },
  { to: '/github', label: 'GitHub' },
  { to: '/assessments', label: 'Assessments' },
  { to: '/career', label: 'Career' },
  { to: '/opportunities', label: 'Opportunities' },
  { to: '/roadmap', label: 'Roadmap' },
];

const adminItems = [
  { to: '/admin', label: 'Admin overview' },
  { to: '/admin/users', label: 'Manage users' },
  { to: '/admin/questions', label: 'Question bank' },
  { to: '/admin/opportunities', label: 'Manage opportunities' },
  { to: '/admin/reports', label: 'Reports' },
];

export const Sidebar = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  return (
    <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200">
      <nav className="p-6 space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-indigo-50 text-indigo-600'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
        {isAdmin && (
          <div className="pt-4 mt-4 border-t border-slate-200">
            <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Administration</p>
            {adminItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/admin'}
                className={({ isActive }) =>
                  `px-3 py-2.5 rounded-md text-sm font-medium transition-colors block ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-600'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>
    </aside>
  );
};
