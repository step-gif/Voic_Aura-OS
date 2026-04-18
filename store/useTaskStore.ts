// store/useTaskStore.ts
import { create } from 'zustand';

export interface Task {
  id?: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  due_date?: string;
  estimated_minutes?: number;
}

interface TaskStore {
  tasks: Task[];
  isRecording: boolean;
  setTasks: (tasks: Task[]) => void;
  addTask: (task: Task) => void;
  setIsRecording: (status: boolean) => void;
}

export const useTaskStore = create<TaskStore>((set) => ({
  tasks: [],
  isRecording: false,
  setTasks: (tasks) => set({ tasks }),
  addTask: (task) => set((state) => ({ tasks: [task, ...state.tasks] })),
  setIsRecording: (status) => set({ isRecording: status }),
}));