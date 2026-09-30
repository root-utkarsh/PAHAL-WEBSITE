export type Event = {
  id: string;
  title: string;
  category: "sunday_visit" | "mega_drive" | "ankuran" | "guest_lecture" | "awareness_event";
  description: string | null;
  event_date: string;
  image_url: string | null;
  is_featured: boolean;
  created_at: string;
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
  type: "volunteer" | "review" | "resource";
  name: string;
  email: string;
  phone: string | null;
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
      events: {
        Row: Event;
        Insert: Omit<Event, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<Event, "id">>;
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
