import { axiosClient } from "../api/axiosClient";
import type { ApiResponse, Note, NoteAnalytics, NoteStats } from "@/types";

export interface NotePayload {
  title: string;
  content: string;
  contentFormatVersion?: 2;
  expectedVersion?: number;
  category?: string;
  tags?: string[];
  isPinned?: boolean;
  isArchived?: boolean;
}

export const notesService = {
  async getAnalytics(): Promise<ApiResponse<NoteAnalytics>> {
    try {
      const res = await axiosClient.get<ApiResponse<NoteAnalytics>>("/notes/analytics");
      return res.data;
    } catch (error) {
      throw error;
    }
  },

  async getNotes(params?: {
    category?: string;
    isPinned?: boolean;
    isArchived?: boolean;
    search?: string;
  }): Promise<ApiResponse<{ notes: Note[]; stats: NoteStats }>> {
    try {
      const res = await axiosClient.get<ApiResponse<{ notes: Note[]; stats: NoteStats }>>("/notes", {
        params,
      });
      return res.data;
    } catch (error) {
      throw error;
    }
  },

  async getNoteById(id: string): Promise<ApiResponse<Note>> {
    try {
      const res = await axiosClient.get<ApiResponse<Note>>(`/notes/${id}`);
      return res.data;
    } catch (error) {
      throw error;
    }
  },

  async createNote(payload: NotePayload): Promise<ApiResponse<Note>> {
    try {
      const res = await axiosClient.post<ApiResponse<Note>>("/notes", payload);
      return res.data;
    } catch (error) {
      throw error;
    }
  },

  async updateNote(id: string, payload: Partial<NotePayload>): Promise<ApiResponse<Note>> {
    try {
      const res = await axiosClient.put<ApiResponse<Note>>(`/notes/${id}`, payload);
      return res.data;
    } catch (error) {
      throw error;
    }
  },

  async deleteNote(id: string): Promise<ApiResponse<null>> {
    try {
      const res = await axiosClient.delete<ApiResponse<null>>(`/notes/${id}`);
      return res.data;
    } catch (error) {
      throw error;
    }
  },
};
