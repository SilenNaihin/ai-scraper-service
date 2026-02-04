'use client';

import { create } from 'zustand';

type AuthMode = 'choice' | 'login' | 'signup';

interface AuthContext {
  token: string;
  workspaceId: number;
}

interface AuthModalState {
  isOpen: boolean;
  modalText: string;
  storedAction: ((authContext: AuthContext) => void | Promise<void>) | null;
  currentQuery?: string;
  initialMode: AuthMode;

  openModal: (
    text: string,
    action: (authContext: AuthContext) => void | Promise<void>,
    currentQuery?: string,
    initialMode?: AuthMode
  ) => void;
  closeModal: () => void;
  executeStoredAction: (authContext: AuthContext) => void;
}

const useAuthModalStore = create<AuthModalState>((set, get) => ({
  isOpen: false,
  modalText: '',
  storedAction: null,
  currentQuery: undefined,
  initialMode: 'signup',

  openModal: (
    text: string,
    action: (authContext: AuthContext) => void | Promise<void>,
    currentQuery?: string,
    initialMode: AuthMode = 'signup'
  ) => {
    set({
      isOpen: true,
      modalText: text,
      storedAction: action,
      currentQuery,
      initialMode,
    });
  },

  closeModal: () => {
    set({
      isOpen: false,
      modalText: '',
      // Keep storedAction for dashboard layout to execute after auth is complete
      currentQuery: undefined,
      initialMode: 'signup',
    });
  },

  executeStoredAction: (authContext: AuthContext) => {
    const { storedAction } = get();
    if (storedAction) {
      storedAction(authContext);
      // Clear the stored action after execution
      set({ storedAction: null });
    }
  },
}));

export default useAuthModalStore;
