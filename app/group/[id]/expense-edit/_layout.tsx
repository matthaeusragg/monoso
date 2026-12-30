import { ExpenseAllocationProvider } from '@/components/groups/expense-allocations';
import { Stack } from 'expo-router';

export default function ExpenseEditLayout() {
  return <ExpenseAllocationProvider>
    <Stack screenOptions={{ headerShown: false }} />
  </ExpenseAllocationProvider>;
}
