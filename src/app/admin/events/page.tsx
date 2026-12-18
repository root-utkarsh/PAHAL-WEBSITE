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
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { CloudinaryImageUpload } from '@/components/admin/CloudinaryImageUpload';
import { EventGalleryManager } from '@/components/admin/EventGalleryManager';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  hasEventReportContent,
  MAX_ACADEMIC_YEAR_LENGTH,
  MAX_CLOSING_LINE_LENGTH,
  MAX_COMMUNITY_FOCUS_LENGTH,
  MAX_FOCUS_TAG_LENGTH,
  MAX_PARTICIPANTS_LABEL_LENGTH,
  MAX_PLACE_LENGTH,
  MAX_REPORT_SECTIONS,
  MAX_SECTION_BODY_LENGTH,
  MAX_SECTION_HEADING_LENGTH,
  MAX_TIME_RANGE_LENGTH,
  sanitizeEventReportPayload,
} from '@/lib/event-report';
import type { Event, EventReportSection } from '@/lib/types/database';

type EventFormState = {
  title: string;
  category: string;
  description: string;
  event_date: string;
  is_featured: boolean;
  accepting_volunteers: boolean;
  is_registration_open: boolean;
  max_capacity: string;
  image_url: string;
  place: string;
  focus_tag: string;
  community_focus: string;
  time_range: string;
  participants_count_label: string;
  academic_year: string;
  closing_line: string;
  report_sections: EventReportSection[];
};

const EMPTY_FORM: EventFormState = {
  title: '',
  category: 'sunday_visit',
  description: '',
  event_date: '',
  is_featured: false,
  accepting_volunteers: true,
  is_registration_open: true,
  max_capacity: '',
  image_url: '',
  place: '',
  focus_tag: '',
  community_focus: '',
  time_range: '',
  participants_count_label: '',
  academic_year: '',
  closing_line: '',
  report_sections: [],
};

export default function EventsAdminPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'report'>('details');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState<EventFormState>(EMPTY_FORM);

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
    setActiveTab('details');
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
        place: event.place || '',
        focus_tag: event.focus_tag || '',
        community_focus: event.community_focus || '',
        time_range: event.time_range || '',
        participants_count_label: event.participants_count_label || '',
        academic_year: event.academic_year || '',
        closing_line: event.closing_line || '',
        report_sections: Array.isArray(event.report_sections)
          ? event.report_sections.map((s) => ({ heading: s.heading, body: s.body }))
          : [],
      });
    } else {
      setEditingId(null);
      setFormData({ ...EMPTY_FORM, report_sections: [] });
    }
    setIsDialogOpen(true);
  };

  const handleAddSection = () => {
    if (formData.report_sections.length >= MAX_REPORT_SECTIONS) return;
    setFormData((prev) => ({
      ...prev,
      report_sections: [...prev.report_sections, { heading: '', body: '' }],
    }));
  };

  const handleUpdateSection = (
    index: number,
    field: keyof EventReportSection,
    value: string
  ) => {
    setFormData((prev) => ({
      ...prev,
      report_sections: prev.report_sections.map((sec, idx) =>
        idx === index ? { ...sec, [field]: value } : sec
      ),
    }));
  };

  const handleMoveSection = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= formData.report_sections.length) return;
    setFormData((prev) => {
      const next = [...prev.report_sections];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return { ...prev, report_sections: next };
    });
  };

  const handleRemoveSection = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      report_sections: prev.report_sections.filter((_, idx) => idx !== index),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.title.trim() || !formData.event_date.trim()) {
      setActiveTab('details');
      setFormError('Title and event date are required.');
      return;
    }

    let parsedCapacity: number | null = null;
    if (formData.max_capacity.trim() !== '') {
      const cap = Number(formData.max_capacity.trim());
      if (!Number.isInteger(cap) || cap <= 0) {
        setActiveTab('details');
        setFormError('Max Capacity must be a positive whole number or left blank for unlimited.');
        return;
      }
      parsedCapacity = cap;
    }

    let sanitizedReport;
    try {
      sanitizedReport = sanitizeEventReportPayload({
        place: formData.place,
        focus_tag: formData.focus_tag,
        community_focus: formData.community_focus,
        time_range: formData.time_range,
        participants_count_label: formData.participants_count_label,
        academic_year: formData.academic_year,
        closing_line: formData.closing_line,
        report_sections: formData.report_sections,
      });
    } catch (err) {
      setActiveTab('report');
      setFormError(err instanceof Error ? err.message : 'Invalid event report details.');
      return;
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
      ...sanitizedReport,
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
            <form onSubmit={handleSubmit} noValidate className="space-y-4 pt-2">
              <Tabs
                value={activeTab}
                onValueChange={(val) => setActiveTab(val === 'report' ? 'report' : 'details')}
              >
                <TabsList className="w-full grid grid-cols-2">
                  <TabsTrigger value="details">Event details</TabsTrigger>
                  <TabsTrigger value="report">
                    Event report
                    {formData.report_sections.length > 0 && (
                      <span className="ml-1.5 rounded-full bg-[#880E4F]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#880E4F] dark:bg-[#FF8DA1]/20 dark:text-[#FF8DA1]">
                        {formData.report_sections.length}
                      </span>
                    )}
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="details" className="space-y-4 pt-3">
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
                    <Label htmlFor="description">Description / Summary</Label>
                    <Textarea
                      id="description"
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
                    <p className="rounded-lg border border-dashed border-[#FF8DA1]/40 bg-[#FFF0F5]/40 px-3 py-2.5 text-xs text-[#880E4F]/80 dark:bg-stone-900 dark:text-[#FF8DA1]">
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
                </TabsContent>

                <TabsContent value="report" className="space-y-4 pt-3">
                  <p className="text-xs text-muted-foreground">
                    Optional structured report shown on the public event page. Plain text only (raw HTML is rejected).
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="report-place">Place / Location</Label>
                      <Input
                        id="report-place"
                        maxLength={MAX_PLACE_LENGTH}
                        placeholder="e.g. Quantum University"
                        value={formData.place}
                        onChange={(e) => setFormData({ ...formData, place: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="report-time-range">Time Range</Label>
                      <Input
                        id="report-time-range"
                        maxLength={MAX_TIME_RANGE_LENGTH}
                        placeholder="e.g. 09:00 AM - 02:30 PM"
                        value={formData.time_range}
                        onChange={(e) => setFormData({ ...formData, time_range: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="report-participants">Participants Label</Label>
                      <Input
                        id="report-participants"
                        maxLength={MAX_PARTICIPANTS_LABEL_LENGTH}
                        placeholder="e.g. 65+ or 200+ students"
                        value={formData.participants_count_label}
                        onChange={(e) =>
                          setFormData({ ...formData, participants_count_label: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="report-academic-year">Academic Year</Label>
                      <Input
                        id="report-academic-year"
                        maxLength={MAX_ACADEMIC_YEAR_LENGTH}
                        placeholder="e.g. 2026-27"
                        value={formData.academic_year}
                        onChange={(e) => setFormData({ ...formData, academic_year: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="report-focus-tag">Focus Tag</Label>
                    <Input
                      id="report-focus-tag"
                      maxLength={MAX_FOCUS_TAG_LENGTH}
                      placeholder="e.g. Environmental Education & Sustainability"
                      value={formData.focus_tag}
                      onChange={(e) => setFormData({ ...formData, focus_tag: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="report-community-focus">Community Focus</Label>
                    <Input
                      id="report-community-focus"
                      maxLength={MAX_COMMUNITY_FOCUS_LENGTH}
                      placeholder="e.g. Health, Hygiene, Rural Sanitation and Community Awareness"
                      value={formData.community_focus}
                      onChange={(e) => setFormData({ ...formData, community_focus: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="report-closing-line">Closing Line</Label>
                    <Textarea
                      id="report-closing-line"
                      rows={2}
                      maxLength={MAX_CLOSING_LINE_LENGTH}
                      placeholder="Optional concluding takeaway shown at the end of the report"
                      value={formData.closing_line}
                      onChange={(e) => setFormData({ ...formData, closing_line: e.target.value })}
                    />
                  </div>

                  <div className="space-y-3 pt-2 border-t border-[#FF8DA1]/20">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#880E4F] dark:text-[#FF8DA1]">
                          Report Sections ({formData.report_sections.length}/{MAX_REPORT_SECTIONS})
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Displayed in order on the event page.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddSection}
                        disabled={formData.report_sections.length >= MAX_REPORT_SECTIONS}
                      >
                        <Plus className="w-4 h-4 mr-1" aria-hidden="true" />
                        Add Section
                      </Button>
                    </div>

                    {formData.report_sections.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-[#FF8DA1]/40 px-3 py-4 text-center text-xs text-muted-foreground">
                        No report sections added yet. Click &ldquo;Add Section&rdquo; to add one.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {formData.report_sections.map((section, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-[#FF8DA1]/30 bg-[#FFF0F5]/30 dark:bg-stone-900/60 p-3 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#880E4F] dark:text-[#FF8DA1]">
                                Section #{idx + 1}
                              </span>
                              <div className="flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleMoveSection(idx, -1)}
                                  disabled={idx === 0}
                                  aria-label={`Move section ${idx + 1} up`}
                                >
                                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleMoveSection(idx, 1)}
                                  disabled={idx === formData.report_sections.length - 1}
                                  aria-label={`Move section ${idx + 1} down`}
                                >
                                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleRemoveSection(idx)}
                                  aria-label={`Remove section ${idx + 1}`}
                                  className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </Button>
                              </div>
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor={`section-heading-${idx}`}>Heading</Label>
                              <Input
                                id={`section-heading-${idx}`}
                                maxLength={MAX_SECTION_HEADING_LENGTH}
                                placeholder="e.g. Activities & Proceedings"
                                value={section.heading}
                                onChange={(e) =>
                                  handleUpdateSection(idx, 'heading', e.target.value)
                                }
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor={`section-body-${idx}`}>Body</Label>
                              <Textarea
                                id={`section-body-${idx}`}
                                rows={3}
                                maxLength={MAX_SECTION_BODY_LENGTH}
                                placeholder="Write plain text details for this section..."
                                value={section.body}
                                onChange={(e) =>
                                  handleUpdateSection(idx, 'body', e.target.value)
                                }
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </TabsContent>
              </Tabs>

              {formError && (
                <p role="alert" className="text-sm text-red-600 bg-red-50 dark:bg-red-950/40 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-md px-3 py-2">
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
                    <td className="px-6 py-4 font-medium">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span>{event.title}</span>
                        {hasEventReportContent(event) && (
                          <Badge variant="outline" className="text-[11px] bg-emerald-50 text-emerald-800 border-emerald-200">
                            Report
                          </Badge>
                        )}
                      </div>
                    </td>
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
