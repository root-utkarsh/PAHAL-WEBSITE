'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CloudinaryImageUpload } from '@/components/admin/CloudinaryImageUpload';
import { EventGalleryManager } from '@/components/admin/EventGalleryManager';
import type { Event } from '@/lib/types/database';

export default function EventsAdminPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    title: '',
    category: 'sunday_visit',
    description: '',
    event_date: '',
    is_featured: false,
    accepting_volunteers: true,
    is_registration_open: true,
    max_capacity: '',
    image_url: '',
  });

  const supabase = createClient();

  const fetchEvents = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('events')
      .select('*')
      .order('event_date', { ascending: false });

    if (data) setEvents(data as Event[]);
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from('events')
        .select('*')
        .order('event_date', { ascending: false });
      if (!cancelled) {
        if (data) setEvents(data as Event[]);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const handleOpenDialog = (event?: Event) => {
    setFormError('');
    if (event) {
      setEditingId(event.id);
      setFormData({
        title: event.title,
        category: event.category,
        description: event.description || '',
        event_date: event.event_date.split('T')[0],
        is_featured: event.is_featured,
        accepting_volunteers: event.accepting_volunteers !== false,
        is_registration_open: event.is_registration_open !== false,
        max_capacity: event.max_capacity ? String(event.max_capacity) : '',
        image_url: event.image_url || '',
      });
    } else {
      setEditingId(null);
      setFormData({
        title: '',
        category: 'sunday_visit',
        description: '',
        event_date: '',
        is_featured: false,
        accepting_volunteers: true,
        is_registration_open: true,
        max_capacity: '',
        image_url: '',
      });
    }
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    let parsedCapacity: number | null = null;
    if (formData.max_capacity.trim() !== '') {
      const cap = Number(formData.max_capacity.trim());
      if (!Number.isInteger(cap) || cap <= 0) {
        setFormError('Max Capacity must be a positive whole number or left blank for unlimited.');
        return;
      }
      parsedCapacity = cap;
    }

    setSaving(true);
    const payload = {
      ...(editingId ? { id: editingId } : {}),
      title: formData.title,
      category: formData.category,
      description: formData.description,
      event_date: formData.event_date,
      is_featured: formData.is_featured,
      accepting_volunteers: formData.accepting_volunteers,
      is_registration_open: formData.is_registration_open,
      max_capacity: parsedCapacity,
      image_url: formData.image_url,
    };

    const res = await fetch('/api/admin/events', {
      method: editingId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    setSaving(false);
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      setFormError(errData.error || 'Failed to save event.');
      return;
    }

    setIsDialogOpen(false);
    fetchEvents();
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this event?')) {
      const res = await fetch(`/api/admin/events?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchEvents();
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-heading font-bold text-[#880E4F]">Manage Events</h2>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger>
            <Button onClick={() => handleOpenDialog()} className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white">
              Add Event
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Event' : 'Create Event'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Select
                  value={formData.category}
                  onValueChange={(val) => setFormData({ ...formData, category: val ?? '' })}
                >
                  <SelectTrigger id="category">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sunday_visit">Sunday Visit</SelectItem>
                    <SelectItem value="mega_drive">Mega Event / Drive</SelectItem>
                    <SelectItem value="blood_donation">Blood Donation</SelectItem>
                    <SelectItem value="awareness_event">Awareness Session</SelectItem>
                    <SelectItem value="ankuran">Ankuran</SelectItem>
                    <SelectItem value="guest_lecture">Guest Lecture</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="date">Event Date</Label>
                <Input
                  id="date"
                  type="date"
                  required
                  value={formData.event_date}
                  onChange={(e) => setFormData({ ...formData, event_date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  required
                  rows={4}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
              <CloudinaryImageUpload
                id="image"
                folder="events"
                value={formData.image_url}
                onChange={(nextUrl) => setFormData({ ...formData, image_url: nextUrl })}
              />
              {editingId ? (
                <EventGalleryManager
                  eventId={editingId}
                  coverUrl={formData.image_url}
                  onCoverChange={(nextUrl) => {
                    setFormData((prev) => ({ ...prev, image_url: nextUrl }));
                    setEvents((prev) =>
                      prev.map((ev) =>
                        ev.id === editingId ? { ...ev, image_url: nextUrl } : ev
                      )
                    );
                  }}
                />
              ) : (
                <p className="rounded-lg border border-dashed border-[#FF8DA1]/40 bg-[#FFF0F5]/40 px-3 py-2.5 text-xs text-[#880E4F]/80">
                  Save the event first to add a gallery.
                </p>
              )}
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="featured"
                  checked={formData.is_featured}
                  onChange={(e) => setFormData({ ...formData, is_featured: e.target.checked })}
                  className="w-4 h-4 rounded border-gray-300 text-[#880E4F] focus:ring-[#FF8DA1]"
                />
                <Label htmlFor="featured" className="cursor-pointer">Featured Event</Label>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="accepting_volunteers"
                  checked={formData.accepting_volunteers}
                  onChange={(e) => setFormData({ ...formData, accepting_volunteers: e.target.checked })}
                  className="w-4 h-4 rounded border-gray-300 text-[#880E4F] focus:ring-[#FF8DA1]"
                />
                <Label htmlFor="accepting_volunteers" className="cursor-pointer">
                  Open for Event Volunteer Sign-ups (starts public form)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="is_registration_open"
                  checked={formData.is_registration_open}
                  onChange={(e) => setFormData({ ...formData, is_registration_open: e.target.checked })}
                  className="w-4 h-4 rounded border-gray-300 text-[#880E4F] focus:ring-[#FF8DA1]"
                />
                <Label htmlFor="is_registration_open" className="cursor-pointer">
                  Open for Student Portal Registrations
                </Label>
              </div>
              <div className="space-y-2">
                <Label htmlFor="max_capacity">Max Capacity (leave blank for unlimited)</Label>
                <Input
                  id="max_capacity"
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={formData.max_capacity}
                  onChange={(e) => setFormData({ ...formData, max_capacity: e.target.value })}
                />
              </div>
              {formError && (
                <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {formError}
                </p>
              )}
              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving} className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white">
                  {saving ? 'Saving...' : 'Save'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-[#FF8DA1]/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FFF0F5] text-[#880E4F] font-semibold">
              <tr>
                <th className="px-6 py-4">Title</th>
                <th className="px-6 py-4">Category</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Featured</th>
                <th className="px-6 py-4">Volunteers</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">Loading events...</td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">No events found.</td>
                </tr>
              ) : (
                events.map((event) => (
                  <tr key={event.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium">{event.title}</td>
                    <td className="px-6 py-4">
                      <Badge variant="outline" className="bg-[#FFF0F5] text-[#880E4F] border-[#FF8DA1]">
                        {event.category.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">{new Date(event.event_date).toLocaleDateString()}</td>
                    <td className="px-6 py-4">
                      {event.is_featured ? (
                        <Badge className="bg-[#FF8DA1] text-[#880E4F]">Yes</Badge>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {event.accepting_volunteers !== false ? (
                        <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Open</Badge>
                      ) : (
                        <Badge variant="outline" className="text-gray-400">Closed</Badge>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <Button variant="outline" size="sm" aria-label={`Edit ${event.title}`} onClick={() => handleOpenDialog(event)}>
                        Edit
                      </Button>
                      <Button variant="destructive" size="sm" aria-label={`Delete ${event.title}`} onClick={() => handleDelete(event.id)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
