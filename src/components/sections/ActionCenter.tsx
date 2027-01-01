'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion } from 'motion/react'
import { CheckCircle2, Loader2, CalendarHeart, Star } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { createClient } from '@/lib/supabase/client'
import { isValidQid, QID_LENGTH, sanitizeQidInput } from '@/lib/academic'
import { isValidIndianMobile, PHONE_PLACEHOLDER } from '@/lib/phone'
import type { Event } from '@/lib/types/database'

interface ActionCenterProps {
  events?: Event[]
}

const WING_TO_DEPARTMENT: Record<string, string> = {
  media: 'media',
  tech: 'tech',
  management: 'management',
  arts: 'arts',
}

const DEPARTMENT_LABELS: Record<string, string> = {
  media: 'Media Wing — Creative & Storytelling',
  tech: 'Tech Wing — Web & Digital Ops',
  management: 'Management Wing — Operations & Coordination',
  arts: 'Arts Wing — Craft, Decor & Stage',
}

function FieldError({ id, fieldErrors }: { id: string; fieldErrors: Record<string, string> }) {
  return fieldErrors[id] ? (
    <p id={`${id}-error`} role="alert" className="text-xs text-red-600 font-sans">
      {fieldErrors[id]}
    </p>
  ) : null
}

function SubmitButton({ label, submitting }: { label: string; submitting: boolean }) {
  return (
    <button
      type="submit"
      disabled={submitting}
      className="w-full bg-primary text-white hover:bg-primary/90 py-3 rounded-xl font-medium transition-colors font-sans mt-4 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
    >
      {submitting ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          Submitting...
        </>
      ) : (
        label
      )}
    </button>
  )
}

export function ActionCenter({ events: initialEvents = [] }: ActionCenterProps) {
  const [activeTab, setActiveTab] = useState('volunteer')
  const [selectedDepartment, setSelectedDepartment] = useState('')
  const [selectedRating, setSelectedRating] = useState<number>(0)
  const [hoveredRating, setHoveredRating] = useState<number>(0)
  const [highlightDept, setHighlightDept] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [activeEvents, setActiveEvents] = useState<Event[]>(() =>
    (initialEvents || []).filter(
      (e) => !e.is_hidden && e.accepting_volunteers !== false
    )
  )
  const [loadingEvents, setLoadingEvents] = useState(!initialEvents || initialEvents.length === 0)

  const supabase = useMemo(() => createClient(), [])

  // Sync ?wing= query parameter on mount and listen for FindYourWing selections
  useEffect(() => {
    let highlightTimer: ReturnType<typeof setTimeout> | undefined

    const applyWingSelection = (dept: string) => {
      setActiveTab('volunteer')
      setSubmitStatus('idle')
      setSelectedDepartment(dept)
      setHighlightDept(true)
      clearTimeout(highlightTimer)
      highlightTimer = setTimeout(() => setHighlightDept(false), 2600)
    }

    const params = new URLSearchParams(window.location.search)
    const wingParam = params.get('wing')?.toLowerCase()
    if (wingParam && WING_TO_DEPARTMENT[wingParam]) {
      applyWingSelection(WING_TO_DEPARTMENT[wingParam])
    }

    const onSelectWing = (e: globalThis.Event) => {
      const detail = (e as CustomEvent<{ wing?: string; department?: string }>).detail
      const dept =
        (detail?.department && WING_TO_DEPARTMENT[detail.department]) ||
        (detail?.wing && WING_TO_DEPARTMENT[detail.wing])
      if (dept) {
        applyWingSelection(dept)
      }
    }

    window.addEventListener('pahal:select-wing', onSelectWing)
    return () => {
      window.removeEventListener('pahal:select-wing', onSelectWing)
      clearTimeout(highlightTimer)
    }
  }, [])

  // Fetch / refresh active events from Supabase so any admin changes reflect immediately
  useEffect(() => {
    async function fetchLiveEvents() {
      try {
        const { data } = await supabase
          .from('events')
          .select('*')
          .eq('is_hidden', false)
          .order('event_date', { ascending: true })

        if (data) {
          const openEvents = (data as Event[]).filter(
            (e) => !e.is_hidden && e.accepting_volunteers !== false
          )
          setActiveEvents(openEvents)
        }
      } catch (err) {
        console.error('Failed to load active events:', err)
      } finally {
        setLoadingEvents(false)
      }
    }

    fetchLiveEvents()
  }, [supabase])

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  const validateFields = (prefix: string, formData: FormData, rules: { field: string; label: string; required?: boolean; type?: 'email' | 'qid' | 'rating' | 'phone' }[]) => {
    const errors: Record<string, string> = {}
    for (const rule of rules) {
      const val = ((formData.get(rule.field) as string) || '').trim()
      const key = `${prefix}-${rule.field}`

      if (rule.required && !val) {
        errors[key] = `${rule.label} is required.`
        continue
      }
      if (!val) continue

      if (rule.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        errors[key] = 'Enter a valid email address.'
      } else if (rule.type === 'qid' && !isValidQid(val)) {
        errors[key] = 'Q-ID must be exactly 8 digits.'
      } else if (rule.type === 'phone') {
        const phoneCheck = isValidIndianMobile(val)
        if (!phoneCheck.valid) {
          errors[key] = phoneCheck.error
        }
      } else if (rule.type === 'rating') {
        const num = Number(val)
        if (!Number.isInteger(num) || num < 1 || num > 5) {
          errors[key] = 'Rating must be between 1 and 5.'
        }
      }
    }
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const fieldErrorProps = (key: string) => ({
    'aria-invalid': Boolean(fieldErrors[key]) || undefined,
    'aria-describedby': fieldErrors[key] ? `${key}-error` : undefined,
  })

  const handleVolunteerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    const formData = new FormData(form)

    const ok = validateFields('v', formData, [
      { field: 'name', label: 'Full Name', required: true },
      { field: 'email', label: 'Email Address', required: true, type: 'email' },
      { field: 'qid', label: 'Q-ID', required: true, type: 'qid' },
      { field: 'phone', label: 'Phone Number', type: 'phone' },
      { field: 'message', label: 'Motivation', required: true },
    ])
    if (!ok) return

    setSubmitStatus('submitting')
    setErrorMessage('')
    const qid = (formData.get('qid') as string)?.trim() || null
    const rawPhone = ((formData.get('phone') as string) || '').trim()
    const phoneCheck = rawPhone ? isValidIndianMobile(rawPhone) : null
    const normalizedPhone = phoneCheck && phoneCheck.valid ? phoneCheck.normalized : null
    const department = selectedDepartment || (formData.get('department') as string) || null

    const { error } = await supabase.from('submissions').insert({
      submission_type: 'volunteer',
      name: formData.get('name') as string,
      email: formData.get('email') as string,
      qid,
      phone: normalizedPhone,
      department,
      message_content: formData.get('message') as string,
    })

    if (error) {
      setSubmitStatus('error')
      setErrorMessage('Something went wrong. Please try again.')
      console.error('Volunteer submission error:', error)
      return
    }

    setSubmitStatus('success')
    setSelectedDepartment('')
    form.reset()
    setTimeout(() => setSubmitStatus('idle'), 3000)
  }

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    const formData = new FormData(form)

    const ok = validateFields('r', formData, [
      { field: 'name', label: 'Full Name', required: true },
      { field: 'email', label: 'Email Address', required: true, type: 'email' },
      { field: 'qid', label: 'Q-ID', type: 'qid' },
      { field: 'rating', label: 'Rating', required: true, type: 'rating' },
      { field: 'review', label: 'Your Review', required: true },
    ])
    if (!ok) return

    setSubmitStatus('submitting')
    setErrorMessage('')
    const qid = (formData.get('qid') as string)?.trim() || null

    const { error } = await supabase.from('submissions').insert({
      submission_type: 'review',
      name: formData.get('name') as string,
      email: formData.get('email') as string,
      qid,
      rating: parseInt(formData.get('rating') as string, 10),
      message_content: formData.get('review') as string,
    })

    if (error) {
      setSubmitStatus('error')
      setErrorMessage('Something went wrong. Please try again.')
      console.error('Review submission error:', error)
      return
    }

    setSubmitStatus('success')
    setSelectedRating(0)
    setHoveredRating(0)
    form.reset()
    setTimeout(() => setSubmitStatus('idle'), 3000)
  }

  const handleEventVolunteerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    const formData = new FormData(form)

    const ok = validateFields('ev', formData, [
      { field: 'name', label: 'Full Name', required: true },
      { field: 'email', label: 'Email Address', required: true, type: 'email' },
      { field: 'qid', label: 'Q-ID', required: true, type: 'qid' },
      { field: 'phone', label: 'Phone Number', type: 'phone' },
      { field: 'eventName', label: 'Target Event', required: true },
      { field: 'message', label: 'Motivation', required: true },
    ])
    if (!ok) return

    setSubmitStatus('submitting')
    setErrorMessage('')
    const eventName = formData.get('eventName') as string
    const matchedEvent = activeEvents.find((ev) => ev.title === eventName)
    const qid = (formData.get('qid') as string)?.trim() || null
    const rawPhone = ((formData.get('phone') as string) || '').trim()
    const phoneCheck = rawPhone ? isValidIndianMobile(rawPhone) : null
    const normalizedPhone = phoneCheck && phoneCheck.valid ? phoneCheck.normalized : null

    const { error } = await supabase.from('event_volunteers').insert({
      name: formData.get('name') as string,
      email: formData.get('email') as string,
      qid,
      phone: normalizedPhone,
      event_name: eventName,
      event_id: matchedEvent?.id || null,
      message: formData.get('message') as string,
    })

    if (error) {
      setSubmitStatus('error')
      setErrorMessage('Something went wrong. Please try again.')
      console.error('Event volunteer submission error:', error)
      return
    }

    setSubmitStatus('success')
    form.reset()
    setTimeout(() => setSubmitStatus('idle'), 3000)
  }

  return (
    <section aria-labelledby="action-center-heading" className="w-full py-20 bg-background text-primary" id="action-center">
      <div className="container px-4 md:px-6 mx-auto max-w-4xl">
        <motion.div
          className="text-center mb-12"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <h2 id="action-center-heading" className="text-4xl md:text-5xl font-[family-name:var(--font-heading)] mb-4 text-primary">Get Involved</h2>
          <p className="text-lg text-primary/80 font-sans max-w-2xl mx-auto">
            Choose how you want to make a difference
          </p>
        </motion.div>

        <Tabs
          value={activeTab}
          className="w-full"
          onValueChange={(val) => {
            if (val) setActiveTab(String(val))
            setFieldErrors({})
          }}
        >
          <div className="flex justify-center mb-8 overflow-x-auto pb-2">
            <TabsList className="bg-transparent h-auto p-0 gap-2 flex-wrap justify-center">
              <TabsTrigger
                value="volunteer"
                className="rounded-full px-6 py-2 border border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white font-sans text-sm md:text-base whitespace-nowrap transition-all"
              >
                Volunteer Application
              </TabsTrigger>
              <TabsTrigger
                value="review"
                className="rounded-full px-6 py-2 border border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white font-sans text-sm md:text-base whitespace-nowrap transition-all"
              >
                Submit Review
              </TabsTrigger>
              <TabsTrigger
                value="event-volunteer"
                className="rounded-full px-6 py-2 border border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white font-sans text-sm md:text-base whitespace-nowrap transition-all flex items-center gap-1.5"
              >
                <span>Event Volunteer</span>
                {activeEvents.length > 0 && (
                  <>
                    <span aria-hidden="true" className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="sr-only">Active drives open</span>
                  </>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="bg-white rounded-tl-[40px] rounded-br-[40px] rounded-tr-xl rounded-bl-xl p-6 md:p-10 shadow-sm border border-[#FF8DA1]/20">
            {submitStatus === 'success' ? (
              <motion.div
                role="status"
                aria-live="polite"
                className="flex flex-col items-center justify-center py-16 text-center space-y-4"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <CheckCircle2 className="w-16 h-16 text-[#FF8DA1]" aria-hidden="true" />
                <h3 className="text-2xl font-[family-name:var(--font-heading)] text-primary">Thank You!</h3>
                <p className="text-primary/70 font-sans">Your submission has been received successfully.</p>
              </motion.div>
            ) : (
              <>
                {submitStatus === 'error' && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm font-sans"
                  >
                    {errorMessage}
                  </div>
                )}

                {/* ──────────── VOLUNTEER APPLICATION ──────────── */}
                <TabsContent value="volunteer" className="mt-0">
                  <form noValidate onSubmit={handleVolunteerSubmit} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="v-name" className="text-primary font-medium">Full Name</Label>
                        <Input
                          id="v-name"
                          name="name"
                          maxLength={120}
                          required
                          onChange={() => clearFieldError('v-name')}
                          {...fieldErrorProps('v-name')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError fieldErrors={fieldErrors} id="v-name" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="v-email" className="text-primary font-medium">Email Address</Label>
                        <Input
                          id="v-email"
                          name="email"
                          type="email"
                          maxLength={254}
                          required
                          onChange={() => clearFieldError('v-email')}
                          {...fieldErrorProps('v-email')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError fieldErrors={fieldErrors} id="v-email" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="v-qid" className="text-primary font-medium">Q-ID (8 digits)</Label>
                        <Input
                          id="v-qid"
                          name="qid"
                          type="text"
                          inputMode="numeric"
                          minLength={QID_LENGTH}
                          maxLength={QID_LENGTH}
                          pattern="[0-9]{8}"
                          title="Q-ID must be exactly 8 numeric digits"
                          required
                          onChange={() => clearFieldError('v-qid')}
                          onInput={(e) => {
                            e.currentTarget.value = sanitizeQidInput(e.currentTarget.value);
                          }}
                          {...fieldErrorProps('v-qid')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError fieldErrors={fieldErrors} id="v-qid" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="v-phone" className="text-primary font-medium">Phone Number</Label>
                        <Input
                          id="v-phone"
                          name="phone"
                          type="tel"
                          inputMode="tel"
                          maxLength={20}
                          placeholder={PHONE_PLACEHOLDER}
                          onChange={() => clearFieldError('v-phone')}
                          {...fieldErrorProps('v-phone')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError fieldErrors={fieldErrors} id="v-phone" />
                      </div>
                    </div>

                    <div
                      className={`space-y-2 rounded-xl transition-all duration-500 ${
                        highlightDept ? 'p-3 -m-3 bg-[#FFF0F5]/80 ring-2 ring-[#FF8DA1]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="v-dept" className="text-primary font-medium">
                          Wing / Department of Interest
                        </Label>
                        {highlightDept && selectedDepartment && (
                          <span role="status" aria-live="polite" className="text-xs font-medium text-[#880E4F] bg-[#FF8DA1]/25 px-2.5 py-0.5 rounded-full">
                            Wing selected
                          </span>
                        )}
                      </div>
                      <Select
                        name="department"
                        value={selectedDepartment || null}
                        onValueChange={(val) => setSelectedDepartment(val ?? '')}
                      >
                        <SelectTrigger
                          id="v-dept"
                          className="w-full input-glow border-primary/20 focus:ring-primary font-sans"
                        >
                          <SelectValue>
                            {(value: string | null) =>
                              value && DEPARTMENT_LABELS[value]
                                ? DEPARTMENT_LABELS[value]
                                : 'Select your wing'
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="media">Media Wing — Creative &amp; Storytelling</SelectItem>
                          <SelectItem value="tech">Tech Wing — Web &amp; Digital Ops</SelectItem>
                          <SelectItem value="management">Management Wing — Operations &amp; Coordination</SelectItem>
                          <SelectItem value="arts">Arts Wing — Craft, Decor &amp; Stage</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="v-message" className="text-primary font-medium">Motivation</Label>
                      <Textarea
                        id="v-message"
                        name="message"
                        maxLength={2000}
                        required
                        onChange={() => clearFieldError('v-message')}
                        {...fieldErrorProps('v-message')}
                        className="min-h-[120px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none"
                      />
                      <FieldError fieldErrors={fieldErrors} id="v-message" />
                    </div>

                    <SubmitButton submitting={submitStatus === 'submitting'} label="Submit Application" />
                  </form>
                </TabsContent>

                {/* ──────────── SUBMIT REVIEW ──────────── */}
                <TabsContent value="review" className="mt-0">
                  <form noValidate onSubmit={handleReviewSubmit} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="r-name" className="text-primary font-medium">Full Name</Label>
                        <Input
                          id="r-name"
                          name="name"
                          maxLength={120}
                          required
                          onChange={() => clearFieldError('r-name')}
                          {...fieldErrorProps('r-name')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError fieldErrors={fieldErrors} id="r-name" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="r-email" className="text-primary font-medium">Email Address</Label>
                        <Input
                          id="r-email"
                          name="email"
                          type="email"
                          maxLength={254}
                          required
                          onChange={() => clearFieldError('r-email')}
                          {...fieldErrorProps('r-email')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError fieldErrors={fieldErrors} id="r-email" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="r-qid" className="text-primary font-medium">Q-ID (8 digits)</Label>
                        <Input
                          id="r-qid"
                          name="qid"
                          type="text"
                          inputMode="numeric"
                          minLength={QID_LENGTH}
                          maxLength={QID_LENGTH}
                          pattern="[0-9]{8}"
                          title="Q-ID must be exactly 8 numeric digits"
                          onChange={() => clearFieldError('r-qid')}
                          onInput={(e) => {
                            e.currentTarget.value = sanitizeQidInput(e.currentTarget.value);
                          }}
                          {...fieldErrorProps('r-qid')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError fieldErrors={fieldErrors} id="r-qid" />
                      </div>
                      <div className="space-y-2">
                        <span id="r-rating-label" className="text-sm leading-none text-primary font-medium block">
                          Rating (1-5)
                        </span>
                        <input
                          id="r-rating"
                          type="hidden"
                          name="rating"
                          value={selectedRating || ''}
                        />
                        <div
                          role="radiogroup"
                          aria-labelledby="r-rating-label"
                          aria-invalid={Boolean(fieldErrors['r-rating']) || undefined}
                          aria-describedby={fieldErrors['r-rating'] ? 'r-rating-error' : undefined}
                          onMouseLeave={() => setHoveredRating(0)}
                          className="flex items-center gap-1.5 h-10"
                        >
                          {[1, 2, 3, 4, 5].map((star) => {
                            const activeValue = hoveredRating || selectedRating
                            const isFilled = star <= activeValue
                            return (
                              <button
                                key={star}
                                type="button"
                                role="radio"
                                aria-checked={selectedRating === star}
                                aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                                onClick={() => {
                                  setSelectedRating(star)
                                  clearFieldError('r-rating')
                                }}
                                onMouseEnter={() => setHoveredRating(star)}
                                onFocus={() => setHoveredRating(star)}
                                onBlur={() => setHoveredRating(0)}
                                className="rounded-md p-1 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F]"
                              >
                                <Star
                                  className={`h-6 w-6 transition-colors ${
                                    isFilled
                                      ? 'fill-[#880E4F] text-[#880E4F]'
                                      : 'text-[#FF8DA1]/70 hover:text-[#880E4F]'
                                  }`}
                                  aria-hidden="true"
                                />
                              </button>
                            )
                          })}
                          {selectedRating > 0 && (
                            <span className="ml-2 text-sm font-medium text-[#880E4F] font-sans">
                              {selectedRating}/5
                            </span>
                          )}
                        </div>
                        <FieldError fieldErrors={fieldErrors} id="r-rating" />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="r-review" className="text-primary font-medium">Your Review</Label>
                      <Textarea
                        id="r-review"
                        name="review"
                        maxLength={2000}
                        required
                        onChange={() => clearFieldError('r-review')}
                        {...fieldErrorProps('r-review')}
                        className="min-h-[150px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none"
                      />
                      <FieldError fieldErrors={fieldErrors} id="r-review" />
                    </div>

                    <SubmitButton submitting={submitStatus === 'submitting'} label="Submit Review" />
                  </form>
                </TabsContent>

                {/* ──────────── EVENT VOLUNTEER (DYNAMIC FROM ADMIN PANEL) ──────────── */}
                <TabsContent value="event-volunteer" className="mt-0">
                  {loadingEvents ? (
                    <div role="status" aria-live="polite" className="flex flex-col items-center justify-center py-16 text-center space-y-3">
                      <Loader2 className="w-8 h-8 animate-spin text-[#880E4F]" aria-hidden="true" />
                      <p className="text-sm text-primary/70 font-sans">Checking available events...</p>
                    </div>
                  ) : activeEvents.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
                      <div aria-hidden="true" className="w-16 h-16 rounded-full bg-[#FFF0F5] border border-[#FF8DA1]/30 flex items-center justify-center text-[#880E4F]">
                        <CalendarHeart className="w-8 h-8" />
                      </div>
                      <h3 className="text-2xl font-[family-name:var(--font-heading)] text-primary">
                        No Active Event Drives Right Now
                      </h3>
                      <p className="text-primary/70 font-sans max-w-md">
                        Volunteer registration for specific events will start as soon as an event is added and opened in the admin panel.
                      </p>
                      <div className="pt-2">
                        <p className="text-sm text-primary/60 font-sans">
                          Want to volunteer in general? You can apply anytime using the{' '}
                          <strong className="text-[#880E4F]">Volunteer Application</strong> tab!
                        </p>
                      </div>
                    </div>
                  ) : (
                    <form noValidate onSubmit={handleEventVolunteerSubmit} className="space-y-6">
                      <div className="bg-[#FFF0F5] p-4 rounded-xl border border-[#FF8DA1]/30 mb-6">
                        <p className="text-sm font-sans text-primary">
                          <strong><span aria-hidden="true">🎯 </span>Volunteer for a Specific Event:</strong> Choose an event below from our active drives and join our volunteer squad!
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <Label htmlFor="ev-name" className="text-primary font-medium">Full Name</Label>
                          <Input
                            id="ev-name"
                            name="name"
                            maxLength={120}
                            required
                            onChange={() => clearFieldError('ev-name')}
                            {...fieldErrorProps('ev-name')}
                            className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                          />
                          <FieldError fieldErrors={fieldErrors} id="ev-name" />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="ev-email" className="text-primary font-medium">Email Address</Label>
                          <Input
                            id="ev-email"
                            name="email"
                            type="email"
                            maxLength={254}
                            required
                            onChange={() => clearFieldError('ev-email')}
                            {...fieldErrorProps('ev-email')}
                            className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                          />
                          <FieldError fieldErrors={fieldErrors} id="ev-email" />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <Label htmlFor="ev-qid" className="text-primary font-medium">Q-ID (8 digits)</Label>
                          <Input
                            id="ev-qid"
                            name="qid"
                            type="text"
                            inputMode="numeric"
                            minLength={QID_LENGTH}
                            maxLength={QID_LENGTH}
                            pattern="[0-9]{8}"
                            title="Q-ID must be exactly 8 numeric digits"
                            required
                            onChange={() => clearFieldError('ev-qid')}
                            onInput={(e) => {
                              e.currentTarget.value = sanitizeQidInput(e.currentTarget.value);
                            }}
                            {...fieldErrorProps('ev-qid')}
                            className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                          />
                          <FieldError fieldErrors={fieldErrors} id="ev-qid" />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="ev-phone" className="text-primary font-medium">Phone Number</Label>
                          <Input
                            id="ev-phone"
                            name="phone"
                            type="tel"
                            inputMode="tel"
                            maxLength={20}
                            placeholder={PHONE_PLACEHOLDER}
                            onChange={() => clearFieldError('ev-phone')}
                            {...fieldErrorProps('ev-phone')}
                            className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                          />
                          <FieldError fieldErrors={fieldErrors} id="ev-phone" />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="ev-event" className="text-primary font-medium">Target Event</Label>
                        <Select name="eventName" required onValueChange={() => clearFieldError('ev-eventName')}>
                          <SelectTrigger
                            id="ev-event"
                            {...fieldErrorProps('ev-eventName')}
                            className="input-glow border-primary/20 focus:ring-primary font-sans"
                          >
                            <SelectValue placeholder="Select an active event" />
                          </SelectTrigger>
                          <SelectContent>
                            {activeEvents.map((ev) => (
                              <SelectItem key={ev.id} value={ev.title}>
                                {ev.title} {ev.event_date ? `(${new Date(ev.event_date).toLocaleDateString()})` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FieldError fieldErrors={fieldErrors} id="ev-eventName" />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="ev-message" className="text-primary font-medium">Why do you want to volunteer for this event?</Label>
                        <Textarea
                          id="ev-message"
                          name="message"
                          maxLength={2000}
                          required
                          onChange={() => clearFieldError('ev-message')}
                          {...fieldErrorProps('ev-message')}
                          className="min-h-[120px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none"
                        />
                        <FieldError fieldErrors={fieldErrors} id="ev-message" />
                      </div>

                      <SubmitButton submitting={submitStatus === 'submitting'} label="Sign Up for this Event" />
                    </form>
                  )}
                </TabsContent>
              </>
            )}
          </div>
        </Tabs>
      </div>
    </section>
  )
}
