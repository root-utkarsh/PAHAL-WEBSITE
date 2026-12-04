'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { HeartHandshake, PackageCheck, Loader2, CheckCircle2, X } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { createClient } from '@/lib/supabase/client';
import type { Cause } from '@/lib/types/database';

const FALLBACK_CAUSES: Cause[] = [
  {
    id: 'preview-winter-blankets',
    title: 'Winter Blanket Drive',
    description:
      'Providing warm blankets to roadside families and night-shelter residents across Roorkee.',
    unit_label: 'Blankets',
    target_count: 120,
    pledged_count: 72,
    is_active: true,
    display_order: 1,
    created_at: '',
  },
  {
    id: 'preview-pathshala-kits',
    title: 'Sunday Pathshala Stationery Kits',
    description:
      'Equipping children at our weekend learning centers with notebooks, pencils, and drawing kits.',
    unit_label: 'Notebook Sets',
    target_count: 150,
    pledged_count: 95,
    is_active: true,
    display_order: 2,
    created_at: '',
  },
  {
    id: 'preview-blood-refreshments',
    title: 'Blood Camp Refreshment Packs',
    description:
      'Supplying juice boxes, glucose biscuits, and recovery snacks for student and faculty blood donors.',
    unit_label: 'Refreshment Packs',
    target_count: 200,
    pledged_count: 140,
    is_active: true,
    display_order: 3,
    created_at: '',
  },
];

interface AdoptACauseProps {
  initialCauses?: Cause[];
}

export function AdoptACause({ initialCauses = [] }: AdoptACauseProps) {
  const [causes, setCauses] = useState<Cause[]>(() =>
    initialCauses.length > 0 ? initialCauses : FALLBACK_CAUSES
  );
  const [isUsingFallback, setIsUsingFallback] = useState(initialCauses.length === 0);
  const [selectedCause, setSelectedCause] = useState<Cause | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [courseOrQid, setCourseOrQid] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [dropOffNote, setDropOffNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Confirmation toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const supabase = createClient();

  const refreshCauses = useCallback(async () => {
    const { data, error } = await supabase
      .from('causes')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (!error && data && data.length > 0) {
      setCauses(data as Cause[]);
      setIsUsingFallback(false);
    }
  }, [supabase]);

  useEffect(() => {
    refreshCauses();
  }, [refreshCauses]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const openPledgeModal = (cause: Cause) => {
    setSelectedCause(cause);
    setName('');
    setPhone('');
    setCourseOrQid('');
    setQuantity('1');
    setDropOffNote('');
    setFieldErrors({});
    setSubmitError('');
    setIsDialogOpen(true);
  };

  const handlePledgeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCause) return;

    const errors: Record<string, string> = {};
    if (!name.trim()) errors.name = 'Full Name is required.';
    if (!phone.trim()) errors.phone = 'Phone or WhatsApp number is required.';
    const qtyNum = parseInt(quantity, 10);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      errors.quantity = 'Enter a valid quantity of at least 1.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSubmitError('');

    const trimmedQid = courseOrQid.trim();
    const numericQid = /^[0-9]{1,9}$/.test(trimmedQid) ? trimmedQid : null;
    const summaryText = [
      `Cause: ${selectedCause.title}`,
      `Quantity Pledged: ${qtyNum} ${selectedCause.unit_label}`,
      trimmedQid ? `Course / QID: ${trimmedQid}` : null,
      dropOffNote.trim() ? `Drop-off Note: ${dropOffNote.trim()}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const { error: insertError } = await supabase.from('submissions').insert({
        type: 'cause_pledge',
        submission_type: 'cause_pledge',
        name: name.trim(),
        email: null,
        phone: phone.trim(),
        qid: numericQid,
        course_or_qid: trimmedQid || null,
        cause_id: isUsingFallback ? null : selectedCause.id,
        cause_title: selectedCause.title,
        pledge_quantity: qtyNum,
        message_content: summaryText,
        message: summaryText,
      });

      if (insertError) {
        throw insertError;
      }

      if (!isUsingFallback) {
        const { data: updatedCount, error: rpcError } = await supabase.rpc(
          'increment_cause_pledge',
          {
            p_cause_id: selectedCause.id,
            p_quantity: qtyNum,
          }
        );

        if (rpcError) {
          console.warn('Could not increment cause count via RPC:', rpcError);
        } else if (typeof updatedCount === 'number') {
          setCauses((prev) =>
            prev.map((c) =>
              c.id === selectedCause.id ? { ...c, pledged_count: updatedCount } : c
            )
          );
        }
        await refreshCauses();
      } else {
        setCauses((prev) =>
          prev.map((c) =>
            c.id === selectedCause.id
              ? { ...c, pledged_count: c.pledged_count + qtyNum }
              : c
          )
        );
      }

      setIsDialogOpen(false);
      setToastMessage(
        `Thank you, ${name.trim()}! Pledged ${qtyNum} ${selectedCause.unit_label} for ${selectedCause.title}.`
      );
    } catch (err) {
      console.error('Error submitting cause pledge:', err);
      setSubmitError('Unable to submit your pledge right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="adopt-a-cause"
      aria-labelledby="adopt-a-cause-heading"
      className="w-full py-20 bg-white border-t border-[#FF8DA1]/20"
    >
      <div className="container mx-auto px-4 md:px-6 max-w-6xl">
        <motion.div
          className="text-center mb-12"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold tracking-wider text-[#FF8DA1] uppercase text-xs md:text-sm mb-2">
            <HeartHandshake className="w-4 h-4" aria-hidden="true" />
            Live In-Kind Tracker
          </span>
          <h2
            id="adopt-a-cause-heading"
            className="text-4xl md:text-5xl font-[family-name:var(--font-heading)] font-bold text-[#880E4F] mb-4"
          >
            Adopt a Cause
          </h2>
          <p className="text-lg text-[#880E4F]/75 font-sans max-w-2xl mx-auto">
            Contribute essential items directly to active micro-campaigns and track our real-time progress toward every goal.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {causes.map((cause, idx) => {
            const pct = Math.min(
              100,
              Math.round((cause.pledged_count / Math.max(1, cause.target_count)) * 100)
            );
            const isFulfilled = cause.pledged_count >= cause.target_count;

            return (
              <motion.article
                key={cause.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.08 }}
                className="h-full"
              >
                <Card className="h-full bg-[#FFF0F5]/45 border border-[#FF8DA1]/30 shadow-sm hover:shadow-lg transition-shadow rounded-tl-[36px] rounded-br-[36px] rounded-tr-xl rounded-bl-xl flex flex-col">
                  <CardContent className="p-6 flex flex-col h-full justify-between space-y-6">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <Badge className="bg-[#FFF0F5] text-[#880E4F] border border-[#FF8DA1]/40 hover:bg-[#FFF0F5]">
                          {cause.unit_label}
                        </Badge>
                        <span className="text-xs font-semibold text-[#880E4F]">
                          {isFulfilled ? 'Goal Reached!' : `${pct}% Funded`}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F] mb-2">
                          {cause.title}
                        </h3>
                        <p className="text-sm text-muted-foreground font-sans leading-relaxed">
                          {cause.description}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4 pt-2">
                      <div className="space-y-2">
                        <div className="flex items-baseline justify-between text-sm font-sans">
                          <span className="font-semibold text-[#880E4F]">
                            {cause.pledged_count} / {cause.target_count} {cause.unit_label} Pledged
                          </span>
                        </div>
                        <Progress
                          value={pct}
                          max={100}
                          aria-label={`${cause.title}: ${cause.pledged_count} of ${cause.target_count} ${cause.unit_label} pledged`}
                        />
                      </div>

                      <Button
                        type="button"
                        onClick={() => openPledgeModal(cause)}
                        aria-label={`Pledge items for ${cause.title}`}
                        className="w-full rounded-xl bg-[#880E4F] hover:bg-[#880E4F]/90 text-white font-sans py-2.5"
                      >
                        <PackageCheck className="w-4 h-4 mr-2" aria-hidden="true" />
                        Pledge Items
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.article>
            );
          })}
        </div>
      </div>

      {/* ─── PLEDGE ITEMS MODAL ───────────────────────── */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-lg bg-white p-6 md:p-8 rounded-3xl border border-[#FF8DA1]/20">
          <DialogHeader className="text-left space-y-1.5 pb-2">
            <DialogTitle className="text-2xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]">
              Pledge Items
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground font-sans">
              {selectedCause
                ? `Contributing ${selectedCause.unit_label} toward "${selectedCause.title}" (${selectedCause.pledged_count}/${selectedCause.target_count} pledged so far).`
                : 'Fill out your pledge details below.'}
            </DialogDescription>
          </DialogHeader>

          <form noValidate onSubmit={handlePledgeSubmit} className="space-y-4 pt-2">
            {submitError && (
              <div
                role="alert"
                aria-live="polite"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-sans"
              >
                {submitError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="pledge-name" className="text-[#880E4F] font-medium">
                Full Name
              </Label>
              <Input
                id="pledge-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
                }}
                aria-invalid={Boolean(fieldErrors.name) || undefined}
                aria-describedby={fieldErrors.name ? 'pledge-name-error' : undefined}
                className="input-glow border-[#880E4F]/20"
                required
              />
              {fieldErrors.name && (
                <p id="pledge-name-error" role="alert" className="text-xs text-red-600">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="pledge-phone" className="text-[#880E4F] font-medium">
                  Phone / WhatsApp Number
                </Label>
                <Input
                  id="pledge-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
                  }}
                  aria-invalid={Boolean(fieldErrors.phone) || undefined}
                  aria-describedby={fieldErrors.phone ? 'pledge-phone-error' : undefined}
                  className="input-glow border-[#880E4F]/20"
                  required
                />
                {fieldErrors.phone && (
                  <p id="pledge-phone-error" role="alert" className="text-xs text-red-600">
                    {fieldErrors.phone}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pledge-qty" className="text-[#880E4F] font-medium">
                  Quantity ({selectedCause?.unit_label || 'Items'})
                </Label>
                <Input
                  id="pledge-qty"
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    if (fieldErrors.quantity) setFieldErrors((p) => ({ ...p, quantity: '' }));
                  }}
                  aria-invalid={Boolean(fieldErrors.quantity) || undefined}
                  aria-describedby={fieldErrors.quantity ? 'pledge-qty-error' : undefined}
                  className="input-glow border-[#880E4F]/20"
                  required
                />
                {fieldErrors.quantity && (
                  <p id="pledge-qty-error" role="alert" className="text-xs text-red-600">
                    {fieldErrors.quantity}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pledge-course-qid" className="text-[#880E4F] font-medium">
                Course / Q-ID <span className="text-muted-foreground font-normal">(Optional)</span>
              </Label>
              <Input
                id="pledge-course-qid"
                value={courseOrQid}
                onChange={(e) => setCourseOrQid(e.target.value)}
                className="input-glow border-[#880E4F]/20"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pledge-note" className="text-[#880E4F] font-medium">
                Preferred Drop-off Note <span className="text-muted-foreground font-normal">(Optional)</span>
              </Label>
              <Textarea
                id="pledge-note"
                rows={3}
                value={dropOffNote}
                onChange={(e) => setDropOffNote(e.target.value)}
                className="input-glow border-[#880E4F]/20 resize-none"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />
                    Submitting...
                  </>
                ) : (
                  'Confirm Pledge'
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── CONFIRMATION TOAST ───────────────────────── */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 max-w-sm bg-[#880E4F] text-white px-5 py-4 rounded-2xl shadow-2xl border border-[#FF8DA1]/40 flex items-start gap-3"
        >
          <CheckCircle2 className="w-5 h-5 text-[#FF8DA1] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm font-sans flex-1">{toastMessage}</p>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss confirmation message"
            className="text-white/70 hover:text-white"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
