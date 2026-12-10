import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

const navLinkClass = (active: boolean) =>
  `flex flex-col items-center gap-1 px-2 py-2 text-xs font-medium transition-colors ${
    active ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-900'
  }`;

export const BottomNav = () => {
  const { user } = useAuth();
  const items = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/skills', label: 'Skills' },
    { to: '/assessments', label: 'Assessments' },
    { to: '/career', label: 'Career' },
    { to: '/opportunities', label: 'Jobs' },
    { to: '/profile', label: 'Profile' },
  ];
  if (user?.role === 'admin') items.push({ to: '/admin', label: 'Admin' });

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 border-t border-slate-200 bg-white p-2">
      <div className="flex justify-around">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/admin'}
            className={({ isActive }) => navLinkClass(isActive)}
          >
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};
