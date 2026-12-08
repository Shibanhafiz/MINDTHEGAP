import { NavLink } from 'react-router-dom';

const navItems = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/profile', label: 'Profile' },
  { to: '/skills', label: 'Skills' },
  { to: '/github', label: 'GitHub' },
  { to: '/assessments', label: 'Assessments' },
  { to: '/career', label: 'Career' },
  { to: '/roadmap', label: 'Roadmap' },
];

export const Sidebar = () => (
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
    </nav>
  </aside>
);
