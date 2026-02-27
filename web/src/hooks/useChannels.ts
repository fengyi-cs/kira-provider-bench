import { useState, useEffect, useCallback } from 'preact/hooks';
import { listChannels, createChannel, updateChannel, deleteChannel } from '../api/channels';
import type { Channel, CreateChannelInput, UpdateChannelInput } from '../types';

export function useChannels() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchChannels = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await listChannels();
      setChannels(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch channels');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchChannels();
  }, [fetchChannels]);

  const addChannel = async (input: CreateChannelInput) => {
    // Optimistic update
    const tempId = `temp-${Date.now()}`;
    const tempChannel: Channel = {
      ...input,
      id: tempId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    
    setChannels(prev => [...prev, tempChannel]);
    
    try {
      const newChannel = await createChannel(input);
      setChannels(prev => prev.map(ch => ch.id === tempId ? newChannel : ch));
      return newChannel;
    } catch (err) {
      // Rollback
      setChannels(prev => prev.filter(ch => ch.id !== tempId));
      throw err;
    }
  };

  const editChannel = async (id: string, input: UpdateChannelInput) => {
    // Optimistic update
    const previousChannels = [...channels];
    setChannels(prev => prev.map(ch => ch.id === id ? { ...ch, ...input } : ch));
    
    try {
      const updatedChannel = await updateChannel(id, input);
      setChannels(prev => prev.map(ch => ch.id === id ? updatedChannel : ch));
      return updatedChannel;
    } catch (err) {
      // Rollback
      setChannels(previousChannels);
      throw err;
    }
  };

  const removeChannel = async (id: string) => {
    // Optimistic update
    const previousChannels = [...channels];
    setChannels(prev => prev.filter(ch => ch.id !== id));
    
    try {
      await deleteChannel(id);
    } catch (err) {
      // Rollback
      setChannels(previousChannels);
      throw err;
    }
  };

  const removeChannels = async (ids: string[]) => {
    // Optimistic update
    const previousChannels = [...channels];
    setChannels(prev => prev.filter(ch => !ids.includes(ch.id)));
    
    try {
      await Promise.all(ids.map(id => deleteChannel(id)));
    } catch (err) {
      // Rollback
      setChannels(previousChannels);
      throw err;
    }
  };

  const reorderChannels = (newChannels: Channel[]) => {
    setChannels(newChannels);
    // Note: If backend doesn't support reordering, this is just local state.
    // If it does, we would call an API here.
  };

  return {
    channels,
    isLoading,
    error,
    fetchChannels,
    addChannel,
    editChannel,
    removeChannel,
    removeChannels,
    reorderChannels,
  };
}
