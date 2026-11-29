import { useMemo } from 'react';
import { useDispatch, useSelector, type TypedUseSelectorHook } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import { selectIsModuleAllowed } from '../slices/permissions';

export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;

// Report tabs whose modules are on ("a|b" = any one); a tab without `needs` always shows.
export const useShownTabs = <T extends { id: string; needs?: string }>(tabs: T[]): T[] => {
  const ids = useAppSelector((s) => tabs.filter((t) => !t.needs || t.needs.split("|").some((m) => selectIsModuleAllowed(s, m))).map((t) => t.id).join("\n"));
  return useMemo(() => tabs.filter((t) => ids.split("\n").includes(t.id)), [tabs, ids]);
};
