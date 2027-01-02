import { usePathname } from 'expo-router';
import { createContext, useContext, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';

type CurrencyRequest = { selected: string; onSelect: (code: string) => void };

const CurrencySelectionContext = createContext<{
  request?: CurrencyRequest;
  setRequest: Dispatch<SetStateAction<CurrencyRequest | undefined>>;
} | undefined>(undefined);

export function CurrencySelectionProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [previousPath, setPreviousPath] = useState(path);
  const [request, setRequest] = useState<CurrencyRequest>();
  if (path !== previousPath) {
    setPreviousPath(path);
    if (previousPath === '/currency-picker') setRequest(undefined);
  }
  return <CurrencySelectionContext.Provider value={{ request, setRequest }}>
    {children}
  </CurrencySelectionContext.Provider>;
}

export function useCurrencySelection() {
  const selection = useContext(CurrencySelectionContext);
  if (!selection) throw new Error('Currency selection is unavailable.');
  return selection;
}
