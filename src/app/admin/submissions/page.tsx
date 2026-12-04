'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { downloadCSV } from '@/lib/csv';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Download, Eye, Users, Star, Package, CalendarHeart, HeartHandshake } from 'lucide-react';

type SubmissionRow = Record<string, unknown> & {
  id: string;
  name: string;
  email: string | null;
  qid?: string | null;
  course_or_qid?: string | null;
  status: string;
  created_at: string;
  submission_type?: string;
  type?: string;
  phone?: string | null;
  department?: string | null;
  rating?: number | null;
  resource_type?: string | null;
  cause_title?: string | null;
  pledge_quantity?: number | null;
  message_content?: string | null;
  message?: string | null;
};

type EventVolunteerRow = Record<string, unknown> & {
  id: string;
  name: string;
  email: string;
  qid?: string | null;
  phone: string | null;
  event_name: string;
  message: string | null;
  status: string;
  created_at: string;
};

// ─── STATUS BADGE ────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'pending':
      return <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-100">Pending</Badge>;
    case 'reviewed':
      return <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">Reviewed</Badge>;
    case 'approved':
      return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Approved</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

// ─── GENERIC TABLE ───────────────────────────────────────────
function DataTable({
  columns,
  data,
  loading,
  onUpdateStatus,
  onView,
  emptyMessage,
}: {
  columns: { key: string; label: string; render?: (row: Record<string, unknown>) => React.ReactNode }[];
  data: Record<string, unknown>[];
  loading: boolean;
  onUpdateStatus: (id: string, status: string) => void;
  onView: (row: Record<string, unknown>) => void;
  emptyMessage?: string;
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-[#FF8DA1]/30 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#FFF0F5] text-[#880E4F] font-semibold">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className="px-6 py-4">{col.label}</th>
              ))}
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length + 2} className="px-6 py-8 text-center text-gray-500">
                  Loading...
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 2} className="px-6 py-8 text-center text-gray-500">
                  {emptyMessage || 'No data found.'}
                </td>
              </tr>
            ) : (
              data.map((row) => (
                <tr key={row.id as string} className="border-b border-gray-100 hover:bg-gray-50">
                  {columns.map((col) => (
                    <td key={col.key} className="px-6 py-4">
                      {col.render ? col.render(row) : String(row[col.key] ?? '—')}
                    </td>
                  ))}
                  <td className="px-6 py-4">
                    <StatusBadge status={row.status as string} />
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end items-center space-x-2">
                      <Select
                        value={row.status as string}
                        onValueChange={(val) => {
                          if (val) onUpdateStatus(String(row.id), val);
                        }}
                      >
                        <SelectTrigger aria-label={`Status for ${String(row.name)}`} className="w-[120px] h-8 text-xs">
                          <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="reviewed">Reviewed</SelectItem>
                          <SelectItem value="approved">Approved</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button variant="outline" size="sm" aria-label={`View submission from ${String(row.name)}`} onClick={() => onView(row)}>
                        <Eye className="w-3 h-3 mr-1" aria-hidden="true" /> View
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── MAIN PAGE ───────────────────────────────────────────────
export default function SubmissionsAdminPage() {
  const [volunteers, setVolunteers] = useState<SubmissionRow[]>([]);
  const [reviews, setReviews] = useState<SubmissionRow[]>([]);
  const [resources, setResources] = useState<SubmissionRow[]>([]);
  const [causePledges, setCausePledges] = useState<SubmissionRow[]>([]);
  const [eventVolunteers, setEventVolunteers] = useState<EventVolunteerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedItem, setSelectedItem] = useState<Record<string, unknown> | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const supabase = createClient();

  const fetchAll = useCallback(async () => {
    setLoading(true);

    const [subsResult, evResult] = await Promise.all([
      supabase
        .from('submissions')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('event_volunteers')
        .select('*')
        .order('created_at', { ascending: false }),
    ]);

    const subs = (subsResult.data || []) as SubmissionRow[];
    setVolunteers(subs.filter((s) => s.submission_type === 'volunteer' || s.type === 'volunteer'));
    setReviews(subs.filter((s) => s.submission_type === 'review' || s.type === 'review'));
    setResources(subs.filter((s) => s.submission_type === 'resource' || s.type === 'resource'));
    setCausePledges(subs.filter((s) => s.submission_type === 'cause_pledge' || s.type === 'cause_pledge'));
    setEventVolunteers((evResult.data || []) as EventVolunteerRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleUpdateSubmissionStatus = async (id: string, newStatus: string) => {
    await supabase.from('submissions').update({ status: newStatus }).eq('id', id);
    fetchAll();
  };

  const handleUpdateEventVolunteerStatus = async (id: string, newStatus: string) => {
    await supabase.from('event_volunteers').update({ status: newStatus }).eq('id', id);
    fetchAll();
  };

  const openDetail = (row: Record<string, unknown>) => {
    setSelectedItem(row);
    setIsDialogOpen(true);
  };

  // ─── Column definitions per tab ─────────────────
  const volunteerCols = [
    {
      key: 'name',
      label: 'Name / Email',
      render: (row: Record<string, unknown>) => (
        <div>
          <div className="font-medium">{row.name as string}</div>
          <div className="text-gray-500 text-xs">{row.email as string}</div>
        </div>
      ),
    },
    {
      key: 'qid',
      label: 'Q-ID',
      render: (row: Record<string, unknown>) =>
        row.qid ? (
          <span className="font-mono text-xs font-semibold bg-[#FFF0F5] px-2 py-0.5 rounded text-[#880E4F]">
            {String(row.qid)}
          </span>
        ) : (
          '—'
        ),
    },
    { key: 'phone', label: 'Phone' },
    { key: 'department', label: 'Department' },
    {
      key: 'created_at',
      label: 'Date',
      render: (row: Record<string, unknown>) =>
        new Date(row.created_at as string).toLocaleDateString(),
    },
  ];

  const reviewCols = [
    {
      key: 'name',
      label: 'Name / Email',
      render: (row: Record<string, unknown>) => (
        <div>
          <div className="font-medium">{row.name as string}</div>
          <div className="text-gray-500 text-xs">{row.email as string}</div>
        </div>
      ),
    },
    {
      key: 'qid',
      label: 'Q-ID',
      render: (row: Record<string, unknown>) =>
        row.qid ? (
          <span className="font-mono text-xs font-semibold bg-[#FFF0F5] px-2 py-0.5 rounded text-[#880E4F]">
            {String(row.qid)}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'rating',
      label: 'Rating',
      render: (row: Record<string, unknown>) =>
        row.rating ? `⭐ ${row.rating}/5` : '—',
    },
    {
      key: 'created_at',
      label: 'Date',
      render: (row: Record<string, unknown>) =>
        new Date(row.created_at as string).toLocaleDateString(),
    },
  ];

  const resourceCols = [
    {
      key: 'name',
      label: 'Name / Email',
      render: (row: Record<string, unknown>) => (
        <div>
          <div className="font-medium">{row.name as string}</div>
          <div className="text-gray-500 text-xs">{row.email as string}</div>
        </div>
      ),
    },
    {
      key: 'qid',
      label: 'Q-ID',
      render: (row: Record<string, unknown>) =>
        row.qid ? (
          <span className="font-mono text-xs font-semibold bg-[#FFF0F5] px-2 py-0.5 rounded text-[#880E4F]">
            {String(row.qid)}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'resource_type',
      label: 'Resource Type',
      render: (row: Record<string, unknown>) => (
        <Badge variant="outline" className="capitalize">
          {(row.resource_type as string) || '—'}
        </Badge>
      ),
    },
    {
      key: 'created_at',
      label: 'Date',
      render: (row: Record<string, unknown>) =>
        new Date(row.created_at as string).toLocaleDateString(),
    },
  ];

  const eventVolunteerCols = [
    {
      key: 'name',
      label: 'Name / Email',
      render: (row: Record<string, unknown>) => (
        <div>
          <div className="font-medium">{row.name as string}</div>
          <div className="text-gray-500 text-xs">{row.email as string}</div>
        </div>
      ),
    },
    {
      key: 'qid',
      label: 'Q-ID',
      render: (row: Record<string, unknown>) =>
        row.qid ? (
          <span className="font-mono text-xs font-semibold bg-[#FFF0F5] px-2 py-0.5 rounded text-[#880E4F]">
            {String(row.qid)}
          </span>
        ) : (
          '—'
        ),
    },
    { key: 'phone', label: 'Phone' },
    {
      key: 'event_name',
      label: 'Event',
      render: (row: Record<string, unknown>) => (
        <Badge className="bg-[#FFF0F5] text-[#880E4F] hover:bg-[#FFF0F5]">
          {row.event_name as string}
        </Badge>
      ),
    },
    {
      key: 'created_at',
      label: 'Date',
      render: (row: Record<string, unknown>) =>
        new Date(row.created_at as string).toLocaleDateString(),
    },
  ];

  const causePledgeCols = [
    {
      key: 'name',
      label: 'Name / Phone',
      render: (row: Record<string, unknown>) => (
        <div>
          <div className="font-medium">{row.name as string}</div>
          <div className="text-gray-500 text-xs">{(row.phone as string) || (row.email as string) || '—'}</div>
        </div>
      ),
    },
    {
      key: 'cause_title',
      label: 'Cause',
      render: (row: Record<string, unknown>) => (
        <Badge className="bg-[#FFF0F5] text-[#880E4F] hover:bg-[#FFF0F5]">
          {(row.cause_title as string) || 'Cause Drive'}
        </Badge>
      ),
    },
    {
      key: 'pledge_quantity',
      label: 'Qty',
      render: (row: Record<string, unknown>) =>
        row.pledge_quantity ? (
          <span className="font-semibold text-[#880E4F]">{String(row.pledge_quantity)}</span>
        ) : (
          '—'
        ),
    },
    {
      key: 'course_or_qid',
      label: 'Course / Q-ID',
      render: (row: Record<string, unknown>) =>
        row.course_or_qid || row.qid ? (
          <span className="font-mono text-xs bg-[#FFF0F5] px-2 py-0.5 rounded text-[#880E4F]">
            {String(row.course_or_qid || row.qid)}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'created_at',
      label: 'Date',
      render: (row: Record<string, unknown>) =>
        new Date(row.created_at as string).toLocaleDateString(),
    },
  ];

  // ─── Tab header helper ──────────────────────────
  const TabHeader = ({
    title,
    count,
    csvData,
    csvFilename,
  }: {
    title: string;
    count: number;
    csvData: Record<string, unknown>[];
    csvFilename: string;
  }) => (
    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
      <div>
        <h3 className="text-xl font-bold text-[#880E4F]">{title}</h3>
        <p className="text-sm text-gray-500">{count} submission{count !== 1 ? 's' : ''}</p>
      </div>
      <Button
        variant="outline"
        size="sm"
        disabled={csvData.length === 0}
        className="border-[#880E4F]/30 text-[#880E4F] hover:bg-[#FFF0F5]"
        onClick={() => downloadCSV(csvData, csvFilename)}
      >
        <Download className="w-4 h-4 mr-2" aria-hidden="true" />
        Download CSV
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-heading font-bold text-[#880E4F]">Submissions & Inquiries</h2>

      <Tabs defaultValue="volunteers" className="w-full">
        <TabsList className="bg-white border border-[#FF8DA1]/30 rounded-xl p-1 gap-1 flex flex-wrap">
          <TabsTrigger value="volunteers" className="rounded-lg data-[state=active]:bg-[#880E4F] data-[state=active]:text-white gap-1.5">
            <Users className="w-4 h-4" aria-hidden="true" /> Volunteers
            <Badge className="bg-[#FF8DA1]/20 text-[#880E4F] text-xs ml-1 hover:bg-[#FF8DA1]/20">{volunteers.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="reviews" className="rounded-lg data-[state=active]:bg-[#880E4F] data-[state=active]:text-white gap-1.5">
            <Star className="w-4 h-4" aria-hidden="true" /> Reviews
            <Badge className="bg-[#FF8DA1]/20 text-[#880E4F] text-xs ml-1 hover:bg-[#FF8DA1]/20">{reviews.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="resources" className="rounded-lg data-[state=active]:bg-[#880E4F] data-[state=active]:text-white gap-1.5">
            <Package className="w-4 h-4" aria-hidden="true" /> Resource Drive
            <Badge className="bg-[#FF8DA1]/20 text-[#880E4F] text-xs ml-1 hover:bg-[#FF8DA1]/20">{resources.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="cause-pledges" className="rounded-lg data-[state=active]:bg-[#880E4F] data-[state=active]:text-white gap-1.5">
            <HeartHandshake className="w-4 h-4" aria-hidden="true" /> Cause Pledges
            <Badge className="bg-[#FF8DA1]/20 text-[#880E4F] text-xs ml-1 hover:bg-[#FF8DA1]/20">{causePledges.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="event-volunteers" className="rounded-lg data-[state=active]:bg-[#880E4F] data-[state=active]:text-white gap-1.5">
            <CalendarHeart className="w-4 h-4" aria-hidden="true" /> Event Volunteers
            <Badge className="bg-[#FF8DA1]/20 text-[#880E4F] text-xs ml-1 hover:bg-[#FF8DA1]/20">{eventVolunteers.length}</Badge>
          </TabsTrigger>
        </TabsList>

        {/* Volunteers */}
        <TabsContent value="volunteers" className="mt-6">
          <TabHeader title="Volunteer Applications" count={volunteers.length} csvData={volunteers} csvFilename="pahal-volunteer-applications" />
          <DataTable columns={volunteerCols} data={volunteers} loading={loading} onUpdateStatus={handleUpdateSubmissionStatus} onView={openDetail} emptyMessage="No volunteer applications yet." />
        </TabsContent>

        {/* Reviews */}
        <TabsContent value="reviews" className="mt-6">
          <TabHeader title="Reviews" count={reviews.length} csvData={reviews} csvFilename="pahal-reviews" />
          <DataTable columns={reviewCols} data={reviews} loading={loading} onUpdateStatus={handleUpdateSubmissionStatus} onView={openDetail} emptyMessage="No reviews submitted yet." />
        </TabsContent>

        {/* Resource Drive */}
        <TabsContent value="resources" className="mt-6">
          <TabHeader title="Resource Drive Pledges" count={resources.length} csvData={resources} csvFilename="pahal-resource-drive" />
          <DataTable columns={resourceCols} data={resources} loading={loading} onUpdateStatus={handleUpdateSubmissionStatus} onView={openDetail} emptyMessage="No resource drive pledges yet." />
        </TabsContent>

        {/* Cause Pledges */}
        <TabsContent value="cause-pledges" className="mt-6">
          <TabHeader title="Adopt a Cause Pledges" count={causePledges.length} csvData={causePledges} csvFilename="pahal-cause-pledges" />
          <DataTable columns={causePledgeCols} data={causePledges} loading={loading} onUpdateStatus={handleUpdateSubmissionStatus} onView={openDetail} emptyMessage="No Adopt a Cause pledges yet." />
        </TabsContent>

        {/* Event Volunteers */}
        <TabsContent value="event-volunteers" className="mt-6">
          <TabHeader title="Event Volunteer Sign-ups" count={eventVolunteers.length} csvData={eventVolunteers} csvFilename="pahal-event-volunteers" />
          <DataTable columns={eventVolunteerCols} data={eventVolunteers} loading={loading} onUpdateStatus={handleUpdateEventVolunteerStatus} onView={openDetail} emptyMessage="No event volunteer sign-ups yet." />
        </TabsContent>
      </Tabs>

      {/* ─── DETAIL DIALOG ──────────────────────────── */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Submission Details</DialogTitle>
          </DialogHeader>
          {selectedItem && (
            <div className="space-y-4 pt-4 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="font-semibold text-gray-500 mb-1">Name</h4>
                  <p>{selectedItem.name as string}</p>
                </div>
                {Boolean(selectedItem.email) && (
                  <div>
                    <h4 className="font-semibold text-gray-500 mb-1">Email</h4>
                    <p>{String(selectedItem.email)}</p>
                  </div>
                )}
                {Boolean(selectedItem.course_or_qid || selectedItem.qid) && (
                  <div>
                    <h4 className="font-semibold text-gray-500 mb-1">Course / Q-ID</h4>
                    <p className="font-mono font-semibold text-[#880E4F]">
                      {String(selectedItem.course_or_qid || selectedItem.qid)}
                    </p>
                  </div>
                )}
                {Boolean(selectedItem.phone) && (
                  <div>
                    <h4 className="font-semibold text-gray-500 mb-1">Phone</h4>
                    <p>{String(selectedItem.phone)}</p>
                  </div>
                )}
                {Boolean(selectedItem.department) && (
                  <div>
                    <h4 className="font-semibold text-gray-500 mb-1">Department</h4>
                    <p className="capitalize">{String(selectedItem.department)}</p>
                  </div>
                )}
                {Boolean(selectedItem.rating) && (
                  <div>
                    <h4 className="font-semibold text-gray-500 mb-1">Rating</h4>
                    <p>⭐ {String(selectedItem.rating)}/5</p>
                  </div>
                )}
                {Boolean(selectedItem.resource_type) && (
                  <div>
                    <h4 className="font-semibold text-gray-500 mb-1">Resource Type</h4>
                    <p className="capitalize">{String(selectedItem.resource_type)}</p>
                  </div>
                )}
                {Boolean(selectedItem.cause_title) && (
                  <div>
                    <h4 className="font-semibold text-gray-500 mb-1">Cause</h4>
                    <p>{String(selectedItem.cause_title)}</p>
                  </div>
                )}
                {Boolean(selectedItem.pledge_quantity) && (
                  <div>
                    <h4 className="font-semibold text-gray-500 mb-1">Quantity Pledged</h4>
                    <p className="font-semibold text-[#880E4F]">{String(selectedItem.pledge_quantity)}</p>
                  </div>
                )}
                {Boolean(selectedItem.event_name) && (
                  <div>
                    <h4 className="font-semibold text-gray-500 mb-1">Event</h4>
                    <p>{String(selectedItem.event_name)}</p>
                  </div>
                )}
                <div>
                  <h4 className="font-semibold text-gray-500 mb-1">Type</h4>
                  <p className="capitalize">
                    {(selectedItem.submission_type as string)?.replace('_', ' ') ||
                      (selectedItem.event_name ? 'Event Volunteer' : '—')}
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-gray-500 mb-1">Date Submitted</h4>
                  <p>{new Date(selectedItem.created_at as string).toLocaleString()}</p>
                </div>
              </div>
              <div className="pt-2">
                <h4 className="font-semibold text-gray-500 mb-2">Message Content</h4>
                <div className="p-4 bg-gray-50 rounded-lg whitespace-pre-wrap border border-gray-100">
                  {(selectedItem.message_content as string) ||
                    (selectedItem.message as string) ||
                    'No message provided.'}
                </div>
              </div>
              <div className="flex justify-end pt-4">
                <Button
                  onClick={() => setIsDialogOpen(false)}
                  className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
