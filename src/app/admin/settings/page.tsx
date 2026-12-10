'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function SettingsAdminPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const supabase = createClient();

  useEffect(() => {
    async function fetchSettings() {
      const { data } = await supabase.from('site_config').select('*');
      if (data) {
        const configObj: Record<string, string> = {};
        data.forEach(item => {
          configObj[item.key] = item.value;
        });
        setSettings({
          ankuran_date: configObj['ankuran_date'] || '',
          social_instagram: configObj['social_instagram'] || '',
          social_linkedin: configObj['social_linkedin'] || '',
          social_twitter: configObj['social_twitter'] || '',
          social_youtube: configObj['social_youtube'] || '',
        });
      }
      setLoading(false);
    }
    fetchSettings();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setMessage('');

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Error saving settings.');
      }
      setMessage('Settings saved successfully!');
    } catch (err) {
      console.error(err);
      setMessage('Error saving settings.');
    } finally {
      setSaving(false);
      setTimeout(() => setMessage(''), 3000);
    }
  };

  if (loading) {
    return <div className="p-8 text-center">Loading settings...</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-heading font-bold text-[#880E4F]">Site Settings</h2>
      </div>

      <Card className="border-[#FF8DA1]/30">
        <CardHeader className="bg-[#FFF0F5]/50 border-b border-[#FF8DA1]/30">
          <CardTitle className="text-xl text-[#880E4F]">Global Configuration</CardTitle>
          <CardDescription>Manage global settings and links for the public website.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          <div className="space-y-2">
            <Label htmlFor="ankuran_date">Next Ankuran Date (Countdown Target)</Label>
            <Input
              id="ankuran_date"
              type="datetime-local"
              value={settings.ankuran_date}
              onChange={(e) => setSettings({ ...settings, ankuran_date: e.target.value })}
              className="max-w-md"
            />
          </div>
          
          <div className="pt-4 space-y-4">
            <h3 className="font-semibold text-gray-700">Social Media Links</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="social_instagram">Instagram URL</Label>
                <Input
                  id="social_instagram"
                  type="url"
                  value={settings.social_instagram}
                  onChange={(e) => setSettings({ ...settings, social_instagram: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="social_linkedin">LinkedIn URL</Label>
                <Input
                  id="social_linkedin"
                  type="url"
                  value={settings.social_linkedin}
                  onChange={(e) => setSettings({ ...settings, social_linkedin: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="social_twitter">Twitter/X URL</Label>
                <Input
                  id="social_twitter"
                  type="url"
                  value={settings.social_twitter}
                  onChange={(e) => setSettings({ ...settings, social_twitter: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="social_youtube">YouTube URL</Label>
                <Input
                  id="social_youtube"
                  type="url"
                  value={settings.social_youtube}
                  onChange={(e) => setSettings({ ...settings, social_youtube: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="pt-6 flex items-center justify-between border-t border-gray-100">
            <div role="status" aria-live="polite" className="text-sm font-medium">
              {message && (
                <span className={message.includes('Error') ? 'text-red-500' : 'text-green-600'}>
                  {message}
                </span>
              )}
            </div>
            <Button 
              onClick={handleSave} 
              disabled={saving}
              className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white min-w-[120px]"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
