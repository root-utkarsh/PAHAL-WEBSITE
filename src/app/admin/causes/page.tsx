'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { Cause } from '@/lib/types/database';

export default function CausesAdminPage() {
  const [causes, setCauses] = useState<Cause[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    unit_label: '',
    target_count: 100,
    pledged_count: 0,
    is_active: true,
    display_order: 0,
  });

  const supabase = createClient();

  const fetchCauses = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('causes')
      .select('*')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (data) setCauses(data as Cause[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchCauses();
  }, []);

  const handleOpenDialog = (cause?: Cause) => {
    if (cause) {
      setEditingId(cause.id);
      setFormData({
        title: cause.title,
        description: cause.description || '',
        unit_label: cause.unit_label,
        target_count: cause.target_count,
        pledged_count: cause.pledged_count,
        is_active: cause.is_active,
        display_order: cause.display_order || 0,
      });
    } else {
      setEditingId(null);
      setFormData({
        title: '',
        description: '',
        unit_label: '',
        target_count: 100,
        pledged_count: 0,
        is_active: true,
        display_order: 0,
      });
    }
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      await supabase.from('causes').update(formData).eq('id', editingId);
    } else {
      await supabase.from('causes').insert([formData]);
    }
    setIsDialogOpen(false);
    fetchCauses();
  };

  const handleToggleActive = async (cause: Cause) => {
    await supabase
      .from('causes')
      .update({ is_active: !cause.is_active })
      .eq('id', cause.id);
    fetchCauses();
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this cause?')) {
      await supabase.from('causes').delete().eq('id', id);
      fetchCauses();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center gap-4 flex-wrap">
        <div>
          <h2 className="text-3xl font-heading font-bold text-[#880E4F]">Manage Causes</h2>
          <p className="text-sm text-gray-500 mt-1">
            Create, edit targets, or toggle active Adopt a Cause drives.
          </p>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger>
            <Button onClick={() => handleOpenDialog()} className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white">
              Add Cause
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto p-6">
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Cause' : 'Create Cause'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label htmlFor="cause-title">Title</Label>
                <Input
                  id="cause-title"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cause-unit">Unit Label (e.g. Blankets)</Label>
                  <Input
                    id="cause-unit"
                    required
                    value={formData.unit_label}
                    onChange={(e) => setFormData({ ...formData, unit_label: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cause-order">Display Order</Label>
                  <Input
                    id="cause-order"
                    type="number"
                    value={formData.display_order}
                    onChange={(e) =>
                      setFormData({ ...formData, display_order: parseInt(e.target.value, 10) || 0 })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cause-target">Target Count</Label>
                  <Input
                    id="cause-target"
                    type="number"
                    min={1}
                    required
                    value={formData.target_count}
                    onChange={(e) =>
                      setFormData({ ...formData, target_count: Math.max(1, parseInt(e.target.value, 10) || 1) })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cause-pledged">Pledged Count</Label>
                  <Input
                    id="cause-pledged"
                    type="number"
                    min={0}
                    required
                    value={formData.pledged_count}
                    onChange={(e) =>
                      setFormData({ ...formData, pledged_count: Math.max(0, parseInt(e.target.value, 10) || 0) })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="cause-description">Purpose / Description</Label>
                <Textarea
                  id="cause-description"
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="cause-active"
                  checked={formData.is_active}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  className="w-4 h-4 rounded border-gray-300 text-[#880E4F] focus:ring-[#FF8DA1]"
                />
                <Label htmlFor="cause-active" className="cursor-pointer">
                  Active (visible on public website)
                </Label>
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white">
                  Save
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
                <th className="px-6 py-4">Cause</th>
                <th className="px-6 py-4">Progress</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                    Loading causes...
                  </td>
                </tr>
              ) : causes.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                    No causes found. Click &ldquo;Add Cause&rdquo; to create your first campaign.
                  </td>
                </tr>
              ) : (
                causes.map((cause) => {
                  const pct = Math.min(
                    100,
                    Math.round((cause.pledged_count / Math.max(1, cause.target_count)) * 100)
                  );
                  return (
                    <tr key={cause.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div className="font-medium text-[#880E4F]">{cause.title}</div>
                        <div className="text-xs text-gray-500">{cause.unit_label}</div>
                      </td>
                      <td className="px-6 py-4 min-w-[200px]">
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-gray-700">
                            {cause.pledged_count} / {cause.target_count} ({pct}%)
                          </div>
                          <Progress value={pct} max={100} aria-label={`${cause.title} progress`} />
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(cause)}
                          aria-label={`Toggle active status for ${cause.title}`}
                        >
                          {cause.is_active ? (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-200 cursor-pointer">
                              Active
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-gray-400 cursor-pointer hover:bg-gray-100">
                              Paused
                            </Badge>
                          )}
                        </button>
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Edit ${cause.title}`}
                          onClick={() => handleOpenDialog(cause)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          aria-label={`Delete ${cause.title}`}
                          onClick={() => handleDelete(cause.id)}
                        >
                          Delete
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
