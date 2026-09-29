'use client'

import { useState } from 'react'
import { motion } from 'motion/react'
import { CheckCircle2 } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from '@/lib/utils'

export function ActionCenter() {
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success'>('idle')

  const handleSubmit = (e: React.FormEvent, formName: string) => {
    e.preventDefault()
    
    // Get form data
    const formData = new FormData(e.currentTarget as HTMLFormElement)
    const data = Object.fromEntries(formData.entries())
    
    console.log(`Submitting ${formName}:`, data)
    
    setSubmitStatus('success')
    const form = e.target as HTMLFormElement
    form.reset()
    
    setTimeout(() => {
      setSubmitStatus('idle')
    }, 3000)
  }

  return (
    <section className="w-full py-20 bg-background text-primary" id="action-center">
      <div className="container px-4 md:px-6 mx-auto max-w-4xl">
        <motion.div 
          className="text-center mb-12"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <h2 className="text-4xl md:text-5xl font-[family-name:var(--font-heading)] mb-4 text-primary">Get Involved</h2>
          <p className="text-lg text-primary/80 font-sans max-w-2xl mx-auto">
            Choose how you want to make a difference
          </p>
        </motion.div>

        <Tabs defaultValue="volunteer" className="w-full">
          <div className="flex justify-center mb-8 overflow-x-auto pb-2">
            <TabsList className="bg-transparent h-auto p-0 gap-2">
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
            </TabsList>
          </div>

          <div className="bg-white rounded-tl-[40px] rounded-br-[40px] rounded-tr-xl rounded-bl-xl p-6 md:p-10 shadow-sm border border-[#FF8DA1]/20">
            {submitStatus === 'success' ? (
              <motion.div 
                className="flex flex-col items-center justify-center py-16 text-center space-y-4"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <CheckCircle2 className="w-16 h-16 text-[#FF8DA1]" />
                <h3 className="text-2xl font-[family-name:var(--font-heading)] text-primary">Thank You!</h3>
                <p className="text-primary/70 font-sans">Your submission has been received successfully.</p>
              </motion.div>
            ) : (
              <>
                <TabsContent value="volunteer" className="mt-0">
                  <form onSubmit={(e) => handleSubmit(e, 'Volunteer')} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="v-name" className="text-primary font-medium">Full Name</Label>
                        <Input id="v-name" name="name" required className="input-glow border-primary/20 focus-visible:ring-primary font-sans" placeholder="Jane Doe" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="v-email" className="text-primary font-medium">Email Address</Label>
                        <Input id="v-email" name="email" type="email" required className="input-glow border-primary/20 focus-visible:ring-primary font-sans" placeholder="jane@example.com" />
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="v-phone" className="text-primary font-medium">Phone Number</Label>
                        <Input id="v-phone" name="phone" type="tel" className="input-glow border-primary/20 focus-visible:ring-primary font-sans" placeholder="+91 98765 43210" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="v-dept" className="text-primary font-medium">Department of Interest</Label>
                        <Select name="department">
                          <SelectTrigger id="v-dept" className="input-glow border-primary/20 focus:ring-primary font-sans">
                            <SelectValue placeholder="Select department" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="education">Education</SelectItem>
                            <SelectItem value="health">Healthcare</SelectItem>
                            <SelectItem value="environment">Environment</SelectItem>
                            <SelectItem value="events">Events & Organizing</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="v-message" className="text-primary font-medium">Motivation</Label>
                      <Textarea 
                        id="v-message" 
                        name="message" 
                        required 
                        className="min-h-[120px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none" 
                        placeholder="Why do you want to join us?" 
                      />
                    </div>
                    
                    <button 
                      type="submit" 
                      className="w-full bg-primary text-white hover:bg-primary/90 py-3 rounded-xl font-medium transition-colors font-sans mt-4"
                    >
                      Submit Application
                    </button>
                  </form>
                </TabsContent>

                <TabsContent value="review" className="mt-0">
                  <form onSubmit={(e) => handleSubmit(e, 'Review')} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="r-name" className="text-primary font-medium">Full Name</Label>
                        <Input id="r-name" name="name" required className="input-glow border-primary/20 focus-visible:ring-primary font-sans" placeholder="Jane Doe" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="r-email" className="text-primary font-medium">Email Address</Label>
                        <Input id="r-email" name="email" type="email" required className="input-glow border-primary/20 focus-visible:ring-primary font-sans" placeholder="jane@example.com" />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="r-rating" className="text-primary font-medium">Rating (1-5)</Label>
                      <Input id="r-rating" name="rating" type="number" min="1" max="5" required className="input-glow border-primary/20 focus-visible:ring-primary font-sans max-w-[100px]" placeholder="5" />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="r-review" className="text-primary font-medium">Your Review</Label>
                      <Textarea 
                        id="r-review" 
                        name="review" 
                        required 
                        className="min-h-[150px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none" 
                        placeholder="Share your experience working with or being helped by PAHAL..." 
                      />
                    </div>
                    
                    <button 
                      type="submit" 
                      className="w-full bg-primary text-white hover:bg-primary/90 py-3 rounded-xl font-medium transition-colors font-sans mt-4"
                    >
                      Submit Review
                    </button>
                  </form>
                </TabsContent>

                <TabsContent value="resources" className="mt-0">
                  <form onSubmit={(e) => handleSubmit(e, 'Resource Drive')} className="space-y-6">
                    <div className="bg-[#FFF0F5] p-4 rounded-xl border border-[#FF8DA1]/30 mb-6">
                      <p className="text-sm font-sans text-primary">
                        <strong>Current Needs:</strong> We are currently accepting clean clothes, gently used books, unused stationery, and non-perishable food items.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="rd-name" className="text-primary font-medium">Full Name</Label>
                        <Input id="rd-name" name="name" required className="input-glow border-primary/20 focus-visible:ring-primary font-sans" placeholder="Jane Doe" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="rd-email" className="text-primary font-medium">Email Address</Label>
                        <Input id="rd-email" name="email" type="email" required className="input-glow border-primary/20 focus-visible:ring-primary font-sans" placeholder="jane@example.com" />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="rd-type" className="text-primary font-medium">Resource Type</Label>
                      <Select name="resourceType" required>
                        <SelectTrigger id="rd-type" className="input-glow border-primary/20 focus:ring-primary font-sans">
                          <SelectValue placeholder="Select what you're donating" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="books">Books</SelectItem>
                          <SelectItem value="clothes">Clothes</SelectItem>
                          <SelectItem value="stationery">Stationery</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="rd-message" className="text-primary font-medium">Additional Details</Label>
                      <Textarea 
                        id="rd-message" 
                        name="message" 
                        required 
                        className="min-h-[100px] input-glow border-primary/20 focus-visible:ring-primary font-sans resize-none" 
                        placeholder="Please describe the condition and quantity of items..." 
                      />
                    </div>
                    
                    <button 
                      type="submit" 
                      className="w-full bg-primary text-white hover:bg-primary/90 py-3 rounded-xl font-medium transition-colors font-sans mt-4"
                    >
                      Pledge Donation
                    </button>
                  </form>
                </TabsContent>
              </>
            )}
          </div>
        </Tabs>
      </div>
    </section>
  )
}
