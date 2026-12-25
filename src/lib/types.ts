/** Shared domain types for CreateMind (Part 1 core platform). */

export type UserRole = 'user' | 'admin';
export type ModelModality = 'chat' | 'image' | 'video';
export type MessageRole = 'user' | 'assistant' | 'system';
export type MessageStatus = 'complete' | 'partial' | 'error';
export type CreditTxKind = 'signup_grant' | 'usage' | 'admin_adjustment' | 'monthly_grant';
export type CreationStatus = 'pending' | 'processing' | 'completed' | 'failed';
export type Locale = 'en' | 'bn';
export type ThemeMode = 'dark' | 'light';

export interface Profile {
  id: string;
  email: string | null;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  locale: Locale;
  theme: ThemeMode;
  plan_code: string;
  created_at: string;
  updated_at: string;
}

export interface Plan {
  code: string;
  name: string;
  description: string | null;
  monthly_credits: number;
  is_active: boolean;
  features: string[];
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface UserRoleRow {
  user_id: string;
  role: UserRole;
  granted_at: string;
  granted_by: string | null;
}

export interface ModelCatalogItem {
  id: string;
  provider: string;
  model_key: string;
  display_name: string;
  modality: ModelModality;
  license: string | null;
  description: string | null;
  enabled: boolean;
  credit_cost: number;
  requires_premium: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  model_key: string | null;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  user_id: string;
  role: MessageRole;
  content: string;
  status: MessageStatus;
  credits_used: number;
  model_key: string | null;
  created_at: string;
}

export interface CreditAccount {
  user_id: string;
  balance: number;
  lifetime_used: number;
  updated_at: string;
}

export interface CreditTransaction {
  id: string;
  user_id: string;
  amount: number;
  balance_after: number;
  kind: CreditTxKind;
  ref_type: string | null;
  ref_id: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export interface UsageEvent {
  id: string;
  user_id: string;
  action: string;
  model_key: string | null;
  credits: number;
  status: 'success' | 'failed';
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Creation {
  id: string;
  user_id: string;
  kind: ModelModality;
  prompt: string;
  model_key: string | null;
  status: CreationStatus;
  media_url: string | null;
  thumbnail_url: string | null;
  credits_used: number;
  metadata: Record<string, unknown>;
  created_at: string;
}

/** Response of GET /functions/v1/ai-chat — provider configuration status. */
export interface ProviderStatus {
  providers: Record<string, { configured: boolean }>;
  mock_enabled: boolean;
}

/** Streaming events emitted by the ai-chat edge function (NDJSON lines). */
export type ChatStreamEvent =
  | { type: 'start'; conversation_id: string; model_key: string }
  | { type: 'delta'; text: string }
  | { type: 'done'; message: Message; credits_charged: number; balance: number }
  | { type: 'error'; code: string; message: string };
