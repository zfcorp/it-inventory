import React, { useState, useRef, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, LogOut, ChevronDown, Settings, Search, Loader2, Package, Users } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../lib/supabase'
import StatusBadge from '../ui/StatusBadge'
import type { AssetStatus } from '../../types'

const PAGE_TITLES: Record<string, { title: string; sub: string }> = {
  '/':            { title: 'Dashboard',   sub: 'Overview of your IT assets' },
  '/inventory':   { title: 'Inventory',   sub: 'Manage all IT equipment' },
  '/employees':   { title: 'Employees',   sub: 'Equipment assignments' },
  '/maintenance': { title: 'Maintenance', sub: 'Repair and service records' },
  '/replacement': { title: 'Replacement', sub: 'Equipment replacement workflow' },
  '/reports':     { title: 'Reports',     sub: 'Generate and export reports' },
  '/audit-log':   { title: 'Audit Log',   sub: 'System activity history' },
  '/users':       { title: 'Users',       sub: 'Manage system access' },
  '/settings':    { title: 'Settings',    sub: 'Branches, departments, categories' },
}

const ROLE_BADGE: Record<string, string> = {
  admin:  'bg-blue-100 text-blue-700',
  staff:  'bg-emerald-100 text-emerald-700',
  viewer: 'bg-gray-100 text-gray-600',
}

// ─── Global Search ────────────────────────────────────────────────────────────

interface AssetSearchResult {
  id: string
  asset_id: string
  particulars: string
  status: AssetStatus
  categories?: { name: string }[] | null
}

interface EmployeeSearchResult {
  id: string
  name: string
  departments?: { name: string }[] | null
  branches?: { name: string }[] | null
}

const GlobalSearch: React.FC = () => {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [assets, setAssets] = useState<AssetSearchResult[]>([])
  const [employees, setEmployees] = useState<EmployeeSearchResult[]>([])
  const [open, setOpen] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)

  // Debounced search: wait 300ms after typing stops, min 2 characters
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setAssets([])
      setEmployees([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(async () => {
      const like = `%${q}%`
      const [assetsRes, employeesRes] = await Promise.all([
        supabase
          .from('assets')
          .select('id, asset_id, particulars, status, categories(name)')
          .or(`asset_id.ilike.${like},particulars.ilike.${like},serial_no.ilike.${like}`)
          .limit(6),
        supabase
          .from('employees')
          .select('id, name, departments(name), branches(name)')
          .ilike('name', like)
          .limit(4),
      ])
      if (cancelled) return
      setAssets((assetsRes.data ?? []) as AssetSearchResult[])
      setEmployees((employeesRes.data ?? []) as EmployeeSearchResult[])
      setLoading(false)
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleChange = (val: string) => {
    setQuery(val)
    if (val.trim().length >= 2) setOpen(true)
  }

  const handleAssetClick = (asset: AssetSearchResult) => {
    setOpen(false)
    setQuery('')
    navigate(`/inventory/${asset.id}`)
  }

  const handleEmployeeClick = (emp: EmployeeSearchResult) => {
    setOpen(false)
    setQuery('')
    navigate(`/employees/${emp.id}`)
  }

  const showDropdown = open && query.trim().length >= 2
  const hasAssets = assets.length > 0
  const hasEmployees = employees.length > 0

  return (
    <div className="relative" ref={searchRef}>
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => { if (query.trim().length >= 2) setOpen(true) }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}
          placeholder="Search assets, employees..."
          className="w-full pl-9 pr-9 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300 placeholder:text-gray-400 transition-colors"
        />
        {loading && (
          <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" />
        )}
      </div>

      {showDropdown && (
        <div className="absolute top-full mt-2 left-0 w-full min-w-[320px] bg-white border border-gray-200 rounded-2xl shadow-xl z-50 overflow-hidden">
          {hasAssets && (
            <>
              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 bg-gray-50">Assets</div>
              {assets.map((asset) => {
                const categoryName = asset.categories?.[0]?.name
                return (
                <div
                  key={asset.id}
                  onClick={() => handleAssetClick(asset)}
                  className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-blue-50 cursor-pointer transition-colors border-b border-gray-50 last:border-0"
                >
                  <Package size={13} className="text-blue-500 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm text-gray-900 truncate flex-1 min-w-0">{asset.particulars}</span>
                      <StatusBadge status={asset.status} size="sm" />
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono text-xs text-gray-400 truncate">{asset.asset_id}</span>
                      {categoryName && (
                        <span className="text-xs text-gray-400 truncate">· {categoryName}</span>
                      )}
                    </div>
                  </div>
                </div>
                )
              })}
            </>
          )}

          {hasEmployees && (
            <>
              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 bg-gray-50">Employees</div>
              {employees.map((emp) => {
                const deptName = emp.departments?.[0]?.name
                const branchName = emp.branches?.[0]?.name
                return (
                <div
                  key={emp.id}
                  onClick={() => handleEmployeeClick(emp)}
                  className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-blue-50 cursor-pointer transition-colors border-b border-gray-50 last:border-0"
                >
                  <Users size={13} className="text-purple-500 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-sm text-gray-900 truncate">{emp.name}</div>
                    <div className="text-xs text-gray-400 truncate">
                      {[deptName, branchName].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                </div>
                )
              })}
            </>
          )}

          {loading && !hasAssets && !hasEmployees && (
            <div className="px-4 py-6 text-center text-sm text-gray-400 flex items-center justify-center gap-2">
              <Loader2 size={14} className="animate-spin" />
              Searching...
            </div>
          )}

          {!loading && !hasAssets && !hasEmployees && (
            <div className="px-4 py-6 text-center text-sm text-gray-400">
              No results for &ldquo;{query.trim()}&rdquo;
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const Header: React.FC = () => {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { userProfile, logout } = useAuth()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const base = '/' + pathname.split('/')[1]
  const page = PAGE_TITLES[base] || { title: 'IT Inventory', sub: '' }

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleLogout = async () => {
    setDropdownOpen(false)
    await logout()
    navigate('/login')
  }

  const initial = (userProfile?.full_name || userProfile?.email || 'U')[0].toUpperCase()
  const roleBadge = ROLE_BADGE[userProfile?.role || 'viewer']

  return (
    <header className="bg-white/95 backdrop-blur-sm border-b border-gray-100 px-6 py-3.5 flex items-center justify-between no-print flex-shrink-0 sticky top-0 z-30">
      {/* Page title */}
      <div className="lg:block hidden">
        <h1 className="text-lg font-bold text-gray-900 leading-tight">{page.title}</h1>
        <p className="text-xs text-gray-400 font-medium">Zurich Finance Corp — IT Inventory System</p>
      </div>
      <div className="lg:hidden w-10" />

      {/* Right side */}
      <div className="flex items-center gap-2 ml-auto">
        {/* Global search — next to bell */}
        <div className="hidden md:block relative w-64">
          <GlobalSearch />
        </div>

        {/* Bell */}
        <button className="relative p-2 hover:bg-gray-100 rounded-xl transition-colors group">
          <Bell size={17} className="text-gray-400 group-hover:text-gray-600" />
        </button>

        {/* Divider */}
        <div className="w-px h-6 bg-gray-200 mx-1" />

        {/* User dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2.5 hover:bg-gray-50 rounded-xl px-3 py-2 transition-colors border border-transparent hover:border-gray-200"
          >
            {/* Avatar */}
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full flex items-center justify-center shadow-sm flex-shrink-0">
              <span className="text-white text-xs font-bold">{initial}</span>
            </div>
            <div className="hidden sm:block text-left">
              <div className="text-sm font-semibold text-gray-800 leading-tight">{userProfile?.full_name || 'User'}</div>
              <div className={`text-[10px] font-semibold capitalize px-1.5 py-0.5 rounded-md inline-block ${roleBadge}`}>
                {userProfile?.role || 'viewer'}
              </div>
            </div>
            <ChevronDown size={13} className={`text-gray-400 transition-transform flex-shrink-0 ${dropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {/* Dropdown */}
          {dropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-52 bg-white border border-gray-100 rounded-2xl shadow-xl z-50 overflow-hidden animate-fade-in">
              {/* User info */}
              <div className="px-4 py-3 bg-gradient-to-br from-blue-50 to-slate-50 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full flex items-center justify-center">
                    <span className="text-white text-sm font-bold">{initial}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{userProfile?.full_name || 'User'}</p>
                    <p className="text-xs text-gray-400 truncate">{userProfile?.email}</p>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="p-1.5">
                {userProfile?.role === 'admin' && (
                  <button
                    onClick={() => { setDropdownOpen(false); navigate('/settings') }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-xl transition-colors"
                  >
                    <Settings size={15} className="text-gray-400" />
                    Settings
                  </button>
                )}
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-xl transition-colors font-medium"
                >
                  <LogOut size={15} />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default Header
