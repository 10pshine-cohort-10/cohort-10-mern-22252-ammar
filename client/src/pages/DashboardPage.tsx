import React, { useEffect, useMemo, useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Search,
  Plus,
  Bell,
  FileText,
  Pin,
  Archive,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { useAuthStore } from "@/stores/authStore";
import { notesService } from "@/services/notes/notesService";
import type { Note, NoteStats } from "@/types";

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const filterQuery = searchParams.get("filter");

  const { user } = useAuthStore();
  const [chartNotes, setChartNotes] = useState<Note[]>([]);
  const [stats, setStats] = useState<NoteStats>({ total: 0, pinned: 0, archived: 0 });
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const latestRequestId = useRef(0);

  const searchRef = useRef(debouncedSearch);
  const filterQueryRef = useRef(filterQuery);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timeoutId);
  }, [search]);

  useEffect(() => {
    searchRef.current = debouncedSearch;
  }, [debouncedSearch]);

  useEffect(() => {
    filterQueryRef.current = filterQuery;
  }, [filterQuery]);

  const fetchNotes = async () => {
    const requestId = ++latestRequestId.current;
    try {
      const currentFilter = filterQueryRef.current;
      const isPinned = currentFilter === "pinned" ? true : undefined;
      const isArchived = currentFilter === "archived" ? true : false;
      const res = await notesService.getNotes({
        isPinned,
        isArchived,
        search: searchRef.current.trim() || undefined,
      });

      if (requestId !== latestRequestId.current) return;

      if (res.success && res.data) {
        setStats(res.data.stats);
      }
    } catch (err) {
      if (requestId !== latestRequestId.current) return;
      console.error("Failed to load notes", err);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, [filterQuery, debouncedSearch]);

  // Build the chart from notes saved for this user during the last seven days.
  const chartData = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const toDateKey = (date: Date) =>
      [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-");

    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - 6 + index);
      return {
        key: toDateKey(date),
        day: date.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      };
    });

    const notesByDay = new Map<string, number>();
    days.forEach(({ key }) => notesByDay.set(key, 0));

    chartNotes.forEach((note) => {
      const createdAt = new Date(note.createdAt);
      if (Number.isNaN(createdAt.getTime())) return;

      const key = toDateKey(createdAt);
      if (notesByDay.has(key)) {
        notesByDay.set(key, (notesByDay.get(key) ?? 0) + 1);
      }
    });

    return days.map(({ key, day }) => ({
      day,
      notes: notesByDay.get(key) ?? 0,
    }));
  }, [chartNotes]);

  useEffect(() => {
    let isMounted = true;
    let latestChartRequestId = 0;

    const refreshChartNotes = async () => {
      const requestId = ++latestChartRequestId;
      try {
        const res = await notesService.getNotes();
        if (isMounted && requestId === latestChartRequestId && res.success && res.data) {
          setChartNotes(res.data.notes);
        }
      } catch (err) {
        if (isMounted && requestId === latestChartRequestId) {
          console.error("Failed to refresh chart notes", err);
        }
      }
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshChartNotes();
      }
    };

    void refreshChartNotes();
    const intervalId = window.setInterval(refreshWhenVisible, 30_000);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  return (
    <div className="flex min-h-screen bg-[#f8fafc] font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Sidebar */}
      <AppSidebar
        activeTab={
          filterQuery === "pinned"
            ? "pinned"
            : filterQuery === "archived"
              ? "archived"
              : "dashboard"
        }
      />

      {/* Main Content Area */}
      <main className="flex-1 p-8 overflow-y-auto">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between gap-4 mb-8">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your notes..."
              className="w-full pl-11 pr-4 py-2.5 bg-white rounded-2xl border border-slate-200/80 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2c62b0]/20 focus:border-[#2c62b0] transition-all shadow-sm"
            />
          </div>

          {/* Right Header Action Controls */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/editor")}
              className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#0a2647] hover:bg-[#081e38] text-white text-sm font-semibold shadow-md shadow-[#0a2647]/20 active:scale-[0.98] transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>New Note</span>
            </button>

            <button
              type="button"
              className="w-10 h-10 rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-slate-700 shadow-sm transition-colors"
            >
              <Bell className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Welcome Section */}
        <section className="relative isolate mb-8 overflow-hidden rounded-[2rem] bg-[#0a2647] px-6 py-7 text-white shadow-xl shadow-[#0a2647]/10 sm:px-8 sm:py-8">
          <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
            <div className="absolute -right-12 -top-24 h-64 w-64 rounded-full bg-[#2c62b0]/35 blur-3xl" />
            <div className="absolute bottom-[-7rem] left-[36%] h-48 w-48 rounded-full bg-[#66c7c2]/15 blur-3xl" />
          </div>

          <div className="relative flex min-h-[170px] items-center justify-between gap-4 sm:min-h-[196px]">
            <div className="max-w-xl">
              <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-blue-100">
                <span className="h-1.5 w-1.5 rounded-full bg-[#66c7c2]" />
                Your space, at a glance
              </span>
              <h1 className="flex flex-wrap items-center gap-2 text-xl font-extrabold tracking-tight sm:text-3xl">
                <span>Good Morning, {user?.name?.split(" ")[0] || "Ammar"}!</span>
              </h1>
              <p className="mt-2 text-sm font-medium text-blue-100/75 sm:text-base">
                A little room for every thought, plan, and next big idea.
              </p>
            </div>

            <svg
              aria-hidden="true"
              viewBox="0 0 300 220"
              className="hidden h-44 w-56 shrink-0 sm:block sm:h-48 sm:w-64 lg:w-72"
              fill="none"
            >
              <circle cx="224" cy="43" r="4" fill="#66c7c2" />
              <circle cx="72" cy="173" r="3" fill="#f7c873" />
              <path d="M232 87l4 8 8 4-8 4-4 8-4-8-8-4 8-4 4-8z" fill="#f7c873" />
              <path d="M46 72l3 6 6 3-6 3-3 6-3-6-6-3 6-3 3-6z" fill="#66c7c2" />
              <g transform="rotate(-7 160 112)">
                <rect x="92" y="27" width="142" height="174" rx="18" fill="#0b1e34" fillOpacity=".3" />
                <rect x="87" y="20" width="142" height="174" rx="18" fill="#f8fbff" />
                <rect x="108" y="42" width="34" height="34" rx="11" fill="#e5eefb" />
                <path d="M119 59l7 7 14-16" stroke="#2c62b0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="153" y="47" width="54" height="7" rx="3.5" fill="#0a2647" fillOpacity=".82" />
                <rect x="153" y="61" width="38" height="5" rx="2.5" fill="#9db2cc" />
                <rect x="108" y="94" width="99" height="6" rx="3" fill="#d9e3f0" />
                <rect x="108" y="110" width="83" height="6" rx="3" fill="#d9e3f0" />
                <rect x="108" y="126" width="96" height="6" rx="3" fill="#d9e3f0" />
                <rect x="108" y="151" width="73" height="22" rx="11" fill="#e5f5f3" />
                <circle cx="121" cy="162" r="4" fill="#44a89f" />
                <rect x="132" y="159" width="39" height="5" rx="2.5" fill="#44a89f" fillOpacity=".8" />
              </g>
              <g transform="rotate(8 79 137)">
                <rect x="28" y="112" width="85" height="67" rx="13" fill="#f7c873" />
                <rect x="42" y="130" width="53" height="6" rx="3" fill="#805d25" fillOpacity=".75" />
                <rect x="42" y="144" width="39" height="5" rx="2.5" fill="#805d25" fillOpacity=".38" />
                <rect x="42" y="157" width="47" height="5" rx="2.5" fill="#805d25" fillOpacity=".38" />
              </g>
            </svg>
          </div>
        </section>
        {/* Interactive Analytics Chart and Metrics */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-10">
          {/* Recharts Analytics Card */}
          <div className="lg:col-span-3 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  Notes Created in the Last 7 Days
                </h3>
                <p className="text-xs text-slate-400">
                  Live counts from your notes, refreshed every 30 seconds
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#e8f0fa] text-[#2c62b0]">
                Live Data
              </span>
            </div>

            <div className="h-44 w-full pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="notesGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2c62b0" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#2c62b0" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0a2647",
                      borderRadius: "12px",
                      border: "none",
                      color: "#fff",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="notes"
                    stroke="#2c62b0"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#notesGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Quick Metrics Column */}
          <div className="space-y-3 flex flex-col justify-between">
            {/* Total Notes */}
            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#e8f0fa] text-[#0a2647] flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-slate-800">
                  {stats.total}
                </div>
                <div className="text-xs text-slate-400 font-medium">Total Notes</div>
              </div>
            </div>

            {/* Pinned Notes */}
            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center">
                <Pin className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-slate-800">
                  {stats.pinned}
                </div>
                <div className="text-xs text-slate-400 font-medium">Pinned</div>
              </div>
            </div>

            {/* Archived Notes */}
            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Archive className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-slate-800">
                  {stats.archived}
                </div>
                <div className="text-xs text-slate-400 font-medium">Archived</div>
              </div>
            </div>
          </div>
        </div>

      </main>
    </div>
  );
};
