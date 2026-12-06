'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import type { TeamMember } from '@/lib/types/database';

type EligibleStudent = {
  id: string;
  full_name: string | null;
  qid: string | null;
  course: string | null;
  batch: string | null;
  section: string | null;
  role: 'student' | 'core_team';
  email: string | null;
  inferred_graduation_year: number;
};

export default function TeamAdminPage() {
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [students, setStudents] = useState<EligibleStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    profile_id: '',
    name: '',
    role: '',
    department: '',
    status: 'active',
    graduation_year: new Date().getFullYear(),
    display_order: 0,
    image_url: '',
  });

  const fetchTeam = async () => {
    try {
      const res = await fetch('/api/admin/team');
      if (res.ok) {
        const data = await res.json();
        setTeam(data.team ?? []);
        setStudents(data.students ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/admin/team')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setTeam(data.team ?? []);
        setStudents(data.students ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleOpenDialog = (member?: TeamMember) => {
    setErrorMsg('');
    if (member) {
      setEditingId(member.id);
      setFormData({
        profile_id: member.profile_id || '',
        name: member.name,
        role: member.role,
        department: member.department || '',
        status: member.status,
        graduation_year: member.graduation_year || new Date().getFullYear(),
        display_order: member.display_order || 0,
        image_url: member.image_url || '',
      });
    } else {
      setEditingId(null);
      setFormData({
        profile_id: '',
        name: '',
        role: '',
        department: '',
        status: 'active',
        graduation_year: new Date().getFullYear(),
        display_order: 0,
        image_url: '',
      });
    }
    setIsDialogOpen(true);
  };

  const handleSelectStudent = (val: string | null) => {
    const selectedId = val === '__none__' || !val ? '' : val;
    const matched = students.find((s) => s.id === selectedId);
    if (!matched) {
      setFormData((prev) => ({ ...prev, profile_id: '' }));
      return;
    }
    setFormData((prev) => ({
      ...prev,
      profile_id: matched.id,
      name: matched.full_name || prev.name,
      department: matched.course || prev.department,
      graduation_year: matched.inferred_graduation_year || prev.graduation_year,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const method = editingId ? 'PATCH' : 'POST';
      const payload = {
        ...(editingId ? { id: editingId } : {}),
        profile_id: formData.profile_id || null,
        name: formData.name,
        role: formData.role,
        department: formData.department,
        status: formData.status,
        graduation_year: formData.graduation_year,
        display_order: formData.display_order,
        image_url: formData.image_url,
      };
      const res = await fetch('/api/admin/team', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not save team member.');
        setSaving(false);
        return;
      }
      setIsDialogOpen(false);
      await fetchTeam();
    } catch {
      setErrorMsg('Failed to save team member.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this team member?')) {
      const res = await fetch(`/api/admin/team?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await fetchTeam();
      }
    }
  };

  const studentMap = new Map(students.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-3xl font-heading font-bold text-[#880E4F]">Manage Core Team</h2>
          <p className="text-sm text-muted-foreground">
            Core Team members are students upgraded from normal members (admin accounts are never listed here).
          </p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger>
            <Button onClick={() => handleOpenDialog()} className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white">
              Add Member
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Team Member' : 'Add Core Team / Alumni Member'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              {students.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="linked_student">Link Student Member (auto-upgrades to Core Member)</Label>
                  <Select
                    value={formData.profile_id || '__none__'}
                    onValueChange={handleSelectStudent}
                  >
                    <SelectTrigger id="linked_student" className="w-full">
                      <SelectValue placeholder="Select a student..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Manual entry (e.g. Alumni)</SelectItem>
                      {students.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.full_name || s.email} ({s.qid || 'No QID'}) • {s.role === 'core_team' ? 'Core Member' : 'Student'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input
                    id="name"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role">Designation / Role</Label>
                  <Input
                    id="role"
                    required
                    placeholder="e.g. President, Coordinator"
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="department">Course / Department</Label>
                  <Input
                    id="department"
                    required
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="status">Status</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(val) => setFormData({ ...formData, status: val ?? 'active' })}
                  >
                    <SelectTrigger id="status" className="w-full">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active Core Team</SelectItem>
                      <SelectItem value="alumni">Alumni</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="graduation_year">Graduation Year</Label>
                  <Input
                    id="graduation_year"
                    type="number"
                    required
                    value={formData.graduation_year}
                    onChange={(e) => setFormData({ ...formData, graduation_year: parseInt(e.target.value, 10) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="display_order">Display Order</Label>
                  <Input
                    id="display_order"
                    type="number"
                    required
                    value={formData.display_order}
                    onChange={(e) => setFormData({ ...formData, display_order: parseInt(e.target.value, 10) || 0 })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="image">Image URL</Label>
                <Input
                  id="image"
                  value={formData.image_url}
                  onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                />
              </div>

              {errorMsg && (
                <p role="alert" className="text-sm text-red-600">
                  {errorMsg}
                </p>
              )}

              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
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
                <th className="px-6 py-4">Name</th>
                <th className="px-6 py-4">Role / Dept</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Order</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">Loading team...</td>
                </tr>
              ) : team.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">No team members found.</td>
                </tr>
              ) : (
                team.map((member) => {
                  const linked = member.profile_id ? studentMap.get(member.profile_id) : undefined;
                  return (
                    <tr key={member.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-6 py-4 font-medium">
                        <div>{member.name}</div>
                        {linked?.qid && (
                          <div className="text-xs text-muted-foreground font-mono">
                            Student QID: {linked.qid}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {member.role} <br />
                        <span className="text-gray-500 text-xs">{member.department}</span>
                      </td>
                      <td className="px-6 py-4">
                        {member.status === 'active' ? (
                          <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Active</Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Alumni</Badge>
                        )}
                      </td>
                      <td className="px-6 py-4">{member.display_order}</td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <Button variant="outline" size="sm" aria-label={`Edit ${member.name}`} onClick={() => handleOpenDialog(member)}>
                          Edit
                        </Button>
                        <Button variant="destructive" size="sm" aria-label={`Delete ${member.name}`} onClick={() => handleDelete(member.id)}>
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
