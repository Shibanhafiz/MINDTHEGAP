import { NavLink } from 'react-router-dom';

const bottomNavItems = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/skills', label: 'Skills' },
  { to: '/assessments', label: 'Assessments' },
  { to: '/career', label: 'Career' },
  { to: '/profile', label: 'Profile' },
];

const navLinkClass = (active: boolean) =>
  `flex flex-col items-center gap-1 px-2 py-2 text-xs font-medium transition-colors ${
    active ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-900'
  }`;

export const BottomNav = () => {

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 border-t border-slate-200 bg-white p-2">
      <div className="flex justify-around">
        {bottomNavItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => navLinkClass(isActive)}
          >
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};
