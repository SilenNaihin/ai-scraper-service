import { SetStateAction } from 'react';
import { create } from 'zustand';

interface SidebarState {
  isSidebarClosed: boolean;
  setIsSidebarClosed: (value: SetStateAction<boolean>) => void;
}

const useSidebarStore = create<SidebarState>((set) => ({
  isSidebarClosed: false,
  setIsSidebarClosed: (value) =>
    set((state) => ({
      isSidebarClosed:
        typeof value === 'function' ? value(state.isSidebarClosed) : value,
    })),
}));

export default useSidebarStore;
