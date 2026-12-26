import type { AppearanceSettings as Appearance, ArchiveSettings as ArchiveValues, TrashEntry, EditorSettings, VaultInfo, IoProgress, IoOutcome } from '../../shared/ipc/types.ts';
import type { ReactNode } from 'react';
import type { ThemeChoice, Scheme } from '../../shared/types.ts';

export interface AppearanceSettingsProps {
  readonly value: Appearance;
  readonly defaults: Appearance;
  readonly locked: boolean;
  readonly onChange: (value: Appearance) => void;
}

export interface ArchiveSettingsProps {
  readonly value: ArchiveValues;
  readonly locked: boolean;
  readonly onChange: (value: ArchiveValues) => void;
}

/** The archive as last read, with the time it was read, to count the days left. */
export interface LoadedArchive {
  readonly entries: readonly TrashEntry[];
  readonly loadedAt: number;
}

export interface GeneralSettingsProps {
  readonly editor: EditorSettings;
  readonly vault: VaultInfo;
  readonly locked: boolean;
  readonly onEditorChange: (editor: EditorSettings) => void;
}

export interface Segment<T extends string | number> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedControlProps<T extends string | number> {
  readonly segments: readonly Segment<T>[];
  readonly value: T;
  readonly disabled: boolean;
  readonly onChange: (value: T) => void;
}

export interface SettingRowProps {
  readonly label: string;
  readonly detail: string;
  /** True when the control is several inputs, such as a segmented control. */
  readonly grouped?: boolean;
  readonly children: ReactNode;
}

export interface SliderProps {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly disabled: boolean;
  readonly format: (value: number) => string;
  readonly onChange: (value: number) => void;
}

export interface SettingsPageProps {
  readonly tab: SettingsTab;
  readonly onTabChange: (tab: SettingsTab) => void;
  /** The import or export under way, for the Import & Export tab. */
  readonly ioStatus: IoStatus;
}

export interface GroupProps<T> {
  readonly value: T;
  readonly defaults: T;
  readonly locked: boolean;
  readonly onChange: (value: T) => void;
}

export interface ThemePickerProps {
  readonly themes: readonly ThemeChoice[];
  readonly value: string;
  /** Which of each theme's palettes to draw: the one the app shows now. */
  readonly scheme: Scheme;
  readonly disabled: boolean;
  readonly onChange: (id: string) => void;
}

export interface IoStatus {
  /** The import or export under way, or null. */
  readonly progress: IoProgress | null;
  /** How the last one ended, or null. */
  readonly outcome: IoOutcome | null;
}

/** The tabs of the Settings page. Archive and Import & Export live here to keep the sidebar short. */
export type SettingsTab = 'general' | 'appearance' | 'archive' | 'io';
