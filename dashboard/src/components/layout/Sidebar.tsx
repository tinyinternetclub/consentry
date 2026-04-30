import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ShieldCheck,
  Server,
  Activity,
  Settings,
  Menu,
  X,
  Shield,
} from 'lucide-react';
import { useState } from 'react';
import ThemeToggle from '../ui/ThemeToggle';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/policies', label: 'Policies', icon: ShieldCheck },
  { to: '/servers', label: 'Servers', icon: Server },
  { to: '/events', label: 'Events', icon: Activity },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-40 p-2 rounded-lg bg-white shadow-md border border-slate-200 text-slate-600"
      >
        <Menu className="w-5 h-5" strokeWidth={1.5} />
      </button>

      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-slate-900 flex flex-col transition-transform duration-300 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800">
          <NavLink to="/dashboard" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <div className="w-8 h-8 rounded-lg bg-teal-500 flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" strokeWidth={1.5} />
            </div>
            <div>
              <span className="text-sm font-semibold text-white tracking-tight">Consentry</span>
              <span className="block text-[10px] text-slate-400 -mt-0.5 font-medium">MCP Policy Layer</span>
            </div>
          </NavLink>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto scrollbar-thin">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm lg:text-2xl font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`
              }
            >
              <item.icon className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.5} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="px-3 py-4 border-t border-slate-800">
          <div className="px-3 py-2 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">Local Instance</p>
              <p className="text-xs text-slate-400 mt-0.5">v0.1.0</p>
            </div>
            <ThemeToggle variant="sidebar" />
          </div>
        </div>
      </aside>
    </>
  );
}
