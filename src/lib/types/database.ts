export type ProfileRole = "student" | "core_team" | "admin";

export type Profile = {
  id: string;
  qid: string | null;
  full_name: string | null;
  email: string | null;
  course: string | null;
  section: string | null;
  phone_number: string | null;
  batch: string | null;
  wing: string | null;
  role: ProfileRole;
  is_onboarded: boolean;
  created_at: string;
};

export type EventReportSection = {
  heading: string;
  body: string;
};

export type Event = {
  id: string;
  title: string;
  category:
    | "sunday_visit"
    | "mega_drive"
    | "blood_donation"
    | "ankuran"
    | "guest_lecture"
    | "awareness_event";
  description: string | null;
  event_date: string;
  image_url: string | null;
  is_featured: boolean;
  is_hidden?: boolean;
  accepting_volunteers?: boolean;
  is_registration_open?: boolean;
  max_capacity?: number | null;
  slug?: string | null;
  place?: string | null;
  time_range?: string | null;
  participants_count_label?: string | null;
  community_focus?: string | null;
  focus_tag?: string | null;
  academic_year?: string | null;
  report_sections?: EventReportSection[] | null;
  closing_line?: string | null;
  created_at: string;
};

export type EventImage = {
  id: string;
  event_id: string;
  url: string;
  public_id: string;
  width: number | null;
  height: number | null;
  position: number;
  caption: string | null;
  created_at: string;
};

export type EventWithGallerySummary = Event & {
  extra_image_count?: number;
  cover_width?: number | null;
  cover_height?: number | null;
};

export type EventRegistrationStatus = "registered" | "attended" | "cancelled";

export type AttendanceStatus = "registered" | "attended" | "absent";

export type CertStatus =
  | "none"
  | "pending"
  | "processing"
  | "sent"
  | "failed"
  | "needs_review"
  | "revoked";

export type EmailStatus =
  | "pending"
  | "accepted"
  | "delivered"
  | "soft_bounce"
  | "bounced";

export type CertSnapshot = {
  full_name: string;
  qid: string;
  course: string;
  batch: string;
  event_title: string;
  event_date: string;
  issue_date: string;
  template_version: string;
};

export type EventRegistration = {
  id: string;
  event_id: string;
  user_id: string;
  status: EventRegistrationStatus;
  attendance_status: AttendanceStatus;
  attended_at: string | null;
  marked_by: string | null;
  certificate_code: string | null;
  cert_status: CertStatus;
  email_status: EmailStatus;
  drive_file_id: string | null;
  storage_year: number | null;
  brevo_message_id: string | null;
  claim_token: string | null;
  processing_started_at: string | null;
  email_attempted_at: string | null;
  attempt_count: number;
  issued_at: string | null;
  last_error: string | null;
  cert_snapshot: CertSnapshot | null;
  registered_at: string;
};

export type AuditLog = {
  id: string;
  created_at: string;
  actor_id: string | null;
  actor_label: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  ip: string | null;
};

export type EmailQuotaLog = {
  id: string;
  registration_id: string;
  reserved_at: string;
};

export type SundayVisitApprovalStatus = "pending" | "approved" | "rejected";

export type SundayVisit = {
  id: string;
  user_id: string;
  visit_date: string;
  village_name: string;
  hours_logged: number;
  notes: string | null;
  approval_status: SundayVisitApprovalStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at?: string;
};

export type TeamMember = {
  id: string;
  name: string;
  role: string;
  department: string | null;
  status: "active" | "alumni";
  graduation_year: number | null;
  image_url: string | null;
  display_order: number;
  profile_id?: string | null;
  created_at: string;
};

export type Achievement = {
  id: string;
  title: string;
  awarding_body: string | null;
  year: number;
  description: string | null;
  created_at: string;
};

export type Submission = {
  id: string;
  submission_type: "volunteer" | "review" | "resource" | "cause_pledge";
  name: string;
  email: string | null;
  qid?: string | null;
  course_or_qid?: string | null;
  phone: string | null;
  department: string | null;
  rating: number | null;
  resource_type: string | null;
  cause_id?: string | null;
  cause_title?: string | null;
  pledge_quantity?: number | null;
  message_content: string | null;
  message: string | null;
  status: "pending" | "reviewed" | "approved";
  created_at: string;
  type?: string;
};

export type Cause = {
  id: string;
  title: string;
  description: string | null;
  unit_label: string;
  target_count: number;
  pledged_count: number;
  is_active: boolean;
  display_order: number;
  created_at: string;
};

export type EventVolunteer = {
  id: string;
  name: string;
  email: string;
  qid?: string | null;
  phone: string | null;
  event_name: string;
  event_id?: string | null;
  message: string | null;
  status: "pending" | "reviewed" | "approved";
  created_at: string;
};

export type SiteConfig = {
  key: string;
  value: unknown;
  updated_at: string;
};

export type Stat = {
  id: string;
  label: string;
  value: string;
  icon: string | null;
  display_order: number;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Partial<Omit<Profile, "is_onboarded">> & { id: string };
        Update: Partial<Omit<Profile, "id" | "is_onboarded">>;
      };
      events: {
        Row: Event;
        Insert: Omit<Event, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<Event, "id">>;
      };
      event_registrations: {
        Row: EventRegistration;
        Insert: Omit<
          EventRegistration,
          | "id"
          | "registered_at"
          | "cert_status"
          | "email_status"
          | "attempt_count"
        > & {
          id?: string;
          registered_at?: string;
          cert_status?: CertStatus;
          email_status?: EmailStatus;
          attempt_count?: number;
        };
        Update: Partial<Omit<EventRegistration, "id">>;
      };
      email_quota_log: {
        Row: EmailQuotaLog;
        Insert: Omit<EmailQuotaLog, "id" | "reserved_at"> & {
          id?: string;
          reserved_at?: string;
        };
        Update: Partial<Omit<EmailQuotaLog, "id">>;
      };
      sunday_visits: {
        Row: SundayVisit;
        Insert: Omit<
          SundayVisit,
          "id" | "approval_status" | "reviewed_by" | "reviewed_at" | "created_at"
        > & {
          id?: string;
          approval_status?: SundayVisitApprovalStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Omit<SundayVisit, "id">>;
      };
      causes: {
        Row: Cause;
        Insert: Omit<Cause, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<Cause, "id">>;
      };
      team_members: {
        Row: TeamMember;
        Insert: Omit<TeamMember, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<TeamMember, "id">>;
      };
      achievements: {
        Row: Achievement;
        Insert: Omit<Achievement, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<Achievement, "id">>;
      };
      submissions: {
        Row: Submission;
        Insert: Omit<Submission, "id" | "created_at" | "status"> & {
          id?: string;
          created_at?: string;
          status?: string;
        };
        Update: Partial<Omit<Submission, "id">>;
      };
      event_volunteers: {
        Row: EventVolunteer;
        Insert: Omit<EventVolunteer, "id" | "created_at" | "status"> & {
          id?: string;
          created_at?: string;
          status?: string;
        };
        Update: Partial<Omit<EventVolunteer, "id">>;
      };
      site_config: {
        Row: SiteConfig;
        Insert: Omit<SiteConfig, "updated_at"> & { updated_at?: string };
        Update: Partial<SiteConfig>;
      };
      stats: {
        Row: Stat;
        Insert: Omit<Stat, "id"> & { id?: string };
        Update: Partial<Omit<Stat, "id">>;
      };
    };
  };
};
