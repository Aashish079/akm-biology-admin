'use client';

import { useEffect, useState } from 'react';
import { getDashboardStats, DashboardStats } from '@/lib/api';
import Link from 'next/link';
import SuspiciousActivityAlert from './playback/SuspiciousActivity';

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const data = await getDashboardStats();
      setStats(data);
    } catch (err) {
      setError('Failed to load dashboard stats');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-500/10 border border-red-500 text-red-400 px-4 py-3 rounded-lg">
        {error}
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Students',
      value: stats?.totalStudents || 0,
      icon: '👥',
      color: 'bg-blue-500',
      href: '/dashboard/students',
    },
    {
      label: 'Pending Approvals',
      value: stats?.pendingApprovals || 0,
      icon: '⏳',
      color: 'bg-yellow-500',
      href: '/dashboard/students?status=pending',
    },
    {
      label: 'Approved Students',
      value: stats?.approvedStudents || 0,
      icon: '✅',
      color: 'bg-emerald-500',
      href: '/dashboard/students?status=approved',
    },
    {
      label: 'Rejected',
      value: stats?.rejectedStudents || 0,
      icon: '❌',
      color: 'bg-red-500',
      href: '/dashboard/students?status=rejected',
    },
  ];

  return (
    // Fills <main> exactly: header and stats on top, the alert takes the rest
    // and scrolls inside itself, so the page doesn't scroll at all.
    <div className="h-full flex flex-col">
      <div className="mb-4 shrink-0">
        <h1 className="text-3xl font-bold text-white">Dashboard</h1>
        <p className="text-gray-400 mt-2">Welcome to the AKM Biology Admin Panel</p>
      </div>

      {/* Stats + quick actions stay pinned while the alerts below scroll.
          -mx-8/px-8 stretch the background over <main>'s padding so scrolled
          content doesn't show through at the sides. */}
      <div className="sticky top-0 z-20 -mx-8 px-8 pt-4 pb-6 bg-gray-900 shrink-0">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
        {statCards.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="bg-gray-800 rounded-xl p-6 hover:bg-gray-750 transition group"
          >
            <div className="flex items-center justify-between mb-4">
              <span
                className={`w-12 h-12 ${stat.color} rounded-lg flex items-center justify-center text-2xl`}
              >
                {stat.icon}
              </span>
              <svg
                className="w-5 h-5 text-gray-500 group-hover:text-gray-300 transition"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </div>
            <p className="text-3xl font-bold text-white">{stat.value}</p>
            <p className="text-gray-400 text-sm mt-1">{stat.label}</p>
          </Link>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="bg-gray-800 rounded-xl p-6">
        <h2 className="text-xl font-semibold text-white mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/dashboard/students?status=pending"
            className="flex items-center gap-3 p-4 bg-gray-700 rounded-lg hover:bg-gray-600 transition"
          >
            <span className="text-2xl">📋</span>
            <div>
              <p className="text-white font-medium">Review Pending</p>
              <p className="text-gray-400 text-sm">
                {stats?.pendingApprovals || 0} awaiting review
              </p>
            </div>
          </Link>
          <Link
            href="/dashboard/students"
            className="flex items-center gap-3 p-4 bg-gray-700 rounded-lg hover:bg-gray-600 transition"
          >
            <span className="text-2xl">👥</span>
            <div>
              <p className="text-white font-medium">Manage Students</p>
              <p className="text-gray-400 text-sm">View all students</p>
            </div>
          </Link>
          <Link
            href="/dashboard/payments"
            className="flex items-center gap-3 p-4 bg-gray-700 rounded-lg hover:bg-gray-600 transition"
          >
            <span className="text-2xl">💳</span>
            <div>
              <p className="text-white font-medium">Payment Proofs</p>
              <p className="text-gray-400 text-sm">Review submissions</p>
            </div>
          </Link>
        </div>
      </div>
      </div>

      <SuspiciousActivityAlert className="flex-1" />
    </div>
  );
}
