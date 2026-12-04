'use client'

import { useState, useEffect } from 'react'
import { motion } from 'motion/react'
import { CheckCircle2, Loader2, CalendarHeart } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { createClient } from '@/lib/supabase/client'
import type { Event } from '@/lib/types/database'

interface ActionCenterProps {
  events?: Event[]
}

const WING_TO_DEPARTMENT: Record<string, string> = {
  shiksha: 'education',
  education: 'education',
  swasthya: 'health',
  health: 'health',
  prakriti: 'environment',
  environment: 'environment',
  media: 'events',
  events: 'events',
}

const DEPARTMENT_LABELS: Record<string, string> = {
  education: 'Shiksha Wing — Education',
  health: 'Swasthya Wing — Healthcare',
  environment: 'Prakriti Wing — Environment',
  events: 'Media, Tech & Logistics',
}

export function ActionCenter({ events: initialEvents = [] }: ActionCenterProps) {
  const [activeTab, setActiveTab] = useState('volunteer')
  const [selectedDepartment, setSelectedDepartment] = useState('')
  const [highlightDept, setHighlightDept] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [activeEvents, setActiveEvents] = useState<Event[]>(() =>
    (initialEvents || []).filter((e) => e.accepting_volunteers !== false)
  )
  const [loadingEvents, setLoadingEvents] = useState(!initialEvents || initialEvents.length === 0)

  const supabase = createClient()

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
          .order('event_date', { ascending: true })

        if (data) {
          const openEvents = (data as Event[]).filter(
            (e) => e.accepting_volunteers !== false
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
  }, [])

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  const validateFields = (prefix: string, formData: FormData, rules: { field: string; label: string; required?: boolean; type?: 'email' | 'qid' | 'rating' }[]) => {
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
      } else if (rule.type === 'qid' && !/^[0-9]{1,9}$/.test(val)) {
        errors[key] = 'Q-ID must be 1 to 9 digits.'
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

  const FieldError = ({ id }: { id: string }) =>
    fieldErrors[id] ? (
      <p id={`${id}-error`} role="alert" className="text-xs text-red-600 font-sans">
        {fieldErrors[id]}
      </p>
    ) : null

  const handleVolunteerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    const formData = new FormData(form)

    const ok = validateFields('v', formData, [
      { field: 'name', label: 'Full Name', required: true },
      { field: 'email', label: 'Email Address', required: true, type: 'email' },
      { field: 'qid', label: 'Q-ID', required: true, type: 'qid' },
      { field: 'message', label: 'Motivation', required: true },
    ])
    if (!ok) return

    setSubmitStatus('submitting')
    setErrorMessage('')
    const qid = (formData.get('qid') as string)?.trim() || null
    const department = selectedDepartment || (formData.get('department') as string) || null

    const { error } = await supabase.from('submissions').insert({
      submission_type: 'volunteer',
      name: formData.get('name') as string,
      email: formData.get('email') as string,
      qid,
      phone: (formData.get('phone') as string) || null,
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
    form.reset()
    setTimeout(() => setSubmitStatus('idle'), 3000)
  }

  const handleResourceSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    const formData = new FormData(form)

    const ok = validateFields('rd', formData, [
      { field: 'name', label: 'Full Name', required: true },
      { field: 'email', label: 'Email Address', required: true, type: 'email' },
      { field: 'qid', label: 'Q-ID', type: 'qid' },
      { field: 'resourceType', label: 'Resource Type', required: true },
      { field: 'message', label: 'Additional Details', required: true },
    ])
    if (!ok) return

    setSubmitStatus('submitting')
    setErrorMessage('')
    const qid = (formData.get('qid') as string)?.trim() || null

    const { error } = await supabase.from('submissions').insert({
      submission_type: 'resource',
      name: formData.get('name') as string,
      email: formData.get('email') as string,
      qid,
      resource_type: formData.get('resourceType') as string,
      message_content: formData.get('message') as string,
    })

    if (error) {
      setSubmitStatus('error')
      setErrorMessage('Something went wrong. Please try again.')
      console.error('Resource submission error:', error)
      return
    }

    setSubmitStatus('success')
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
      { field: 'eventName', label: 'Target Event', required: true },
      { field: 'message', label: 'Motivation', required: true },
    ])
    if (!ok) return

    setSubmitStatus('submitting')
    setErrorMessage('')
    const eventName = formData.get('eventName') as string
    const matchedEvent = activeEvents.find((ev) => ev.title === eventName)
    const qid = (formData.get('qid') as string)?.trim() || null

    const { error } = await supabase.from('event_volunteers').insert({
      name: formData.get('name') as string,
      email: formData.get('email') as string,
      qid,
      phone: (formData.get('phone') as string) || null,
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

  const SubmitButton = ({ label }: { label: string }) => (
    <button
      type="submit"
      disabled={submitStatus === 'submitting'}
      className="w-full bg-primary text-white hover:bg-primary/90 py-3 rounded-xl font-medium transition-colors font-sans mt-4 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
    >
      {submitStatus === 'submitting' ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          Submitting...
        </>
      ) : (
        label
      )}
    </button>
  )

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
                value="resources"
                className="rounded-full px-6 py-2 border border-primary/20 data-[state=active]:bg-primary data-[state=active]:text-white font-sans text-sm md:text-base whitespace-nowrap transition-all"
              >
                Resource Drive Gateway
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
                          required
                          onChange={() => clearFieldError('v-name')}
                          {...fieldErrorProps('v-name')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError id="v-name" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="v-email" className="text-primary font-medium">Email Address</Label>
                        <Input
                          id="v-email"
                          name="email"
                          type="email"
                          required
                          onChange={() => clearFieldError('v-email')}
                          {...fieldErrorProps('v-email')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError id="v-email" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="v-qid" className="text-primary font-medium">Q-ID</Label>
                        <Input
                          id="v-qid"
                          name="qid"
                          type="text"
                          inputMode="numeric"
                          maxLength={9}
                          pattern="[0-9]{1,9}"
                          required
                          onChange={() => clearFieldError('v-qid')}
                          onInput={(e) => {
                            e.currentTarget.value = e.currentTarget.value.replace(/[^0-9]/g, '').slice(0, 9);
                          }}
                          {...fieldErrorProps('v-qid')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError id="v-qid" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="v-phone" className="text-primary font-medium">Phone Number</Label>
                        <Input id="v-phone" name="phone" type="tel" className="input-glow border-primary/20 focus-visible:ring-primary font-sans" />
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
                          <SelectItem value="education">Shiksha Wing — Education</SelectItem>
                          <SelectItem value="health">Swasthya Wing — Healthcare</SelectItem>
                          <SelectItem value="environment">Prakriti Wing — Environment</SelectItem>
                          <SelectItem value="events">Media, Tech &amp; Logistics</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="v-message" className="text-primary font-medium">Motivation</Label>
                      <Textarea
                        id="v-message"
                        name="message"
                        required
                        onChange={() => clearFieldError('v-message')}
                        {...fieldErrorProps('v-message')}
                        className="min-h-[120px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none"
                      />
                      <FieldError id="v-message" />
                    </div>

                    <SubmitButton label="Submit Application" />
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
                          required
                          onChange={() => clearFieldError('r-name')}
                          {...fieldErrorProps('r-name')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError id="r-name" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="r-email" className="text-primary font-medium">Email Address</Label>
                        <Input
                          id="r-email"
                          name="email"
                          type="email"
                          required
                          onChange={() => clearFieldError('r-email')}
                          {...fieldErrorProps('r-email')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError id="r-email" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="r-qid" className="text-primary font-medium">Q-ID</Label>
                        <Input
                          id="r-qid"
                          name="qid"
                          type="text"
                          inputMode="numeric"
                          maxLength={9}
                          pattern="[0-9]{1,9}"
                          onChange={() => clearFieldError('r-qid')}
                          onInput={(e) => {
                            e.currentTarget.value = e.currentTarget.value.replace(/[^0-9]/g, '').slice(0, 9);
                          }}
                          {...fieldErrorProps('r-qid')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError id="r-qid" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="r-rating" className="text-primary font-medium">Rating (1-5)</Label>
                        <Input
                          id="r-rating"
                          name="rating"
                          type="number"
                          min="1"
                          max="5"
                          required
                          onChange={() => clearFieldError('r-rating')}
                          {...fieldErrorProps('r-rating')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans max-w-[120px]"
                        />
                        <FieldError id="r-rating" />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="r-review" className="text-primary font-medium">Your Review</Label>
                      <Textarea
                        id="r-review"
                        name="review"
                        required
                        onChange={() => clearFieldError('r-review')}
                        {...fieldErrorProps('r-review')}
                        className="min-h-[150px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none"
                      />
                      <FieldError id="r-review" />
                    </div>

                    <SubmitButton label="Submit Review" />
                  </form>
                </TabsContent>

                {/* ──────────── RESOURCE DRIVE GATEWAY ──────────── */}
                <TabsContent value="resources" className="mt-0">
                  <form noValidate onSubmit={handleResourceSubmit} className="space-y-6">
                    <div className="bg-[#FFF0F5] p-4 rounded-xl border border-[#FF8DA1]/30 mb-6">
                      <p className="text-sm font-sans text-primary">
                        <strong>Current Needs:</strong> We are currently accepting clean clothes, gently used books, unused stationery, and non-perishable food items.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="rd-name" className="text-primary font-medium">Full Name</Label>
                        <Input
                          id="rd-name"
                          name="name"
                          required
                          onChange={() => clearFieldError('rd-name')}
                          {...fieldErrorProps('rd-name')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError id="rd-name" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="rd-email" className="text-primary font-medium">Email Address</Label>
                        <Input
                          id="rd-email"
                          name="email"
                          type="email"
                          required
                          onChange={() => clearFieldError('rd-email')}
                          {...fieldErrorProps('rd-email')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError id="rd-email" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="rd-qid" className="text-primary font-medium">Q-ID</Label>
                        <Input
                          id="rd-qid"
                          name="qid"
                          type="text"
                          inputMode="numeric"
                          maxLength={9}
                          pattern="[0-9]{1,9}"
                          onChange={() => clearFieldError('rd-qid')}
                          onInput={(e) => {
                            e.currentTarget.value = e.currentTarget.value.replace(/[^0-9]/g, '').slice(0, 9);
                          }}
                          {...fieldErrorProps('rd-qid')}
                          className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                        />
                        <FieldError id="rd-qid" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="rd-type" className="text-primary font-medium">Resource Type</Label>
                        <Select name="resourceType" required onValueChange={() => clearFieldError('rd-resourceType')}>
                          <SelectTrigger
                            id="rd-type"
                            {...fieldErrorProps('rd-resourceType')}
                            className="input-glow border-primary/20 focus:ring-primary font-sans"
                          >
                            <SelectValue placeholder="Select what you're donating" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="books">Books</SelectItem>
                            <SelectItem value="clothes">Clothes</SelectItem>
                            <SelectItem value="stationery">Stationery</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                        <FieldError id="rd-resourceType" />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="rd-message" className="text-primary font-medium">Additional Details</Label>
                      <Textarea
                        id="rd-message"
                        name="message"
                        required
                        onChange={() => clearFieldError('rd-message')}
                        {...fieldErrorProps('rd-message')}
                        className="min-h-[100px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none"
                      />
                      <FieldError id="rd-message" />
                    </div>

                    <SubmitButton label="Pledge Donation" />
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
                            required
                            onChange={() => clearFieldError('ev-name')}
                            {...fieldErrorProps('ev-name')}
                            className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                          />
                          <FieldError id="ev-name" />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="ev-email" className="text-primary font-medium">Email Address</Label>
                          <Input
                            id="ev-email"
                            name="email"
                            type="email"
                            required
                            onChange={() => clearFieldError('ev-email')}
                            {...fieldErrorProps('ev-email')}
                            className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                          />
                          <FieldError id="ev-email" />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <Label htmlFor="ev-qid" className="text-primary font-medium">Q-ID</Label>
                          <Input
                            id="ev-qid"
                            name="qid"
                            type="text"
                            inputMode="numeric"
                            maxLength={9}
                            pattern="[0-9]{1,9}"
                            required
                            onChange={() => clearFieldError('ev-qid')}
                            onInput={(e) => {
                              e.currentTarget.value = e.currentTarget.value.replace(/[^0-9]/g, '').slice(0, 9);
                            }}
                            {...fieldErrorProps('ev-qid')}
                            className="input-glow border-primary/20 focus-visible:ring-primary font-sans"
                          />
                          <FieldError id="ev-qid" />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="ev-phone" className="text-primary font-medium">Phone Number</Label>
                          <Input id="ev-phone" name="phone" type="tel" className="input-glow border-primary/20 focus-visible:ring-primary font-sans" />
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
                        <FieldError id="ev-eventName" />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="ev-message" className="text-primary font-medium">Why do you want to volunteer for this event?</Label>
                        <Textarea
                          id="ev-message"
                          name="message"
                          required
                          onChange={() => clearFieldError('ev-message')}
                          {...fieldErrorProps('ev-message')}
                          className="min-h-[120px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none"
                        />
                        <FieldError id="ev-message" />
                      </div>

                      <SubmitButton label="Sign Up for this Event" />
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
