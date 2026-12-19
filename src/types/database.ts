export type UserRole = 'user' | 'moderator' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'banned' | 'deactivation_requested';
export type PreferredLanguage = string;

export type ModerationStatus = 'pending' | 'approved' | 'quarantined' | 'rejected' | 'csam_hold';

export type ReportCategory =
  | 'harassment'
  | 'hate_speech'
  | 'spam'
  | 'misinformation'
  | 'inappropriate_content'
  | 'sexual_content'
  | 'nudity_adult'
  | 'child_safety'
  | 'threats'
  | 'other';

export type ReportStatus = 'pending' | 'under_review' | 'resolved' | 'dismissed';
export type ReportTargetType = 'user' | 'discussion' | 'comment' | 'community' | 'ai_intervention';

export type NotificationType =
  | 'connection_request'
  | 'connection_accepted'
  | 'discussion_reply'
  | 'comment_reply'
  | 'mention'
  | 'community_announcement'
  | 'direct_message'
  | 'ai_intervention';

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
  moderation_status?: ModerationStatus;
  moderation_reason?: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  violation_count?: number;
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
  banner_url?: string | null;
  languages: string;
  channels: string[];
  rules: string[];
  is_private: boolean;
  member_count: number;
  moderation_status?: ModerationStatus;
  moderation_reason?: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  is_member?: boolean;
}

export interface DiscussionMediaItem {
  id: string;
  media_type: 'image' | 'video';
  public_url: string;
  mime_type: string;
  moderation_status?: ModerationStatus;
}

export interface Discussion {
  id: string;
  community_id: string;
  author_id: string;
  channel: string;
  title: string;
  content: string;
  tags: string[];
  media_items?: DiscussionMediaItem[];
  sticker_id?: string | null;
  sticker_url?: string | null;
  reaction_count: number;
  comment_count: number;
  is_removed: boolean;
  moderation_status?: ModerationStatus;
  moderation_reason?: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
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
  sticker_id?: string | null;
  sticker_url?: string | null;
  reaction_count: number;
  is_removed: boolean;
  moderation_status?: ModerationStatus;
  moderation_reason?: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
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

export interface MediaSubmission {
  id: string;
  user_id: string;
  purpose: 'avatar' | 'community_banner' | 'discussion_media';
  media_type: 'image' | 'video';
  target_id: string | null;
  quarantine_bucket: string;
  quarantine_path: string;
  public_bucket: string | null;
  public_path: string | null;
  public_url: string | null;
  mime_type: string;
  file_size_bytes: number;
  sha256_hash: string;
  associated_text: string;
  frame_count: number;
  moderation_status: ModerationStatus;
  moderation_reason: string;
  highest_risk_category: string;
  highest_risk_score: number;
  ai_provider: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
  uploader?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'violation_count' | 'account_status'>;
}

export interface ModerationAppeal {
  id: string;
  user_id: string;
  target_type: 'media' | 'discussion' | 'comment' | 'profile' | 'community';
  target_id: string;
  original_reason: string;
  appeal_message: string;
  status: 'pending' | 'approved' | 'denied';
  reviewer_notes: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  appellant?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
}

export interface ModerationAuditLog {
  id: string;
  actor_id: string | null;
  actor_type: 'system_ai' | 'moderator' | 'admin' | 'user';
  action: string;
  target_type: string;
  target_id: string | null;
  previous_status: string | null;
  new_status: string | null;
  reason: string;
  metadata: Record<string, unknown>;
  created_at: string;
  actor?: Pick<Profile, 'id' | 'username' | 'full_name'> | null;
}

export interface CsamIncident {
  id: string;
  user_id: string | null;
  media_submission_id: string | null;
  detection_source: string;
  sha256_hash: string;
  quarantine_path: string;
  severity: 'critical' | 'suspected';
  escalation_status: 'quarantined_pending_escalation' | 'escalated_ncmec' | 'cleared_false_positive';
  evidence_metadata: Record<string, unknown>;
  notes: string;
  escalated_at: string | null;
  handled_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface StickerItem {
  id: string;
  creator_id: string;
  name: string;
  tags: string[];
  submission_id: string | null;
  public_url: string | null;
  mime_type: string;
  moderation_status: ModerationStatus;
  moderation_reason: string;
  usage_count: number;
  created_at: string;
  updated_at: string;
}

export type AIMode =
  | 'conversation_revival'
  | 'perspective_bridge'
  | 'devils_advocate'
  | 'knowledge_connector'
  | 'fact_explorer';

export type AITriggerSource =
  | 'message_rule'
  | 'inactivity_cron'
  | 'explicit_request'
  | 'another_perspective'
  | 'clarification'
  | 'fact_check';

export type ClaimClassification =
  | 'established_evidence'
  | 'supported_interpretation'
  | 'emerging_research'
  | 'unverified_claim'
  | 'personal_opinion'
  | 'philosophical_proposition';

export interface AIPerspectiveItem {
  label: string;
  viewpoint: string;
  reasoning: string;
  assumptions?: string[];
}

export interface AIStructuredPayload {
  // Perspective Bridge
  main_disagreement?: string;
  participant_a_reasoning?: string;
  participant_b_reasoning?: string;
  underlying_assumptions?: string[];
  points_of_agreement?: string[];
  points_requiring_clarification?: string[];
  // Devil's Advocate
  original_claim?: string;
  alternative_perspective?: string;
  supporting_reasoning?: string;
  evidence_or_uncertainty?: string;
  // Knowledge Connector
  disciplines?: string[];
  intellectual_connection?: string;
  // Fact Explorer
  claim_classification?: ClaimClassification;
  retrieved_evidence?: Array<{ title: string; source: string; url: string; snippet: string }>;
  model_interpretation?: string;
}

export interface Conversation {
  id: string;
  participant_one_id: string;
  participant_two_id: string;
  created_by: string;
  message_count: number;
  last_message_at: string | null;
  last_message_sender_id: string | null;
  last_message_preview: string;
  deleted_for_participant_one_at: string | null;
  deleted_for_participant_two_at: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  participant_one?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'city' | 'account_status'>;
  participant_two?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'city' | 'account_status'>;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  reply_to_message_id: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  sender?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
}

export interface AIConversationSettings {
  id: string;
  conversation_id: string;
  participant_one_id: string;
  participant_two_id: string;
  participant_one_consent: boolean;
  participant_one_consent_at: string | null;
  participant_two_consent: boolean;
  participant_two_consent_at: string | null;
  participant_one_enabled: boolean;
  participant_two_enabled: boolean;
  paused_until: string | null;
  paused_by: string | null;
  revival_enabled: boolean;
  perspective_bridge_enabled: boolean;
  devils_advocate_enabled: boolean;
  knowledge_connector_enabled: boolean;
  fact_explorer_enabled: boolean;
  revival_inactivity_minutes: number;
  revival_min_messages: number;
  cooldown_seconds: number;
  history_window_size: number;
  retention_days: number;
  active_lock_until: string | null;
  last_intervention_at: string | null;
  last_analyzed_message_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AIFeedback {
  id: string;
  intervention_id: string;
  conversation_id: string;
  user_id: string;
  rating: 'helpful' | 'not_helpful';
  reason: string;
  created_at: string;
  updated_at: string;
}

export interface AIIntervention {
  id: string;
  conversation_id: string;
  triggered_by_user_id: string | null;
  trigger_source: AITriggerSource;
  mode: AIMode;
  confidence: number;
  topic: string;
  summary: string;
  perspectives: AIPerspectiveItem[];
  message: string;
  suggested_question: string;
  sources_needed: boolean;
  structured_payload: AIStructuredPayload;
  context_fingerprint: string;
  last_message_id: string | null;
  is_dismissed: boolean;
  dismissed_by: string | null;
  dismissed_at: string | null;
  is_reported: boolean;
  expires_at: string;
  created_at: string;
  feedback?: AIFeedback[];
}

export interface AIConversationEvent {
  id: string;
  conversation_id: string;
  actor_user_id: string | null;
  event_type: string;
  mode: string | null;
  reason_code: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AIUsageLimit {
  id: string;
  scope_type: 'user' | 'conversation';
  scope_id: string;
  window_date: string;
  requests_count: number;
  interventions_count: number;
  tokens_used: number;
  last_request_at: string | null;
  cooldown_until: string | null;
  updated_at: string;
}
