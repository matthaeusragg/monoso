import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

function useFlowState() {
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [autoVerify, setAutoVerify] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const cooldownActive = resendSeconds > 0;

  useEffect(() => {
    if (!cooldownActive) return;
    const timer = setInterval(() => setResendSeconds(seconds => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldownActive]);

  return { email, setEmail, notice, setNotice, autoVerify, setAutoVerify, resendSeconds, setResendSeconds };
}

const AccountFlowContext = createContext<ReturnType<typeof useFlowState> | null>(null);

export function AccountFlowProvider({ children }: { children: ReactNode }) {
  const flow = useFlowState();
  return <AccountFlowContext.Provider value={flow}>{children}</AccountFlowContext.Provider>;
}

export function useAccountFlow() {
  const flow = useContext(AccountFlowContext);
  if (!flow) throw new Error('useAccountFlow must be used within AccountFlowProvider');
  return flow;
}
