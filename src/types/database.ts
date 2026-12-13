export type UserRole = 'user' | 'moderator' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'banned' | 'deactivation_requested';
export type PreferredLanguage = string;

export type ReportCategory =
  | 'harassment'
  | 'hate_speech'
  | 'spam'
  | 'misinformation'
  | 'inappropriate_content'
  | 'threats'
  | 'other';

export type ReportStatus = 'pending' | 'under_review' | 'resolved' | 'dismissed';
export type ReportTargetType = 'user' | 'discussion' | 'comment';

export type NotificationType =
  | 'connection_request'
  | 'connection_accepted'
  | 'discussion_reply'
  | 'comment_reply'
  | 'mention'
  | 'community_announcement';

export interface Profile {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  bio: string;
  conversation_topics: string;
  city: string;
  state: string;
  country: string;
  role: UserRole;
  account_status: AccountStatus;
  is_discoverable: boolean;
  email_digest: boolean;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
  interests?: Interest[];
  languages?: PreferredLanguage[];
}

export interface Interest {
  id: string;
  name: string;
  category: string;
  is_custom: boolean;
  created_by: string | null;
  created_at: string;
}

export interface Community {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  cover_url: string | null;
  languages: string;
  channels: string[];
  rules: string[];
  is_private: boolean;
  member_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  is_member?: boolean;
}

export interface Discussion {
  id: string;
  community_id: string;
  author_id: string;
  channel: string;
  title: string;
  content: string;
  tags: string[];
  reaction_count: number;
  comment_count: number;
  is_removed: boolean;
  created_at: string;
  updated_at: string;
  author?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'city'>;
  community?: Pick<Community, 'id' | 'slug' | 'name' | 'category'>;
  has_reacted?: boolean;
}

export interface DiscussionComment {
  id: string;
  discussion_id: string;
  author_id: string;
  parent_id: string | null;
  depth: number;
  content: string;
  reaction_count: number;
  is_removed: boolean;
  created_at: string;
  updated_at: string;
  author?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
  has_reacted?: boolean;
  replies?: DiscussionComment[];
}

export interface Connection {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
  updated_at: string;
  requester?: Profile;
  addressee?: Profile;
}

export interface PersonRecommendation {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  bio: string;
  conversation_topics: string;
  city: string;
  state: string;
  shared_interests: string[];
  shared_interests_count: number;
  shared_communities_count: number;
  languages: string[];
  match_percentage: number;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: NotificationType;
  title: string;
  body: string;
  link_path: string;
  is_read: boolean;
  created_at: string;
  actor?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null;
}

export interface ReportItem {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  category: ReportCategory;
  reason: string;
  status: ReportStatus;
  reviewed_by: string | null;
  resolution_note: string;
  created_at: string;
  updated_at: string;
  reporter?: Pick<Profile, 'id' | 'username' | 'full_name'>;
}

export interface BlockedUserEntry {
  blocker_id: string;
  blocked_id: string;
  created_at: string;
  blocked_profile?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'city'>;
}
