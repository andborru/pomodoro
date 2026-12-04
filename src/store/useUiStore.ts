import { create } from 'zustand';

export type Page = 'main' | 'stats';
export type ModalName = 'settings' | 'sounds' | 'backgrounds' | null;

interface UiState {
  page: Page;
  zenMode: boolean;
  modal: ModalName;
  setPage: (page: Page) => void;
  setZen: (on: boolean) => void;
  toggleZen: () => void;
  openModal: (modal: Exclude<ModalName, null>) => void;
  closeModal: () => void;
}

export const useUiStore = create<UiState>()((set, get) => ({
  page: 'main',
  zenMode: false,
  modal: null,
  setPage: (page) => set({ page }),
  setZen: (on) => set({ zenMode: on, page: on ? 'main' : get().page }),
  toggleZen: () => get().setZen(!get().zenMode),
  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),
}));
