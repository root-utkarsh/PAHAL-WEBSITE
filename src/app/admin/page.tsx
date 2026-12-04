'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createClient } from '@/lib/supabase/client';
import { Calendar, Users, Award, MessageSquare, CalendarHeart, HeartHandshake } from 'lucide-react';

export default function AdminDashboard() {
  const [stats, setStats] = useState({
    events: 0,
    team: 0,
    achievements: 0,
    submissions: 0,
    pendingSubmissions: 0,
    eventVolunteers: 0,
    causes: 0,
  });
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    async function fetchStats() {
      try {
        const [
          { count: eventsCount },
          { count: teamCount },
          { count: achievementsCount },
          { count: submissionsCount },
          { count: pendingCount },
          { count: eventVolunteersCount },
          { count: causesCount }
        ] = await Promise.all([
          supabase.from('events').select('*', { count: 'exact', head: true }),
          supabase.from('team_members').select('*', { count: 'exact', head: true }),
          supabase.from('achievements').select('*', { count: 'exact', head: true }),
          supabase.from('submissions').select('*', { count: 'exact', head: true }),
          supabase.from('submissions').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
          supabase.from('event_volunteers').select('*', { count: 'exact', head: true }),
          supabase.from('causes').select('*', { count: 'exact', head: true }).eq('is_active', true)
        ]);

        setStats({
          events: eventsCount || 0,
          team: teamCount || 0,
          achievements: achievementsCount || 0,
          submissions: submissionsCount || 0,
          pendingSubmissions: pendingCount || 0,
          eventVolunteers: eventVolunteersCount || 0,
          causes: causesCount || 0,
        });
      } catch (error) {
        console.error('Error fetching stats:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchStats();
  }, []);

  const statCards = [
    { title: 'Total Events', value: stats.events, icon: Calendar, color: 'text-blue-600' },
    { title: 'Team Members', value: stats.team, icon: Users, color: 'text-green-600' },
    { title: 'Achievements', value: stats.achievements, icon: Award, color: 'text-purple-600' },
    { 
      title: 'Total Submissions', 
      value: stats.submissions, 
      subtext: `${stats.pendingSubmissions} pending`,
      icon: MessageSquare, 
      color: 'text-orange-600' 
    },
    {
      title: 'Event Volunteers',
      value: stats.eventVolunteers,
      icon: CalendarHeart,
      color: 'text-pink-600'
    },
    {
      title: 'Active Causes',
      value: stats.causes,
      icon: HeartHandshake,
      color: 'text-rose-600'
    },
  ];

  if (loading) {
    return <div role="status" aria-live="polite" className="p-8 text-center">Loading dashboard...</div>;
  }

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-heading font-bold text-[#880E4F]">Dashboard Overview</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <Card key={index} className="border-[#FF8DA1]/30 shadow-sm bg-white rounded-2xl overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between pb-2 bg-[#FFF0F5]/50">
                <CardTitle className="text-sm font-medium text-gray-600">
                  {stat.title}
                </CardTitle>
                <Icon className={`w-5 h-5 ${stat.color}`} aria-hidden="true" />
              </CardHeader>
              <CardContent className="pt-4">
                <div className="text-3xl font-bold text-[#880E4F]">{stat.value}</div>
                {stat.subtext && (
                  <p className="text-xs text-orange-600 font-medium mt-1">
                    {stat.subtext}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
