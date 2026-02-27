/**
 * Channel API 客户端
 */

import { get, post, put, del } from './client';
import type {
  Channel,
  CreateChannelInput,
  DiscoverChannelModelsInput,
  DiscoverChannelModelsResponse,
  UpdateChannelInput,
} from '@/types';

export function listChannels(): Promise<Channel[]> {
  return get<Channel[]>('/channels');
}

export function getChannel(id: string): Promise<Channel> {
  return get<Channel>(`/channels/${id}`);
}

export function createChannel(input: CreateChannelInput): Promise<Channel> {
  return post<Channel>('/channels', input);
}

export function updateChannel(id: string, input: UpdateChannelInput): Promise<Channel> {
  return put<Channel>(`/channels/${id}`, input);
}

export function deleteChannel(id: string): Promise<{ success: boolean }> {
  return del<{ success: boolean }>(`/channels/${id}`);
}

export function discoverChannelModels(
  input: DiscoverChannelModelsInput,
): Promise<DiscoverChannelModelsResponse> {
  return post<DiscoverChannelModelsResponse>('/channels/discover-models', input);
}
