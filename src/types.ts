export type Bindings = {
  DB: D1Database;
  VAULT?: R2Bucket; // absent until R2 is enabled and the binding is uncommented
  EMAIL?: { send(msg: { to: string; from: string; subject: string; html: string; text?: string }): Promise<{ messageId: string }> };
  SITE_NAME: string;
  SITE_URL: string;
  DEV_MODE?: string;
  ADMIN_EMAILS?: string;
  EMAIL_FROM: string;
  RESEND_API_KEY?: string;
  DAILY_API_KEY?: string;
  DAILY_DOMAIN?: string;
  DAILY_WEBHOOK_SECRET?: string;
  BUNNY_API_KEY?: string;
  BUNNY_LIBRARY_ID?: string;
  ANTHROPIC_API_KEY?: string;
};

export type Role = 'founding' | 'early' | 'member';
export const ROLES: Role[] = ['founding', 'early', 'member'];
export const ROLE_LABEL: Record<Role, string> = {
  founding: 'Founding couple',
  early: 'Early signup',
  member: 'Member',
};

export type Couple = {
  id: number;
  name: string;
  join_date: string;
  role: Role;
  church: string | null;
  created_at: string;
};

export type User = {
  id: number;
  email: string;
  name: string;
  couple_id: number | null;
  is_admin: number;
  last_seen_at: string | null;
  created_at: string;
};

export type Space = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  kind: 'feed' | 'sessions' | 'vault' | 'track';
  visible_roles: string;
  position: number;
};

export type Post = {
  id: number;
  space_id: number;
  user_id: number | null;
  title: string;
  body: string;
  kind: 'post' | 'replay';
  bunny_video_id: string | null;
  is_draft: number;
  pinned: number;
  created_at: string;
  author_name?: string;
  comment_count?: number;
};

export type Comment = {
  id: number;
  post_id: number;
  user_id: number | null;
  parent_id: number | null;
  body: string;
  created_at: string;
  author_name?: string;
};

export type Resource = {
  id: number;
  title: string;
  description: string | null;
  r2_key: string;
  filename: string;
  content_type: string | null;
  size: number | null;
  visible_roles: string;
  created_at: string;
};

export type Event = {
  id: number;
  title: string;
  description: string | null;
  starts_at: string;
  duration_min: number;
  daily_room_name: string | null;
  daily_room_url: string | null;
  visible_roles: string;
  created_at: string;
};

export type Level = {
  number: number;
  name: string;
  summary: string | null;
  body: string;
  together_step: string;
  bunny_video_id: string | null;
};

export type Replay = {
  id: number;
  event_id: number | null;
  daily_room_name: string | null;
  daily_recording_id: string | null;
  daily_transcript_id: string | null;
  download_url: string | null;
  bunny_video_id: string | null;
  transcript: string | null;
  summary: string | null;
  status: string;
  post_id: number | null;
  error: string | null;
  created_at: string;
};

/** What the request handlers see after the session middleware runs. */
export type Viewer = {
  user: User;
  couple: Couple | null;
  spouse: User | null;
  isAdmin: boolean;
};

export type Variables = {
  viewer: Viewer | null;
};
