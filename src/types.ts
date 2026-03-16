export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  monthlyBudget?: number;
  currency: string;
  createdAt: string;
}

export interface Transaction {
  id?: string;
  uid: string;
  amount: number;
  category: string;
  description: string;
  date: string;
  type: 'income' | 'expense';
}

export interface ForecastResult {
  nextMonthSpending: number;
  confidence: number;
  insights: string[];
}
