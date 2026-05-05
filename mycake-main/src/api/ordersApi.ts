import { CakeSelectionState } from '../types/cake';
import { NativeModules, Platform } from 'react-native';

export type RemoteOrderStatus = 'pending' | 'prepared' | 'delivered';

export interface RemoteOrderStatusEvent {
  status: RemoteOrderStatus;
  status_label: string;
  changed_by: string;
  changed_by_label: string;
  note: string;
  created_at: string;
}

export interface RemoteOrder {
  public_id: string;
  customer_name: string;
  customer_phone: string;
  order_link: string;
  summary_text: string;
  selection_payload: CakeSelectionState;
  estimated_price: string;
  estimated_prep_minutes: number;
  model_image_url: string;
  status: RemoteOrderStatus;
  status_label: string;
  status_history: RemoteOrderStatusEvent[];
  assigned_chef?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  telegram_dispatched?: boolean;
  telegram_error?: string;
}

export interface CreateOrderPayload {
  customer_name?: string;
  customer_phone: string;
  order_link?: string;
  summary_text: string;
  selection_payload: CakeSelectionState;
  estimated_price: number;
  estimated_prep_minutes: number;
  model_image_url?: string;
  model_image_base64?: string;
  notes?: string;
}

const DEFAULT_API_BASE_URL = 'http://10.0.2.2:8000/api';

let activeApiBaseUrl: string | null = null;

const trimTrailingSlash = (value: string): string => value.replace(/\/$/, '');

const getHostFromScriptUrl = (): string | null => {
  const scriptUrl = NativeModules?.SourceCode?.scriptURL;
  if (!scriptUrl || typeof scriptUrl !== 'string') {
    return null;
  }

  try {
    return new URL(scriptUrl).hostname || null;
  } catch {
    const match = scriptUrl.match(/https?:\/\/([^/:]+)/i);
    return match?.[1] ?? null;
  }
};

const dedupe = (items: string[]): string[] => {
  const unique = new Set<string>();
  for (const item of items) {
    if (item) {
      unique.add(trimTrailingSlash(item));
    }
  }
  return Array.from(unique);
};

const getCandidateApiBases = (): string[] => {
  const configuredBase = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (configuredBase) {
    return [trimTrailingSlash(configuredBase)];
  }

  const hostFromMetro = getHostFromScriptUrl();
  const candidates: string[] = [];

  if (hostFromMetro && hostFromMetro !== 'localhost' && hostFromMetro !== '172.20.10.2') {
    candidates.push(`http://${hostFromMetro}:8000/api`);
  }

  if (Platform.OS === 'android') {
    candidates.push('http://10.0.2.2:8000/api');
  }

  candidates.push('http://172.20.10.2:8000/api');
  candidates.push('http://localhost:8000/api');
  candidates.push(DEFAULT_API_BASE_URL);

  return dedupe(candidates);
};

const isLikelyNetworkFailure = (error: unknown): boolean => {
  if (error instanceof TypeError) {
    return true;
  }
  const errorText = String(error ?? '').toLowerCase();
  return (
    errorText.includes('network request failed') ||
    errorText.includes('failed to fetch') ||
    errorText.includes('connection refused')
  );
};

const requestJson = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const bases = activeApiBaseUrl ? [activeApiBaseUrl, ...getCandidateApiBases()] : getCandidateApiBases();
  const attempts = dedupe(bases);

  let lastError: Error | null = null;
  for (const baseUrl of attempts) {
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers ?? {}),
        },
      });

      if (!response.ok) {
        const bodyText = await response.text();
        throw new Error(`Request failed (${response.status}) via ${baseUrl}: ${bodyText || response.statusText}`);
      }

      activeApiBaseUrl = baseUrl;
      return (await response.json()) as T;
    } catch (error) {
      if (!isLikelyNetworkFailure(error)) {
        throw error instanceof Error ? error : new Error(String(error));
      }
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw new Error(
    `Unable to reach backend API. Tried: ${attempts.join(', ')}. Last error: ${lastError?.message ?? 'unknown error'}`,
  );
};

export const createOrder = async (payload: CreateOrderPayload): Promise<RemoteOrder> => {
  return requestJson<RemoteOrder>('/orders/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const fetchOrder = async (orderId: string): Promise<RemoteOrder> => {
  return requestJson<RemoteOrder>(`/orders/${orderId}/`);
};

export const fetchOrderList = async (
  params?: { status?: RemoteOrderStatus; phone?: string }
): Promise<RemoteOrder[]> => {
  let path = '/orders/list/';
  if (params) {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.phone) query.append('phone', params.phone);
    if (query.toString()) {
      path += `?${query.toString()}`;
    }
  }
  return requestJson<RemoteOrder[]>(path);
};

export const getApiTargetDebugLabel = (): string => {
  if (activeApiBaseUrl) {
    return activeApiBaseUrl;
  }
  return getCandidateApiBases().join(' | ');
};
