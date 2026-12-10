import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import {
  Award,
  LayoutDashboard,
  FileCheck,
  BarChart3,
  Settings,
  ChevronRight,
  X,
  Activity,
  Building2,
  Leaf,
  ChevronDown,
  FileSpreadsheet,
  Database,
  Calculator,
  ShieldCheck,
  Target,
  FileBarChart2,
  History,
  PenLine,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCompany } from '../context/CompanyContext';
import { certificateService } from '../services/api';

export const SidebarNavigation = ({
  currentSection,
  onSelectSection,
  counts = {},
  isOpen = false,
  onClose,
}) => {
  const { user, isAdmin, isAuditor } = useAuth();
  const { basePath } = useCompany();
  const location = useLocation();
  const isSupervisor = user?.role === 'ACTION_PERSON' || user?.role === 'SUPERVISOR' || (!isAdmin && !isAuditor);
  const [certCount, setCertCount] = React.useState(null);
  const [ghgExpanded, setGhgExpanded] = React.useState(() =>
    location.pathname.includes('/ghg/')
  );

  const ghgSubItems = [
    { id: 'ghg-dashboard', path: `${basePath}/ghg/dashboard`, label: 'GHG Dashboard', icon: LayoutDashboard },
    { id: 'ghg-entry', path: `${basePath}/ghg/entry`, label: 'Activity Data Entry', icon: PenLine },
    { id: 'ghg-import', path: `${basePath}/ghg/import`, label: 'Excel Import', icon: FileSpreadsheet },
    { id: 'ghg-factors', path: `${basePath}/ghg/factors`, label: 'Emission Factor Master', icon: Database },
    { id: 'ghg-calculations', path: `${basePath}/ghg/calculations`, label: 'Emission Calculations', icon: Calculator },
    { id: 'ghg-approvals', path: `${basePath}/ghg/approvals`, label: 'Verification & Approval', icon: ShieldCheck },
    { id: 'ghg-targets', path: `${basePath}/ghg/targets`, label: 'Reduction Targets', icon: Target },
    { id: 'ghg-reports', path: `${basePath}/ghg/reports`, label: 'Environmental Reports', icon: FileBarChart2 },
    { id: 'ghg-audit-history', path: `${basePath}/ghg/audit-history`, label: 'Audit History', icon: History },
  ];

  React.useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    certificateService
      .getCertificates()
      .then((res) => {
        if (!active) return;
        const count = res.data?.metrics?.total ?? res.data?.certificates?.length ?? 0;
        setCertCount(count);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAdmin, basePath]);

  const navItems = isSupervisor
    ? [
        {
          id: 'nc-cap',
          path: `${basePath}/nc-cap`,
          label: 'NC/CAPA',
          icon: FileCheck,
          badge:
            (counts.openNC || 0) + (counts.cap || 0) > 0
              ? String((counts.openNC || 0) + (counts.cap || 0))
              : null,
          badgeColor: 'bg-amber-500 text-white',
        },
        { isDivider: true },
        {
          id: 'work-operations',
          path: `${basePath}/work-operations`,
          label: 'Work Operations',
          icon: Activity,
          badge:
            counts.activeTasks !== undefined && counts.activeTasks !== null && counts.activeTasks > 0
              ? String(counts.activeTasks)
              : 'Live',
          badgeColor:
            'bg-indigo-500/10 text-indigo-600 dark:text-cyan-400 border border-indigo-500/20',
        },
        { isDivider: true },
        {
          id: 'reports',
          path: `${basePath}/reports`,
          label: 'Reports',
          icon: BarChart3,
          badge: null,
          badgeColor: '',
        },
        {
          id: 'committee-meetings',
          path: `${basePath}/committee-meetings`,
          label: 'Committee Meetings',
          icon: Users,
          badge: null,
          badgeColor: '',
        },
      ]
    : [
        {
          id: 'dashboard',
          path: `${basePath}/dashboard`,
          label: 'Dashboard',
          icon: LayoutDashboard,
          badge: null,
          badgeColor: '',
        },
        {
          id: 'nc-cap',
          path: `${basePath}/nc-cap`,
          label: 'NC/CAPA',
          icon: FileCheck,
          badge:
            (counts.openNC || 0) + (counts.cap || 0) > 0
              ? String((counts.openNC || 0) + (counts.cap || 0))
              : null,
          badgeColor: 'bg-amber-500 text-white',
        },
        { isDivider: true },
        {
          id: 'work-operations',
          path: `${basePath}/work-operations`,
          label: 'Work Operations',
          icon: Activity,
          badge:
            counts.activeTasks !== undefined && counts.activeTasks !== null && counts.activeTasks > 0
              ? String(counts.activeTasks)
              : 'Live',
          badgeColor:
            'bg-indigo-500/10 text-indigo-600 dark:text-cyan-400 border border-indigo-500/20',
        },
        {
          id: 'department',
          path: `${basePath}/department`,
          label: 'Departments',
          icon: Building2,
          badge: counts.deptCount ? String(counts.deptCount) : null,
          badgeColor: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
        },
        { isDivider: true },
        {
          id: 'reports',
          path: `${basePath}/reports`,
          label: 'Reports',
          icon: BarChart3,
          badge: null,
          badgeColor: '',
        },
        {
          id: 'committee-meetings',
          path: `${basePath}/committee-meetings`,
          label: 'Committee Meetings',
          icon: Users,
          badge: null,
          badgeColor: '',
        },
        ...(isAdmin
          ? [
              { isDivider: true },
              {
                id: 'admin',
                path: `${basePath}/admin`,
                label: 'Admin',
                icon: Settings,
                badge: 'Admin',
                badgeColor:
                  'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
              },
              {
                id: 'certificates',
                path: `${basePath}/admin?tab=certificates`,
                label: 'Certifications',
                icon: Award,
                badge: certCount !== null && certCount > 0 ? String(certCount) : null,
                badgeColor:
                  'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20',
              },
              {
                id: 'member-kpi',
                path: `${basePath}/admin?tab=member-kpi`,
                label: 'Member Work KPI',
                icon: Activity,
                badge: 'KPI',
                badgeColor:
                  'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
              },
            ]
          : []),
      ];

  const handleItemClick = (item) => {
    if (onSelectSection) onSelectSection(item.id);
    if (onClose) onClose();
  };

  // Determine active item based on current route pathname
  const isItemActive = (item) => {
    if (!item.path) return false;
    const currentPath = location.pathname;
    if (item.id === 'dashboard') {
      return (
        currentPath === `${basePath}/dashboard` ||
        currentPath === basePath ||
        currentPath === `${basePath}/` ||
        currentPath === '/compliance/dashboard' ||
        currentPath === '/compliance' ||
        currentPath === '/compliance/'
      );
    }
    if (item.id === 'nc-cap') {
      return (
        currentPath.startsWith(`${basePath}/nc-cap`) ||
        currentPath.startsWith('/compliance/nc-cap') ||
        currentPath === `${basePath}/nc` ||
        currentPath === `${basePath}/cap` ||
        currentPath === `${basePath}/tasks`
      );
    }
    if (item.id === 'work-operations') {
      return (
        currentPath.startsWith(`${basePath}/work-operations`) ||
        currentPath.startsWith('/compliance/work-operations')
      );
    }
    if (item.id === 'department' || item.id === 'departments') {
      return (
        currentPath.startsWith(`${basePath}/department`) ||
        currentPath.startsWith(`${basePath}/departments`) ||
        currentPath.startsWith('/compliance/department')
      );
    }
    if (item.id === 'reports') {
      return (
        currentPath.startsWith(`${basePath}/reports`) ||
        currentPath.startsWith('/compliance/reports')
      );
    }
    if (item.id === 'committee-meetings') {
      return currentPath.startsWith(`${basePath}/committee-meetings`);
    }
    if (item.id === 'member-kpi') {
      return (
        (currentPath.startsWith(`${basePath}/admin`) || currentPath.startsWith('/compliance/admin')) &&
        (location.search.includes('tab=member-kpi') || location.search.includes('tab=kpi'))
      );
    }
    if (item.id === 'certificates') {
      return (
        (currentPath.startsWith(`${basePath}/admin`) || currentPath.startsWith('/compliance/admin')) &&
        location.search.includes('tab=certificates')
      );
    }
    if (item.id === 'admin' || item.id === 'settings') {
      return (
        (currentPath.startsWith(`${basePath}/admin`) ||
          currentPath.startsWith(`${basePath}/settings`) ||
          currentPath.startsWith('/compliance/admin')) &&
        !location.search.includes('tab=certificates') &&
        !location.search.includes('tab=member-kpi') &&
        !location.search.includes('tab=kpi')
      );
    }
    if (currentSection) {
      return currentSection === item.id;
    }
    return currentPath === item.path;
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden transition-opacity"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed lg:sticky top-0 lg:top-20 left-0 h-screen lg:h-[calc(100vh-5rem)] w-64 bg-white dark:bg-slate-900 border-r border-slate-200/90 dark:border-slate-800/90 z-50 lg:z-10 flex flex-col justify-between py-4 px-3 transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col h-full overflow-y-auto no-scrollbar">
          {/* Mobile Header in Drawer */}
          <div className="flex items-center justify-between px-2 pb-3 mb-2 border-b border-slate-100 dark:border-slate-800 lg:hidden">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Navigation Menu
            </span>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {navItems
              .filter((item) => !item.hidden && (item.isDivider || (item.id && item.icon)))
              .map((item, index) => {
                if (item.isDivider) {
                  return (
                    <div
                      key={`divider-${index}`}
                      className="my-2 border-t border-slate-100 dark:border-slate-800/80"
                    />
                  );
                }

                const Icon = item.icon;
                const active = isItemActive(item);

                return (
                  <Link
                    key={item.id}
                    to={item.path}
                    onClick={() => handleItemClick(item)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all group cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                          active
                            ? 'text-white'
                            : 'text-slate-400 dark:text-slate-500 group-hover:text-indigo-600 dark:group-hover:text-cyan-400'
                        }`}
                      />
                      <span className="truncate tracking-tight">{item.label}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.badge && (
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${
                            active
                              ? 'bg-white/20 text-white'
                              : item.badgeColor
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                      {active && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
                    </div>
                  </Link>
                );
              })}
          </nav>

          {/* Environmental & GHG Management Collapsible Section */}
          <div className="my-2 border-t border-slate-100 dark:border-slate-800/80 pt-2">
            <button
              type="button"
              onClick={() => setGhgExpanded((prev) => !prev)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                location.pathname.includes('/ghg/')
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Leaf className="w-4 h-4 shrink-0 text-emerald-600" />
                <span className="truncate tracking-tight">Environmental & GHG</span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform ${ghgExpanded ? 'rotate-180' : ''}`}
              />
            </button>

            {ghgExpanded && (
              <div className="mt-1 pl-3 space-y-0.5">
                {ghgSubItems.map((sub) => {
                  const SubIcon = sub.icon;
                  const subActive = location.pathname === sub.path || location.pathname.endsWith(sub.path.replace(basePath, ''));
                  return (
                    <Link
                      key={sub.id}
                      to={sub.path}
                      onClick={() => {
                        if (onSelectSection) onSelectSection(sub.id);
                        if (onClose) onClose();
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] font-semibold transition-all ${
                        subActive
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <SubIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{sub.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar Footer Plant Status */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 mt-2 shrink-0 space-y-2">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Unit #4 Active</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                100% SLA
              </span>
            </div>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
              Live Closed-Loop QMS
            </p>
          </div>
        </div>
      </aside>
    </>
  );
};

export default SidebarNavigation;
